import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
import { Bus, Footprints, MapPin, ChevronDown, X, ListOrdered, Edit2, Trash2, GripVertical, AlertTriangle, Navigation, ArrowLeft } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import { ALL_SPOTS, getSpotById } from '../data/spots';
import { ALL_COURSES, getCourseById } from '../data/courses';
import SpotBottomSheet from '../components/SpotBottomSheet';
import './MapView.css';

// ─── Leaflet 기본 마커 이미지 경로 버그 수정 ───
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// ─── 커스텀 마커 아이콘 ───
function createMarkerIcon(label, type, isActive, isCourseMode) {
  const activeClass = isActive ? 'active' : '';
  const dimClass = isCourseMode && !isActive ? 'dimmed' : '';

  const html = `
    <div class="custom-marker ${activeClass} ${dimClass} marker-${type}">
      <div class="marker-pulse ${isActive ? 'pulse-active' : ''}"></div>
      <div class="marker-body">
        <span class="marker-order">${label}</span>
      </div>
      <div class="marker-tip"></div>
    </div>
  `;

  return L.divIcon({
    html,
    className: '',
    iconSize: [40, 48],
    iconAnchor: [20, 48],
    popupAnchor: [0, -48],
  });
}

// ─── 지도 flyTo 헬퍼 ───
function MapFlyTo({ target }) {
  const map = useMap();
  useEffect(() => {
    if (target) {
      if (target.center) {
        map.flyTo(target.center, target.zoom ?? 13, { duration: 1.2 });
      } else {
        map.flyTo([target.lat, target.lng], 15, { duration: 1.0 });
      }
    }
  }, [target, map]);
  return null;
}

// ─── 메인 컴포넌트 ───
function MapView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const courseIdParam = searchParams.get('courseId');
  const isNavigationMode = searchParams.get('mode') === 'navigation';
  const activeCourse = courseIdParam ? getCourseById(courseIdParam) : null;

  const [activeSpot, setActiveSpot] = useState(null);
  const [flyTarget, setFlyTarget] = useState(null);
  const [showCourseDropdown, setShowCourseDropdown] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);

  // 코스 선택 시 해당 코스 중심으로 지도 이동
  useEffect(() => {
    if (activeCourse) {
      setFlyTarget({ center: activeCourse.mapCenter, zoom: activeCourse.mapZoom });
      setActiveSpot(null);
    } else {
      setFlyTarget({ center: [36.0350, 129.3600], zoom: 13 });
    }
  }, [courseIdParam]);

  // 코스 선택 시 사용할 스팟 목록과 폴리라인
  const courseSteps = activeCourse
    ? activeCourse.steps.map((step) => ({
        ...step,
        spot: getSpotById(step.spotId),
      })).filter((s) => s.spot)
    : [];

  const polylineCoords = courseSteps.map((s) => [s.spot.lat, s.spot.lng]);
  const polylineOptions = {
    color: '#0055d4',
    weight: 3.5,
    dashArray: '8, 6',
    opacity: 0.75,
  };

  const handleSpotClick = (spot, stepInfo = null) => {
    setActiveSpot({ ...spot, ...(stepInfo ?? {}) });
    setFlyTarget({ lat: spot.lat, lng: spot.lng });
    setShowCourseDropdown(false);
  };

  const handleCourseSelect = (courseId) => {
    if (courseId === null) {
      setSearchParams({});
    } else {
      setSearchParams({ courseId: String(courseId) });
    }
    setShowCourseDropdown(false);
    setActiveSpot(null);
  };

  const handleTimelineClick = (stepInfo) => {
    const spot = stepInfo.spot;
    setActiveSpot({ ...spot, order: stepInfo.order, duration: stepInfo.duration, transit: stepInfo.transit });
    setFlyTarget({ lat: spot.lat, lng: spot.lng });
  };

  // ── 렌더링 ──
  const isCourseMode = !!activeCourse;

  return (
    <div className="map-page">
      {/* ── 왼쪽: 지도 영역 ── */}
      <div className="map-left-pane">

        {/* 헤더 */}
        <div className="map-header">
          <div className="map-title">
            {/* 길안내 모드: 뒤로가기 버튼 및 모드 배너 */}
            {isNavigationMode && activeCourse ? (
              <>
                <button
                  className="map-nav-back-btn"
                  onClick={() => navigate(`/course/${activeCourse.id}`)}
                >
                  <ArrowLeft size={16} />
                  코스 상세로
                </button>
                <div className="map-nav-mode-banner">
                  <Navigation size={14} />
                  <span>길안내 모드 · {activeCourse.title}</span>
                </div>
              </>
            ) : (
              <>
                <h1>{activeCourse ? activeCourse.title : '포항 뚜벅이 지도'}</h1>
                <p>
                  {activeCourse
                    ? `${activeCourse.duration} · ${activeCourse.cost}`
                    : '마커를 클릭해 스팟 정보를 확인하세요'}
                </p>
              </>
            )}
          </div>

          {/* 코스 선택 드롭다운 */}
          <div className="course-selector-wrap">
            <button
              className={`course-selector-btn ${isCourseMode ? 'has-course' : ''}`}
              onClick={() => setShowCourseDropdown((v) => !v)}
            >
              <ListOrdered size={15} />
              <span>{isCourseMode ? '코스 변경' : '코스 선택'}</span>
              <ChevronDown size={14} className={`chevron ${showCourseDropdown ? 'open' : ''}`} />
            </button>

            {showCourseDropdown && (
              <div className="course-dropdown">
                <button
                  className={`dropdown-item ${!isCourseMode ? 'selected' : ''}`}
                  onClick={() => handleCourseSelect(null)}
                >
                  🗺️ 전체 스팟 보기
                </button>
                {ALL_COURSES.map((c) => (
                  <button
                    key={c.id}
                    className={`dropdown-item ${activeCourse?.id === c.id ? 'selected' : ''}`}
                    onClick={() => handleCourseSelect(c.id)}
                  >
                    <span className="dropdown-item-title">{c.title}</span>
                    <span className="dropdown-item-meta">
                      {c.duration} · {c.steps.length}개 스팟
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Leaflet 지도 */}
        <div className="map-area" onClick={() => setShowCourseDropdown(false)}>
          <MapContainer
            center={[36.0350, 129.3600]}
            zoom={13}
            style={{ width: '100%', height: '100%' }}
            zoomControl={false}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            {/* 코스 경로 폴리라인 (코스 선택 시만) */}
            {isCourseMode && polylineCoords.length > 1 && (
              <Polyline positions={polylineCoords} pathOptions={polylineOptions} />
            )}

            {/* 마커: 기본 모드 → 전체 스팟 / 코스 모드 → 코스 스팟만 */}
            {isCourseMode
              ? courseSteps.map((stepInfo) => (
                  <Marker
                    key={stepInfo.spot.id}
                    position={[stepInfo.spot.lat, stepInfo.spot.lng]}
                    icon={createMarkerIcon(
                      stepInfo.order,
                      stepInfo.spot.type,
                      activeSpot?.id === stepInfo.spot.id,
                      true
                    )}
                    eventHandlers={{
                      click: () =>
                        handleSpotClick(stepInfo.spot, {
                          order: stepInfo.order,
                          duration: stepInfo.duration,
                          transit: stepInfo.transit,
                        }),
                    }}
                  />
                ))
              : ALL_SPOTS.map((spot) => (
                  <Marker
                    key={spot.id}
                    position={[spot.lat, spot.lng]}
                    icon={createMarkerIcon(
                      spot.type === 'bus_stop' ? '🚌' : '●',
                      spot.type,
                      activeSpot?.id === spot.id,
                      false
                    )}
                    eventHandlers={{
                      click: () => handleSpotClick(spot),
                    }}
                  />
                ))}

            {flyTarget && <MapFlyTo target={flyTarget} />}
          </MapContainer>
        </div>
      </div>

      {/* ── 오른쪽: 코스 타임라인 OR 스팟 목록 안내 ── */}
      <div className="timeline-container">
        {isCourseMode ? (
          <>
            <div className="timeline-header-row">
              <div className="timeline-header-title">
                <h2>코스 일정</h2>
                <button
                  className={`edit-course-btn ${isEditMode ? 'active' : ''}`}
                  onClick={() => setIsEditMode(!isEditMode)}
                >
                  <Edit2 size={13} />
                  편집
                </button>
              </div>
              <button
                className="exit-course-btn"
                onClick={() => handleCourseSelect(null)}
              >
                <X size={14} />
                코스 해제
              </button>
            </div>
            
            {isEditMode && (
              <div className="mock-warning-banner">
                <AlertTriangle size={16} />
                <span>⚠️ 코스가 길어지면 당일 여행이 힘들 수 있어요.</span>
              </div>
            )}

            <div className="timeline">
              {courseSteps.map((stepInfo) => (
                <div key={stepInfo.spot.id}>
                  {/* 스팟 아이템 */}
                  <div
                    className={`timeline-item ${activeSpot?.id === stepInfo.spot.id ? 'active' : ''} ${isEditMode ? 'edit-mode' : ''}`}
                    onClick={() => !isEditMode && handleTimelineClick(stepInfo)}
                  >
                    {isEditMode && (
                      <div className="drag-handle">
                        <GripVertical size={18} />
                      </div>
                    )}
                    <div className={`timeline-marker marker-type-${stepInfo.spot.type}`}>
                      {stepInfo.order}
                    </div>
                      <div className="timeline-content">
                        <div className="poi-link">
                          <h3>{stepInfo.spot.name}</h3>
                          {!isEditMode && <MapPin size={15} />}
                        </div>
                        <p className="time-spent">{stepInfo.duration}</p>
                        <div className="poi-tags-row">
                          <div className="poi-tags-inline">
                            {stepInfo.spot.tags.slice(0, 2).map((tag) => (
                              <span key={tag} className="poi-tag-small">
                                #{tag}
                              </span>
                            ))}
                          </div>
                          <div className="poi-access-rating">
                            {[...Array(3)].map((_, i) => (
                              <Footprints 
                                key={i} 
                                size={12} 
                                className={i < (stepInfo.spot.accessibilityRating || 2) ? 'active' : 'inactive'} 
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                      
                      {isEditMode && (
                        <button className="delete-spot-btn">
                          <Trash2 size={16} />
                        </button>
                      )}
                  </div>

                  {/* 이동 수단 */}
                  {stepInfo.transit && (
                    <div className={`timeline-transit ${stepInfo.transit.type}`}>
                      {stepInfo.transit.type === 'bus' ? (
                        <Bus size={20} />
                      ) : (
                        <Footprints size={20} />
                      )}
                      <div className="transit-info">
                        <p>
                          <strong>{stepInfo.transit.line}</strong> ({stepInfo.transit.duration})
                        </p>
                        <p className="transit-cost">{stepInfo.transit.cost}</p>
                        
                        {/* 가성비 비교 인포그래픽 목업 */}
                        {stepInfo.transit.type === 'bus' && (
                          <div className="transit-comparison">
                            <div className="comparison-row">
                              <span className="comp-label taxi">택시</span>
                              <div className="comp-bar-container">
                                <div className="comp-bar taxi" style={{ width: '40%' }}>15분</div>
                              </div>
                              <span className="comp-cost">8,000원</span>
                            </div>
                            <div className="comparison-row">
                              <span className="comp-label bus">버스</span>
                              <div className="comp-bar-container">
                                <div className="comp-bar bus" style={{ width: '70%' }}>30분</div>
                              </div>
                              <span className="comp-cost save">1,500원</span>
                            </div>
                            <div className="comparison-result">
                              🎉 15분 더 걷고 <strong>6,500원 절약!</strong>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        ) : (
          /* ── 기본 모드: 코스 선택 유도 패널 ── */
          <div className="no-course-panel">
            <div className="no-course-icon">🗺️</div>
            <h2>코스를 선택하면<br />경로를 확인할 수 있어요</h2>
            <p>지도에서 스팟을 클릭하거나,<br />아래 코스를 선택해보세요.</p>

            <div className="course-shortcut-list">
              {ALL_COURSES.map((c) => (
                <button
                  key={c.id}
                  className="course-shortcut-card"
                  onClick={() => handleCourseSelect(c.id)}
                >
                  <div
                    className="shortcut-img"
                    style={{
                      background: `linear-gradient(to right, rgba(15,23,42,0.4), rgba(15,23,42,0.1)), url('${c.coverImage}') center/cover`,
                    }}
                  />
                  <div className="shortcut-info">
                    <strong>{c.title}</strong>
                    <span>{c.duration} · {c.cost}</span>
                  </div>
                  <ChevronDown
                    size={16}
                    style={{ transform: 'rotate(-90deg)', color: 'var(--text-light)', flexShrink: 0 }}
                  />
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── 바텀시트 ── */}
      {activeSpot && (
        <SpotBottomSheet
          spot={activeSpot}
          onClose={() => setActiveSpot(null)}
        />
      )}
    </div>
  );
}

export default MapView;
