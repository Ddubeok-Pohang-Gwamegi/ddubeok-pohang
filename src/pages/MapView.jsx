import { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { Bus, Footprints, MapPin, ChevronDown, ChevronsUp, ChevronsDown, X, ListOrdered, Edit2, Trash2, GripVertical, AlertTriangle, Navigation, ArrowLeft, Plus } from 'lucide-react';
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
        <span class="marker-order">${type === 'bus_stop' || type === 'transport_hub' ? '🚌' : type === 'food' ? '🍽️' : type === 'lodging' ? '🛏️' : type === 'leisure_facility' ? '🎢' : label}</span>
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
  
  // 기능 고도화: 카테고리 필터와 내 코스 만들기 상태
  const [activeCategory, setActiveCategory] = useState('all');
  const [customCourse, setCustomCourse] = useState([]);
  const [courseName, setCourseName] = useState('');
  const [showSaveModal, setShowSaveModal] = useState(false);

  // 바텀 시트 (드래그) 상태
  const [sheetY, setSheetY] = useState(null); // 숫자로 위치 직접 관리
  const sheetRef = useRef(null);
  const isDragging = useRef(false);
  const startY = useRef(0);
  const currentY = useRef(0);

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
    : customCourse; // customCourse가 있으면 우선 렌더링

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

  const handleSaveCustomCourse = () => {
    if (customCourse.length === 0) return;
    const title = courseName.trim() || '나만의 추천 코스';

    try {
      const existingStr = localStorage.getItem('savedCourses');
      const savedCourses = existingStr ? JSON.parse(existingStr) : [];
      
      const newCourse = {
        id: Date.now(),
        title: title,
        savedAt: new Date().toISOString().split('T')[0],
        spots: customCourse.length,
        duration: `${customCourse.length}시간`,
        coverColor: 'linear-gradient(135deg, #0055d4, #0099ff)',
        steps: customCourse
      };

      savedCourses.push(newCourse);
      localStorage.setItem('savedCourses', JSON.stringify(savedCourses));
      setCourseName('');
      setShowSaveModal(false);
      navigate('/my-courses');
    } catch (e) {
      alert('코스 저장에 실패했습니다.');
    }
  };

  const handleAddToCustomCourse = (spot) => {
    // 이미 추가된 장소인지 확인
    if (customCourse.find(c => c.spot.id === spot.id)) {
      alert('이미 코스에 추가된 장소입니다.');
      return;
    }
    const newStep = {
      spotId: spot.id,
      order: customCourse.length + 1,
      duration: '약 1시간',
      transit: customCourse.length > 0 ? { type: 'foot', line: '도보 이동', duration: '15분', cost: '무료' } : null,
      spot: spot
    };
    setCustomCourse([...customCourse, newStep]);
    setActiveSpot(null);
  };

  const handleRemoveFromCustomCourse = (spotId) => {
    setCustomCourse(customCourse.filter(c => c.spot.id !== spotId).map((c, idx) => ({ ...c, order: idx + 1 })));
  };

  const handleTimelineClick = (stepInfo) => {
    const spot = stepInfo.spot;
    setActiveSpot({ ...spot, order: stepInfo.order, duration: stepInfo.duration, transit: stepInfo.transit });
    setFlyTarget({ lat: spot.lat, lng: spot.lng });
  };

  // ── 바텀 시트 드래그 로직 (자유 이동 + 양끝 스냅) ──
  const getInitialSheetY = () => {
    if (typeof window === 'undefined') return 400;
    return window.innerHeight * 0.45;
  };

  const handleTouchStart = (e) => {
    if (window.innerWidth >= 768) return; 
    isDragging.current = true;
    startY.current = e.touches[0].clientY;
    
    // 현재 CSS 변수 값을 읽어서 정확한 시작 위치 기록 (클릭 시 튀는 현상 방지)
    const currentYStr = sheetRef.current?.style.getPropertyValue('--sheet-y');
    currentY.current = currentYStr ? parseFloat(currentYStr) : (sheetY !== null ? sheetY : getInitialSheetY());
    
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none';
    }
  };

  const handleTouchMove = (e) => {
    if (!isDragging.current || !sheetRef.current) return;
    const deltaY = e.touches[0].clientY - startY.current;
    let newY = currentY.current + deltaY;
    
    const vh = window.innerHeight;
    const EXPANDED_Y = 70;
    const COLLAPSED_Y = vh - 115; // 패널 하한선 (닫힌 상태 높이)
    
    if (newY < EXPANDED_Y) newY = EXPANDED_Y; 
    if (newY > COLLAPSED_Y) newY = COLLAPSED_Y; 
    
    sheetRef.current.style.setProperty('--sheet-y', `${newY}px`);
  };

  const handleTouchEnd = () => {
    if (!isDragging.current) return;
    isDragging.current = false;
    
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)'; 
    }
    
    const currentYStr = sheetRef.current?.style.getPropertyValue('--sheet-y');
    let finalY = currentYStr ? parseFloat(currentYStr) : currentY.current;
    
    const vh = window.innerHeight;
    const EXPANDED_Y = 70;
    const HALF_Y = vh * 0.45;
    const COLLAPSED_Y = vh - 115;

    // 제자리 클릭(탭) 시 상태 토글
    if (Math.abs(finalY - currentY.current) < 5) {
      let targetY = finalY;
      
      if (Math.abs(finalY - EXPANDED_Y) < 10) {
        targetY = COLLAPSED_Y; // 완전히 열려있으면 닫기
      } else if (Math.abs(finalY - COLLAPSED_Y) < 10) {
        targetY = EXPANDED_Y; // 완전히 닫혀있으면 열기
      }
      
      if (sheetRef.current) {
        sheetRef.current.style.setProperty('--sheet-y', `${targetY}px`);
      }
      setSheetY(targetY);
      return;
    }

    const isStartingFromMiddle = Math.abs(currentY.current - HALF_Y) < 30;
    const totalRange = COLLAPSED_Y - EXPANDED_Y;

    if (isStartingFromMiddle) {
      // 중간에서 시작한 경우: 2:1:2 비율 (다른 상태로 넘어갈 때 민감)
      const twoFifths = (totalRange / 5) * 2;
      if (finalY < EXPANDED_Y + twoFifths) {
        finalY = EXPANDED_Y;
      } else if (finalY > COLLAPSED_Y - twoFifths) {
        finalY = COLLAPSED_Y;
      } else {
        finalY = HALF_Y;
      }
    } else {
      // 상/하단에서 시작한 경우: 1:5:1 비율 (중간 상태로 넘어갈 때 매우 민감)
      const oneSeventh = totalRange / 7;
      if (finalY < EXPANDED_Y + oneSeventh) {
        finalY = EXPANDED_Y;
      } else if (finalY > COLLAPSED_Y - oneSeventh) {
        finalY = COLLAPSED_Y;
      } else {
        finalY = HALF_Y;
      }
    }

    if (sheetRef.current) {
      sheetRef.current.style.setProperty('--sheet-y', `${finalY}px`);
    }
    setSheetY(finalY);
  };

  // ── 렌더링 ──
  const isCourseMode = !!activeCourse;
  
  // 카테고리 맵
  const CATEGORIES = [
    { id: 'all', label: '전체보기' },
    { id: 'tourist_spot', label: '🏞️ 관광/레저' },
    { id: 'food', label: '🍽️ 음식점' },
    { id: 'lodging', label: '🛏️ 숙박' },
    { id: 'transport_hub', label: '🚌 교통' },
  ];

  // 스팟 필터링 (activeCategory에 따라)
  const filteredSpots = ALL_SPOTS.filter(spot => {
    if (activeCategory === 'all') return true;
    if (activeCategory === 'tourist_spot') return spot.type === 'tourist_spot' || spot.type === 'spot' || spot.type === 'leisure_facility';
    if (activeCategory === 'transport_hub') return spot.type === 'transport_hub' || spot.type === 'bus_stop';
    return spot.type === activeCategory;
  });

  // 커스텀 코스에 포함된 스팟 ID 목록 (클러스터링에서 제외하기 위함)
  const customCourseSpotIds = new Set(customCourse.map(c => c.spot.id));
  const clusteredSpots = filteredSpots.filter(spot => !customCourseSpotIds.has(spot.id));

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

        {/* ── 카테고리 필터 칩 영역 ── */}
        {!isCourseMode && (
          <div className="category-filter-bar">
            {CATEGORIES.map(cat => (
              <button
                key={cat.id}
                className={`filter-chip ${activeCategory === cat.id ? 'active' : ''}`}
                onClick={() => setActiveCategory(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        )}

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

            {/* 코스 경로 폴리라인 (코스 선택 또는 커스텀 코스) */}
            {(isCourseMode || customCourse.length > 0) && polylineCoords.length > 1 && (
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
              : (
                  <>
                    {/* 커스텀 코스에 포함된 스팟들은 클러스터 외부에서 순서 배지와 함께 렌더링 */}
                    {customCourse.map((stepInfo) => (
                      <Marker
                        key={`custom-${stepInfo.spot.id}`}
                        position={[stepInfo.spot.lat, stepInfo.spot.lng]}
                        icon={createMarkerIcon(
                          stepInfo.order,
                          stepInfo.spot.type,
                          activeSpot?.id === stepInfo.spot.id,
                          false // 커스텀 코스는 희미해지지 않음
                        )}
                        eventHandlers={{
                          click: () => handleSpotClick(stepInfo.spot),
                        }}
                      />
                    ))}

                    <MarkerClusterGroup chunkedLoading maxClusterRadius={50}>
                      {clusteredSpots.map((spot) => (
                        <Marker
                          key={spot.id}
                          position={[spot.lat, spot.lng]}
                          icon={createMarkerIcon(
                            '●',
                            spot.type,
                            activeSpot?.id === spot.id,
                            false
                          )}
                          eventHandlers={{
                            click: () => handleSpotClick(spot),
                          }}
                        />
                      ))}
                    </MarkerClusterGroup>
                  </>
                )}

            {flyTarget && <MapFlyTo target={flyTarget} />}
          </MapContainer>
        </div>
      </div>

      {/* ── 오른쪽: 코스 타임라인 OR 스팟 목록 안내 ── */}
      <div 
        ref={sheetRef}
        className="timeline-container"
        style={{ '--sheet-y': `${sheetY !== null ? sheetY : getInitialSheetY()}px` }}
      >
        {/* 모바일 전용 드래그 핸들 */}
        <div 
          className="bottom-sheet-handle-area"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {(() => {
            const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
            const currentDisplayedY = sheetY !== null ? sheetY : getInitialSheetY();
            const isCollapsed = currentDisplayedY >= vh - 165;
            const isExpanded = currentDisplayedY <= 90;
            if (isCollapsed) {
              return (
                <div className="tap-to-open-hint">
                  <ChevronsUp size={16} />
                  <span>탭 하여 열기</span>
                  <ChevronsUp size={16} />
                </div>
              );
            } else if (isExpanded) {
              return (
                <div className="tap-to-close-hint">
                  <ChevronsDown size={16} />
                  <span>탭 하여 닫기</span>
                  <ChevronsDown size={16} />
                </div>
              );
            } else {
              return <div className="bottom-sheet-pill"></div>;
            }
          })()}
        </div>

        <div className="timeline-content-scroll">
          {isCourseMode || customCourse.length > 0 ? (
            <>
              <div className="timeline-header-row">
              <div className="timeline-header-title">
                <h2>{activeCourse ? '코스 일정' : '내 코스 (임시)'}</h2>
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
                onClick={() => {
                  handleCourseSelect(null);
                  setCustomCourse([]);
                }}
              >
                <X size={14} />
                {activeCourse ? '코스 해제' : '초기화'}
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
                        <button className="delete-spot-btn" onClick={() => handleRemoveFromCustomCourse(stepInfo.spot.id)}>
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
            
            {/* 임시 코스 저장 버튼 */}
            {!activeCourse && customCourse.length > 0 && (
              <div className="timeline-footer">
                <button
                  className="save-custom-course-btn"
                  onClick={() => { setCourseName(''); setShowSaveModal(true); }}
                >
                  💾 내 코스로 저장하기
                </button>
              </div>
            )}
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
      </div>

      {/* ── 바텀시트 ── */}
      {activeSpot && (
        <SpotBottomSheet
          spot={activeSpot}
          onClose={() => setActiveSpot(null)}
          onAddToCourse={!isCourseMode ? handleAddToCustomCourse : undefined}
        />
      )}

      {/* ── 코스 저장 모달 ── */}
      {showSaveModal && (
        <div className="save-modal-overlay" onClick={() => setShowSaveModal(false)}>
          <div className="save-modal" onClick={(e) => e.stopPropagation()}>
            <div className="save-modal-header">
              <span className="save-modal-icon">💾</span>
              <h3>코스 이름 설정</h3>
              <p>내 코스에 저장할 이름을 입력해 주세요.</p>
            </div>
            <div className="save-modal-body">
              <div className="save-course-input-wrap">
                <input
                  className="save-course-name-input"
                  type="text"
                  placeholder="예) 포항 당일치기 코스"
                  maxLength={20}
                  value={courseName}
                  autoFocus
                  onChange={(e) => setCourseName(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveCustomCourse()}
                />
                <span className={`save-course-char-count ${courseName.length >= 20 ? 'limit' : ''}`}>
                  {courseName.length}/20
                </span>
              </div>
            </div>
            <div className="save-modal-actions">
              <button
                className="save-modal-cancel"
                onClick={() => setShowSaveModal(false)}
              >
                취소
              </button>
              <button
                className="save-modal-confirm"
                onClick={handleSaveCustomCourse}
              >
                저장하기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MapView;
