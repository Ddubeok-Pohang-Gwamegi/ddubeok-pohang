import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Clock, Footprints, Plus, Check, X, Bus, RefreshCw, ImageOff, ExternalLink, Phone, Navigation } from 'lucide-react';
import { getSpotById } from '../data/spots';
import { applyVerifiedOpenLicenseImages, enrichTourSpotImages, loadTourSpotDetail, loadTourSpots, requiresOriginalImageAspect } from '../services/tourSpots';
import {
  loadBusArrivals,
  loadBusRoute,
  loadNearbyBusStops,
  loadStopRoutes,
  searchAdditionalPlaces,
} from '../services/supplementaryApis';
import { useCourseDraft } from '../state/CourseDraftProvider';
import './POIDetail.css';

function normalizePlaceName(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase('ko-KR')
    .replace(/[^0-9a-z가-힣]/g, '');
}

function cleanDetailText(value) {
  return typeof value === 'string'
    ? value.replace(/<br\s*\/?>/gi, ' ').replace(/\s+/g, ' ').trim()
    : value;
}

const VERIFIED_DETAIL_CONTENT_IDS = {
  [normalizePlaceName('환호공원/스페이스워크')]: '129142',
};

async function enrichGenericSpot(spot) {
  let placePayload = null;

  try {
    placePayload = await searchAdditionalPlaces(spot.name, {
      lat: spot.lat,
      lng: spot.lng,
      radius: 5000,
      size: 5,
    });
  } catch {
    // Place details are optional.
  }
  const targetName = normalizePlaceName(spot.name);
  const places = placePayload?.places ?? [];
  const matchedPlace = places.find((place) => {
    const placeName = normalizePlaceName(place.name);
    return placeName === targetName || placeName.includes(targetName) || targetName.includes(placeName);
  });
  return applyVerifiedOpenLicenseImages({
    ...spot,
    address: spot.address || matchedPlace?.address || '',
    telephone: spot.telephone || spot.phone || matchedPlace?.phone || '',
    placeUrl: spot.placeUrl || matchedPlace?.placeUrl || '',
  });
}

function POIDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const { addSpot } = useCourseDraft();
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const localSpot = getSpotById(id);
  const [remoteSpot, setRemoteSpot] = useState(null);
  const [detailStatus, setDetailStatus] = useState(localSpot ? 'ready' : 'loading');
  const [busStops, setBusStops] = useState([]);
  const [busStatus, setBusStatus] = useState('idle');
  const [selectedStopId, setSelectedStopId] = useState('');
  const [stopRoutes, setStopRoutes] = useState([]);
  const [busArrivals, setBusArrivals] = useState([]);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [transitStatus, setTransitStatus] = useState('idle');
  const spot = remoteSpot ?? localSpot;
  const busTarget = spot?.type === 'api_spot' ? spot : null;

  useEffect(() => {
    let cancelled = false;
    setRemoteSpot(null);
    setDetailStatus(localSpot ? 'ready' : 'loading');
    const loadDetail = async () => {
      const listPayload = await loadTourSpots();
      const baseSpot = listPayload.spots.find((entry) => (
        String(entry.id) === String(id) || String(entry.contentId) === String(id)
      )) ?? listPayload.spots.find((entry) => (
        localSpot && normalizePlaceName(entry.name) === normalizePlaceName(localSpot.name)
      )) ?? localSpot;
      const detailContentId = baseSpot?.contentId
        || VERIFIED_DETAIL_CONTENT_IDS[normalizePlaceName(baseSpot?.name)];

      if (detailContentId) {
        try {
          const payload = await loadTourSpotDetail(detailContentId, { enrichImages: false });
          const loadedSpot = applyVerifiedOpenLicenseImages({ ...baseSpot, ...payload.spot, id: baseSpot.id });
          return {
            loadedSpot,
            enrichImages: () => enrichTourSpotImages(loadedSpot),
          };
        } catch {
          return {
            loadedSpot: baseSpot,
            enrichImages: () => enrichGenericSpot(baseSpot),
          };
        }
      }
      if (baseSpot) {
        return {
          loadedSpot: baseSpot,
          enrichImages: () => enrichGenericSpot(baseSpot),
        };
      }

      const payload = await loadTourSpotDetail(id, { enrichImages: false });
      return {
        loadedSpot: payload.spot,
        enrichImages: () => enrichTourSpotImages(payload.spot),
      };
    };

    loadDetail()
      .then(({ loadedSpot, enrichImages }) => {
        if (cancelled) return;
        setRemoteSpot(applyVerifiedOpenLicenseImages(loadedSpot));
        setDetailStatus('ready');
        enrichImages()
          .then((enrichedSpot) => {
            if (!cancelled) setRemoteSpot(enrichedSpot);
          })
          .catch(() => {});
      })
      .catch(() => {
        if (!cancelled) setDetailStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [id, localSpot]);

  useEffect(() => {
    if (
      busTarget?.type !== 'api_spot'
      || !Number.isFinite(busTarget.lat)
      || !Number.isFinite(busTarget.lng)
    ) {
      setBusStops([]);
      setSelectedStopId('');
      setBusStatus('idle');
      return undefined;
    }

    let cancelled = false;
    setBusStatus('loading');
    loadNearbyBusStops(busTarget.lat, busTarget.lng)
      .then((payload) => {
        if (cancelled) return;
        const stops = (payload.stops ?? []).slice(0, 5);
        setBusStops(stops);
        setSelectedStopId(stops[0]?.stopId ?? '');
        setBusStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setBusStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [busTarget?.id, busTarget?.lat, busTarget?.lng, busTarget?.type]);

  useEffect(() => {
    if (!selectedStopId) {
      setStopRoutes([]);
      setBusArrivals([]);
      setTransitStatus('idle');
      return undefined;
    }

    let cancelled = false;
    setTransitStatus('loading');
    setSelectedRoute(null);
    setRouteInfo(null);
    Promise.all([loadStopRoutes(selectedStopId), loadBusArrivals(selectedStopId)])
      .then(([routesPayload, arrivalsPayload]) => {
        if (cancelled) return;
        setStopRoutes((routesPayload.routes ?? []).slice(0, 12));
        setBusArrivals(arrivalsPayload.arrivals ?? []);
        setTransitStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setTransitStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedStopId]);

  const handleRouteSelect = async (route) => {
    setSelectedRoute(route);
    setTransitStatus('loading');
    try {
      const [routePayload, arrivalsPayload] = await Promise.all([
        loadBusRoute(route.routeId),
        loadBusArrivals(selectedStopId, route.routeId),
      ]);
      setRouteInfo(routePayload.route);
      setBusArrivals(arrivalsPayload.arrivals ?? []);
      setTransitStatus('ready');
    } catch {
      setRouteInfo(null);
      setBusArrivals([]);
      setTransitStatus('error');
    }
  };

  const refreshArrivals = async () => {
    if (!selectedStopId) return;
    setTransitStatus('loading');
    try {
      const payload = await loadBusArrivals(selectedStopId, selectedRoute?.routeId);
      setBusArrivals(payload.arrivals ?? []);
      setTransitStatus('ready');
    } catch {
      setTransitStatus('error');
    }
  };

  const handleAddToCourse = () => {
    const result = addSpot(spot);
    if (result.added) {
      navigate('/map');
      return;
    }
    setToastMessage('이미 코스에 담긴 장소입니다.');
    setShowToast(true);
    setTimeout(() => {
      setShowToast(false);
    }, 2500);
  };

  if (detailStatus === 'loading') {
    return (
      <div className="poi-detail-page">
        <div className="poi-loading-state" role="status" aria-live="polite">
          <div className="poi-loading-spinner" aria-hidden="true" />
          <h1>상세 정보를 불러오는 중입니다</h1>
          <p>잠시만 기다려주세요.</p>
        </div>
      </div>
    );
  }

  // 데이터가 없을 경우 fallback
  if (detailStatus === 'error' || !spot) {
    return (
      <div className="poi-detail-page">
        <div className="poi-nav-bar">
          <button className="back-btn" onClick={() => navigate(-1)} aria-label="뒤로가기">
            <ArrowLeft size={24} />
          </button>
        </div>
        <div className="poi-loading-state">
          <h1>장소 정보를 불러오지 못했습니다</h1>
          <p>잠시 후 다시 시도해주세요.</p>
          <button type="button" className="poi-loading-action" onClick={() => navigate('/map')}>
            지도로 돌아가기
          </button>
        </div>
      </div>
    );
  }

  const safeSpot = {
    ...spot,
    id: spot.id ?? id,
    name: cleanDetailText(spot.name) || '장소 정보',
    type: spot.type || 'api_spot',
    tags: Array.isArray(spot.tags) ? spot.tags : [],
    gallery: Array.isArray(spot.gallery) ? spot.gallery.filter(Boolean) : [],
    images: Array.isArray(spot.images) ? spot.images : [],
    photoCredits: Array.isArray(spot.photoCredits) ? spot.photoCredits : [],
    address: cleanDetailText(spot.address),
    description: cleanDetailText(spot.description),
    telephone: cleanDetailText(spot.telephone),
    duration: cleanDetailText(spot.duration),
    accessDesc: cleanDetailText(spot.accessDesc),
    operation: spot.operation && typeof spot.operation === 'object'
      ? Object.fromEntries(
        Object.entries(spot.operation).map(([key, value]) => [key, cleanDetailText(value)]),
      )
      : {},
    transit: spot.transit && typeof spot.transit === 'object' ? spot.transit : null,
  };

  const typeLabel = safeSpot.type === 'bus_stop'
    ? '🚌 버스 정류장'
    : `📍 ${safeSpot.categoryLabel ?? '관광 스팟'}`;
  const typeBadgeClass = safeSpot.type === 'bus_stop' ? 'badge-bus' : 'badge-spot';
  const isApiSpot = safeSpot.type === 'api_spot';
  const prototypeGallery = [
    safeSpot.image,
    'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1578662996442-48f60103fc96?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=800',
    'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=800',
  ];
  const galleryImages = safeSpot.gallery.length
    ? safeSpot.gallery
    : isApiSpot
      ? [safeSpot.image].filter(Boolean)
      : prototypeGallery;
  const infoUrl = /^https?:\/\//i.test(safeSpot.homepage ?? '') ? safeSpot.homepage : safeSpot.placeUrl;
  const hasOperationInfo = Object.values(safeSpot.operation).some(Boolean);
  const preserveImageAspect = requiresOriginalImageAspect(safeSpot);
  const apiCopyrightTypes = [...new Set([
    safeSpot.copyrightType,
    ...safeSpot.images.map((image) => image?.copyrightType),
  ].filter(Boolean))];
  const photoCredits = safeSpot.photoCredits.length > 0
    ? safeSpot.photoCredits
    : (safeSpot.sourceApi === 'KorService2' || safeSpot.images.length > 0) && galleryImages.length > 0
      ? [{
        provider: '한국관광공사',
        sourceUrl: 'https://www.data.go.kr/data/15101578/openapi.do',
        license: apiCopyrightTypes.length > 0
          ? apiCopyrightTypes
            .map((type) => `공공누리 ${String(type).replace(/^Type/i, '제')}유형`)
            .join(', ')
          : 'KorService2 이용조건',
      }]
      : [];
  return (
    <div className="poi-detail-page">
      {/* 히어로 이미지 */}
      <div
        className={`poi-hero ${safeSpot.image ? '' : 'no-image'} ${preserveImageAspect ? 'preserve-image' : ''}`}
        style={safeSpot.image ? { backgroundImage: `url(${safeSpot.image})` } : undefined}
      >
        {!safeSpot.image && (
          <div className="poi-hero-placeholder">
            <ImageOff size={34} aria-hidden="true" />
            <span>사진 준비 중</span>
          </div>
        )}
        <div className="poi-hero-overlay">
          <button className="back-btn" onClick={() => navigate(-1)} aria-label="뒤로가기">
            <ArrowLeft size={24} />
          </button>
        </div>


      </div>

      <div className="poi-content">
        {/* 헤더 */}
        <div className="poi-header">
          <div className="poi-title-row">
            <h1>{safeSpot.name}</h1>
            <span className={`access-badge ${typeBadgeClass}`}>{typeLabel}</span>
          </div>
          <p className="poi-address">
            <MapPin size={14} />
            {safeSpot.address || '주소 정보 없음'}
          </p>
        </div>

        {/* 갤러리 (2x2 그리드) */}
        <div className="poi-gallery-wrapper">
          <div className="poi-gallery-header">
            <h3>사진</h3>
            {galleryImages.length > 1 && (
              <button className="see-all-photos-btn" onClick={() => setShowGalleryModal(true)}>모두 보기</button>
            )}
          </div>
          {galleryImages.length > 0 ? (
            <div className="poi-gallery-grid">
              {galleryImages.slice(0, 4).map((imgUrl, index) => (
                <button key={imgUrl} type="button" className={`grid-gallery-item ${preserveImageAspect ? 'preserve-image' : ''}`} onClick={() => setShowGalleryModal(true)}>
                  <img src={imgUrl} alt={`${safeSpot.name} 사진 ${index + 1}`} loading="lazy" decoding="async" />
                </button>
              ))}
            </div>
          ) : (
            <div className="poi-photo-pending">
              <ImageOff size={22} aria-hidden="true" />
              <span>등록된 사진이 없어 준비 중입니다.</span>
            </div>
          )}
          {photoCredits.length > 0 && (
            <div className="poi-photo-credits">
              <span>사진 출처</span>
              {photoCredits.map((credit, index) => (
                <a
                  key={`${credit.sourceUrl ?? credit.provider}-${index}`}
                  href={credit.sourceUrl || credit.licenseUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {[credit.provider, credit.photographer, credit.license].filter(Boolean).join(' · ')}
                  <ExternalLink size={11} aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </div>

        {/* 소요 시간 */}
        {safeSpot.duration && (
          <div className="poi-duration-row">
            <Clock size={15} />
            <span>{safeSpot.duration}</span>
          </div>
        )}

        {/* 태그 */}
        <div className="poi-tags">
          {safeSpot.tags.map((tag) => (
            <span key={tag} className="tag">
              #{tag}
            </span>
          ))}
        </div>

        {/* 장소 소개 */}
        <div className="poi-section">
          <h2>장소 소개</h2>
          <p className="poi-desc">{safeSpot.description || '등록된 장소 소개가 없습니다.'}</p>
        </div>

        {(safeSpot.telephone || infoUrl || hasOperationInfo) && (
          <div className="poi-section poi-basic-info">
            <h2>이용 정보</h2>
            {safeSpot.telephone && (
              <p><Phone size={15} aria-hidden="true" /><span>{safeSpot.telephone}</span></p>
            )}
            {safeSpot.operation.useTime && <p><strong>이용 시간</strong><span>{safeSpot.operation.useTime}</span></p>}
            {safeSpot.operation.restDate && <p><strong>쉬는 날</strong><span>{safeSpot.operation.restDate}</span></p>}
            {safeSpot.operation.parking && <p><strong>주차</strong><span>{safeSpot.operation.parking}</span></p>}
            {infoUrl && (
              <a href={infoUrl} target="_blank" rel="noreferrer">
                장소 정보 확인 <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}
          </div>
        )}

        {isApiSpot && (
          <div className="poi-section bus-info-section">
            <div className="bus-info-heading">
              <div>
                <h2>주변 버스 정보</h2>
                <p>가까운 정류장과 현재 도착 예정 버스를 확인해 보세요.</p>
              </div>
              <Bus size={22} aria-hidden="true" />
            </div>

            {busStatus === 'loading' && <p className="bus-info-message">주변 정류장을 찾고 있습니다.</p>}
            {busStatus === 'error' && <p className="bus-info-message">버스 정보를 불러오지 못했습니다.</p>}
            {busStatus === 'ready' && busStops.length === 0 && (
              <p className="bus-info-message">주변에서 확인되는 정류장이 없습니다.</p>
            )}

            {busStops.length > 0 && (
              <>
                <div className="bus-stop-list" aria-label="주변 정류장">
                  {busStops.map((stop) => (
                    <button
                      type="button"
                      key={stop.stopId}
                      className={`bus-stop-chip ${selectedStopId === stop.stopId ? 'active' : ''}`}
                      onClick={() => setSelectedStopId(stop.stopId)}
                    >
                      <strong>{stop.name}</strong>
                      {stop.stopNumber && <span>{stop.stopNumber}</span>}
                    </button>
                  ))}
                </div>

                {stopRoutes.length > 0 && (
                  <div className="bus-route-block">
                    <h3>이 정류장을 지나는 버스</h3>
                    <div className="bus-route-list">
                      {stopRoutes.map((route) => (
                        <button
                          type="button"
                          key={route.routeId}
                          className={`bus-route-chip ${selectedRoute?.routeId === route.routeId ? 'active' : ''}`}
                          onClick={() => handleRouteSelect(route)}
                        >
                          {route.routeNumber}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {routeInfo && (
                  <div className="bus-route-summary">
                    <strong>{routeInfo.routeNumber}</strong>
                    <span>{routeInfo.startStopName} → {routeInfo.endStopName}</span>
                    <small>
                      첫차 {routeInfo.firstBusTime || '-'} · 막차 {routeInfo.lastBusTime || '-'}
                      {routeInfo.intervalMinutes ? ` · 배차 약 ${routeInfo.intervalMinutes}분` : ''}
                    </small>
                  </div>
                )}

                <div className="bus-arrival-header">
                  <h3>{selectedRoute ? `${selectedRoute.routeNumber} 도착 예정` : '도착 예정 버스'}</h3>
                  <button type="button" onClick={refreshArrivals} disabled={transitStatus === 'loading'}>
                    <RefreshCw size={14} aria-hidden="true" />
                    새로고침
                  </button>
                </div>

                {transitStatus === 'loading' && <p className="bus-info-message">버스 도착정보를 확인하고 있습니다.</p>}
                {transitStatus === 'error' && <p className="bus-info-message">현재 도착정보를 불러오지 못했습니다.</p>}
                {transitStatus === 'ready' && busArrivals.length === 0 && (
                  <p className="bus-info-message">현재 확인되는 도착 예정 버스가 없습니다.</p>
                )}
                {busArrivals.length > 0 && (
                  <div className="bus-arrival-list">
                    {busArrivals.slice(0, 6).map((arrival) => (
                      <div key={`${arrival.routeId}-${arrival.arrivalSeconds}`} className="bus-arrival-item">
                        <strong>{arrival.routeNumber}</strong>
                        <span>약 {arrival.arrivalMinutes}분 후</span>
                        {arrival.remainingStops !== null && <small>{arrival.remainingStops}개 정류장 전</small>}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* 뚜벅이 접근성 */}
        {!isApiSpot && <div className="poi-section access-section">
          <div className="access-header">
            <h2>뚜벅이 접근성</h2>
            <div className="access-rating">
              {[...Array(3)].map((_, i) => (
                <Footprints 
                  key={i} 
                  size={18} 
                  className={i < (safeSpot.accessibilityRating || 2) ? 'active' : 'inactive'} 
                />
              ))}
            </div>
          </div>
          <p className="poi-desc">{safeSpot.accessDesc || '접근성 정보가 준비 중입니다.'}</p>
        </div>}

        {/* 다음 이동 수단 */}
        {safeSpot.transit && (
          <div className="poi-section transit-section">
            <h2>다음 이동 수단</h2>
            <div className={`transit-card transit-${safeSpot.transit.type}`}>
              <div className="transit-card-header">
                <strong>{safeSpot.transit.line}</strong>
                <span className="transit-card-cost">{safeSpot.transit.cost}</span>
              </div>
              <p className="transit-card-detail">
                소요 시간: {safeSpot.transit.duration}
              </p>
              <p className="transit-card-stop">{safeSpot.transit.stopName}</p>
            </div>
          </div>
        )}

        {/* 길찾기 진입점 — 의도가 가장 강한 곳이라 최상단에 둔다 */}
        <button
          type="button"
          className="btn btn-primary poi-route-btn"
          onClick={() => navigate(`/route?to=${encodeURIComponent(safeSpot.id)}&toName=${encodeURIComponent(safeSpot.name)}`)}
        >
          <Navigation size={18} />
          여기로 길찾기
        </button>

        {/* 하단 버튼 2개 */}
        <div className="poi-action-buttons">
          <button
            className="btn btn-outline back-to-map-btn"
            onClick={() => navigate('/map')}
          >
            지도로 돌아가기
          </button>
          <button
            className="btn btn-primary add-to-course-btn"
            onClick={handleAddToCourse}
          >
            <Plus size={18} />
            내 코스에 담기
          </button>
        </div>
      </div>

      {/* 토스트 메시지 (시각적 피드백 목업) */}
      <div className={`toast-message ${showToast ? 'show' : ''}`}>
        <div className="toast-icon">
          <Check size={16} />
        </div>
        <span>{toastMessage}</span>
      </div>

      {/* 전체 사진 모달 */}
      {showGalleryModal && (
        <div className="gallery-modal-overlay">
          <div className="gallery-modal">
            <div className="gallery-modal-header">
              <h2>사진 모두 보기</h2>
              <button className="close-modal-btn" onClick={() => setShowGalleryModal(false)}>
                <X size={24} />
              </button>
            </div>
            <div className="gallery-modal-content">
              {galleryImages.map((imgUrl, index) => (
                <div key={index} className={`modal-gallery-item ${preserveImageAspect ? 'preserve-image' : ''}`}>
                  <img src={imgUrl} alt={`${safeSpot.name} 상세 사진 ${index + 1}`} loading="lazy" decoding="async" />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default POIDetail;
