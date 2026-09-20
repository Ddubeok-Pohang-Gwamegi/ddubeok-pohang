import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Clock, Plus, Check, X, Bus, RefreshCw, ExternalLink, Phone, Navigation } from 'lucide-react';
import { getSpotById } from '../data/spots';
import {
  applyVerifiedOpenLicenseImages,
  enrichTourSpotImages,
  getRememberedSpot,
  loadTourSpotDetail,
  loadTourSpots,
  mergeSpotDetail,
  normalizeCategoryLabel,
  normalizeKakaoSpot,
  rememberSpot,
  requiresOriginalImageAspect,
  searchKakaoPlaces,
} from '../services/tourSpots';
import {
  loadBusArrivals,
  loadBusRoute,
  loadNearbyBusStops,
  loadStopRoutes,
} from '../services/supplementaryApis';
import { useCourseDraft } from '../state/CourseDraftProvider';
import { useSavedCourses } from '../state/SavedCoursesProvider';
import { resolveSpotAddress } from '../lib/spotAddress';
import { goBackOr } from '../lib/navigation';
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

function POIDetail() {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { id } = useParams();
  const { draftSteps, addSpot } = useCourseDraft() || {};
  const { savedCourses } = useSavedCourses() || {};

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
  const busTarget = (spot && Number.isFinite(spot.lat) && Number.isFinite(spot.lng) && spot.type !== 'bus_stop')
    ? spot
    : null;

  useEffect(() => {
    let cancelled = false;
    setRemoteSpot(null);
    setDetailStatus(localSpot ? 'ready' : 'loading');

    const loadDetail = async () => {
      // ── [1단계] location.state?.spot (최우선) ──
      let baseSpot = null;
      if (location.state?.spot && String(location.state.spot.id) === String(id)) {
        baseSpot = location.state.spot;
      }

      // ── [2단계] savedCourses / courseDraft 내 저장된 spot (id 일치) ──
      if (!baseSpot && Array.isArray(savedCourses)) {
        const fromSaved = savedCourses
          .flatMap((course) => course.steps || [])
          .find((step) => String(step.spotId || step.spot?.id) === String(id))?.spot;
        if (fromSaved) baseSpot = fromSaved;
      }
      if (!baseSpot && Array.isArray(draftSteps)) {
        const fromDraft = draftSteps
          .find((step) => String(step.spotId || step.spot?.id) === String(id))?.spot;
        if (fromDraft) baseSpot = fromDraft;
      }

      // ── [3단계] sessionStorage 캐시 ──
      if (!baseSpot) {
        baseSpot = getRememberedSpot(id);
      }

      // ── [4단계-A] 로컬 사전정의 스팟 및 TourSpots 목록 탐색 ──
      if (!baseSpot) {
        baseSpot = localSpot ?? null;
      }
      if (!baseSpot) {
        try {
          const listPayload = await loadTourSpots();
          baseSpot = (listPayload.spots || []).find((entry) => (
            String(entry.id) === String(id) || String(entry.contentId) === String(id)
          )) ?? null;
        } catch {
          // tour spots 목록 조회 실패 시 카카오 재검색으로 진행
        }
      }

      // ── [4단계-B] URL 파라미터 (id, name, lat, lng) 기반 카카오 재검색 복구 ──
      if (!baseSpot) {
        const paramName = searchParams.get('name')?.trim();
        const paramLat = searchParams.get('lat') ? Number(searchParams.get('lat')) : NaN;
        const paramLng = searchParams.get('lng') ? Number(searchParams.get('lng')) : NaN;
        const kakaoId = String(id).replace(/^kakao-/, '');

        if (paramName) {
          try {
            const searchResult = await searchKakaoPlaces(paramName, { size: 10 });
            const candidateSpots = searchResult.spots || [];
            // 1순위: kakaoPlaceId 일치
            let matched = candidateSpots.find((s) => s.kakaoPlaceId === kakaoId || s.id === id);
            // 2순위: 좌표 최단거리 매칭 (동명 장소 중 원래 위치에 가장 가까운 곳)
            if (!matched && Number.isFinite(paramLat) && Number.isFinite(paramLng) && candidateSpots.length > 0) {
              matched = candidateSpots.reduce((closest, curr) => {
                const distCurr = Math.hypot(curr.lat - paramLat, curr.lng - paramLng);
                const distClosest = Math.hypot(closest.lat - paramLat, closest.lng - paramLng);
                return distCurr < distClosest ? curr : closest;
              }, candidateSpots[0]);
            }
            if (matched) {
              baseSpot = matched;
            } else {
              baseSpot = normalizeKakaoSpot({
                id: kakaoId,
                name: paramName,
                lat: paramLat,
                lng: paramLng,
              });
            }
          } catch {
            baseSpot = normalizeKakaoSpot({
              id: kakaoId,
              name: paramName,
              lat: paramLat,
              lng: paramLng,
            });
          }
        }
      }

      // 만약 4단계를 거쳐도 baseSpot을 전혀 찾지 못했을 때만 진짜 에러
      if (!baseSpot) {
        throw new Error('장소를 찾을 수 없습니다.');
      }

      // baseSpot 확보 즉시 캐시 보존
      rememberSpot(baseSpot);

      // ── [TourAPI Optional Enrichment] ──
      // 관광공사 detailContentId가 명시적으로 있는 관광지만 TourAPI 상세 조회
      const detailContentId = baseSpot.detailContentId
        || (!baseSpot.source && !String(baseSpot.id).startsWith('kakao-')
          ? (baseSpot.contentId || VERIFIED_DETAIL_CONTENT_IDS[normalizePlaceName(baseSpot.name)])
          : null);

      if (detailContentId) {
        try {
          const payload = await loadTourSpotDetail(detailContentId, { enrichImages: false });
          const merged = mergeSpotDetail(baseSpot, payload.spot);
          const loadedSpot = applyVerifiedOpenLicenseImages({ ...merged, id: baseSpot.id });
          return {
            loadedSpot,
            enrichImages: () => loadedSpot.address
              ? enrichTourSpotImages(loadedSpot)
              : resolveSpotAddress(loadedSpot).then(applyVerifiedOpenLicenseImages),
          };
        } catch {
          // 관광공사 API 실패해도 baseSpot은 유지하며 에러 화면을 띄우지 않는다
          return {
            loadedSpot: baseSpot,
            enrichImages: () => resolveSpotAddress(baseSpot).then(applyVerifiedOpenLicenseImages),
          };
        }
      }

      // 카카오 일반 장소는 관광공사 API를 부르지 않고 baseSpot으로 완료
      return {
        loadedSpot: baseSpot,
        enrichImages: () => resolveSpotAddress(baseSpot).then(applyVerifiedOpenLicenseImages),
      };
    };

    loadDetail()
      .then(({ loadedSpot, enrichImages }) => {
        if (cancelled) return;
        setRemoteSpot(applyVerifiedOpenLicenseImages(loadedSpot));
        setDetailStatus('ready');
        enrichImages()
          .then((enrichedSpot) => {
            if (!cancelled && enrichedSpot) setRemoteSpot(enrichedSpot);
          })
          .catch(() => {});
      })
      .catch(() => {
        if (!cancelled) setDetailStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, [id, localSpot, location.state, savedCourses, draftSteps, searchParams]);

  useEffect(() => {
    if (
      !busTarget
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
  }, [busTarget]);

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
    if (!spot) return;
    const result = addSpot?.(spot);
    if (result?.added) {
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

  if (detailStatus === 'error' || !spot) {
    return (
      <div className="poi-detail-page">
        <div className="poi-nav-bar">
          <button className="back-btn" onClick={() => goBackOr(navigate, '/map')} aria-label="뒤로가기">
            <ArrowLeft size={24} />
          </button>
        </div>
        <div className="poi-loading-state">
          <h1>장소 정보를 불러오지 못했습니다</h1>
          <p>잠시 후 다시 시도해주세요.</p>
          <button type="button" className="poi-loading-action" onClick={() => goBackOr(navigate, '/map')}>
            지도로 돌아가기
          </button>
        </div>
      </div>
    );
  }

  // ── UI 렌더링용 safeSpot 단일 모델 정규화 ──
  const safeSpot = {
    ...spot,
    id: spot.id ?? id,
    name: cleanDetailText(spot.name) || '장소 정보',
    type: spot.type || 'general_spot',
    categoryLabel: spot.categoryLabel || normalizeCategoryLabel(spot.category),
    tags: Array.isArray(spot.tags) ? spot.tags : [],
    gallery: Array.isArray(spot.gallery) ? spot.gallery.filter(Boolean) : [],
    images: Array.isArray(spot.images) ? spot.images : [],
    photoCredits: Array.isArray(spot.photoCredits) ? spot.photoCredits : [],
    address: cleanDetailText(spot.address || spot.roadAddress || spot.landAddress),
    description: cleanDetailText(spot.description),
    telephone: cleanDetailText(spot.telephone || spot.phone),
    duration: cleanDetailText(spot.duration),
    accessDesc: cleanDetailText(spot.accessDesc),
    placeUrl: spot.placeUrl || spot.place_url || '',
    operation: spot.operation && typeof spot.operation === 'object'
      ? Object.fromEntries(
        Object.entries(spot.operation).map(([key, value]) => [key, cleanDetailText(value)]),
      )
      : {},
    transit: spot.transit && typeof spot.transit === 'object' ? spot.transit : null,
  };

  const typeLabel = safeSpot.type === 'bus_stop'
    ? '🚌 버스 정류장'
    : safeSpot.categoryLabel
      ? `📍 ${safeSpot.categoryLabel}`
      : '📍 일반 장소';
  const typeBadgeClass = safeSpot.type === 'bus_stop' ? 'badge-bus' : 'badge-spot';

  const galleryImages = safeSpot.gallery.length
    ? safeSpot.gallery
    : [safeSpot.image].filter(Boolean);
  const infoUrl = /^https?:\/\//i.test(safeSpot.homepage ?? '') ? safeSpot.homepage : null;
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
      {/* ── 상단 영역: 사진이 있으면 히어로, 없으면 컴팩트 헤더 바 ── */}
      {safeSpot.image ? (
        <div
          className={`poi-hero ${preserveImageAspect ? 'preserve-image' : ''}`}
          style={{ backgroundImage: `url(${safeSpot.image})` }}
        >
          <div className="poi-hero-overlay">
            <button className="back-btn" onClick={() => goBackOr(navigate, '/map')} aria-label="뒤로가기">
              <ArrowLeft size={24} />
            </button>
          </div>
        </div>
      ) : (
        <div className="poi-compact-header">
          <button className="compact-back-btn" onClick={() => goBackOr(navigate, '/map')} aria-label="뒤로가기">
            <ArrowLeft size={22} />
          </button>
          <span className="compact-header-title">{safeSpot.name}</span>
          <div className="compact-header-spacer" />
        </div>
      )}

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

        {/* 갤러리 (사진이 1장 이상 있을 때만 섹션 렌더링) */}
        {galleryImages.length > 0 && (
          <div className="poi-gallery-wrapper">
            <div className="poi-gallery-header">
              <h3>사진</h3>
              {galleryImages.length > 1 && (
                <button className="see-all-photos-btn" onClick={() => setShowGalleryModal(true)}>모두 보기</button>
              )}
            </div>
            <div className="poi-gallery-grid">
              {galleryImages.slice(0, 4).map((imgUrl, index) => (
                <button key={imgUrl} type="button" className={`grid-gallery-item ${preserveImageAspect ? 'preserve-image' : ''}`} onClick={() => setShowGalleryModal(true)}>
                  <img src={imgUrl} alt={`${safeSpot.name} 사진 ${index + 1}`} loading="lazy" decoding="async" />
                </button>
              ))}
            </div>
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
        )}

        {/* 소요 시간 (등록된 경우에만) */}
        {safeSpot.duration && (
          <div className="poi-duration-row">
            <Clock size={15} />
            <span>{safeSpot.duration}</span>
          </div>
        )}

        {/* 태그 (등록된 경우에만) */}
        {safeSpot.tags.length > 0 && (
          <div className="poi-tags">
            {safeSpot.tags.map((tag) => (
              <span key={tag} className="tag">
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* 장소 소개 (소개글이 있을 때만 렌더링) */}
        {safeSpot.description && (
          <div className="poi-section">
            <h2>장소 소개</h2>
            <p className="poi-desc">{safeSpot.description}</p>
          </div>
        )}

        {/* 이용 정보 및 카카오맵 외부 링크 */}
        {(safeSpot.telephone || infoUrl || hasOperationInfo) && (
          <div className="poi-section poi-basic-info">
            <h2>이용 정보</h2>
            {safeSpot.telephone && (
              <p>
                <Phone size={15} aria-hidden="true" />
                <a href={`tel:${safeSpot.telephone}`} className="poi-phone-link">
                  {safeSpot.telephone}
                </a>
              </p>
            )}
            {safeSpot.operation.useTime && <p><strong>이용 시간</strong><span>{safeSpot.operation.useTime}</span></p>}
            {safeSpot.operation.restDate && <p><strong>쉬는 날</strong><span>{safeSpot.operation.restDate}</span></p>}
            {safeSpot.operation.parking && <p><strong>주차</strong><span>{safeSpot.operation.parking}</span></p>}
            {infoUrl && (
              <a href={infoUrl} target="_blank" rel="noreferrer" className="poi-external-link">
                홈페이지 방문 <ExternalLink size={14} aria-hidden="true" />
              </a>
            )}
          </div>
        )}

        {/* 주변 버스 정보 (좌표가 있는 모든 장소에 지원) */}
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
                {busStops.map((stopItem) => (
                  <button
                    type="button"
                    key={stopItem.stopId}
                    className={`bus-stop-chip ${selectedStopId === stopItem.stopId ? 'active' : ''}`}
                    onClick={() => setSelectedStopId(stopItem.stopId)}
                  >
                    <strong>{stopItem.name}</strong>
                    {stopItem.stopNumber && <span>{stopItem.stopNumber}</span>}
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

        {/* 뚜벅이 접근성 (등록된 경우에만) */}
        {safeSpot.accessDesc && (
          <div className="poi-section access-section">
            <div className="access-header">
              <h2>접근성 참고 정보</h2>
            </div>
            <p className="poi-desc">{safeSpot.accessDesc}</p>
            <p className="poi-desc">등록된 참고 정보입니다. 현재 이동 경로는 길찾기에서 확인해 주세요.</p>
          </div>
        )}

        {/* 길찾기 진입점 (일반 장소는 좌표 우선 전달) */}
        <button
          type="button"
          className="btn btn-primary poi-route-btn"
          onClick={() => {
            const target = Number.isFinite(safeSpot.lat) && Number.isFinite(safeSpot.lng)
              ? `${safeSpot.lat},${safeSpot.lng}`
              : safeSpot.id;
            navigate(`/route?to=${encodeURIComponent(target)}&toName=${encodeURIComponent(safeSpot.name)}`);
          }}
        >
          <Navigation size={18} />
          여기로 길찾기
        </button>

        {/* 하단 버튼 2개 */}
        <div className="poi-action-buttons">
          <button
            type="button"
            className="btn btn-outline back-to-map-btn"
            onClick={() => goBackOr(navigate, '/map')}
          >
            지도로 돌아가기
          </button>
          <button
            type="button"
            className="btn btn-primary add-to-course-btn"
            onClick={handleAddToCourse}
          >
            <Plus size={18} />
            내 코스에 담기
          </button>
        </div>
      </div>

      {/* 토스트 메시지 */}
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
