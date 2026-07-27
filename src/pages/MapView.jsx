import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { Bus, Footprints, MapPin, ChevronDown, ChevronsUp, ChevronsDown, X, ListOrdered, Edit2, Trash2, GripVertical, AlertTriangle, Navigation, ArrowLeft, Plus, Search } from 'lucide-react';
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

const CATEGORY_FILTERS = [
  { id: 'all', label: '전체', variants: ['hub', 'general', 'food', 'leisure', 'lodging', 'support'] },
  { id: 'hub', label: '중심', variants: ['hub'] },
  { id: 'general', label: '일반', variants: ['general'] },
  { id: 'food', label: '음식', variants: ['food'] },
  { id: 'leisure', label: '레저', variants: ['leisure'] },
  { id: 'lodging', label: '숙박', variants: ['lodging'] },
  { id: 'support', label: '기타', variants: ['support'] },
];

const spotEnrichmentCache = new Map();

// ─── 커스텀 마커 아이콘 ───
function createMarkerIcon(label, type, isActive, isCourseMode) {
  const activeClass = isActive ? 'active' : '';
  const dimClass = isCourseMode && !isActive ? 'dimmed' : '';

  const html = `
    <div class="custom-marker ${activeClass} ${dimClass} marker-${type}">
      <span class="marker-label">${label}</span>
    </div>
  `;

  return L.divIcon({
    className: 'custom-icon',
    html,
    iconSize: [32, 40],
    iconAnchor: [16, 40],
    popupAnchor: [0, -40],
  });
}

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
  const [tourSpots, setTourSpots] = useState([]);
  const [tourStatus, setTourStatus] = useState('loading');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [spotScope, setSpotScope] = useState('hub');

  const [activeCategory, setActiveCategory] = useState('all');
  const [customCourse, setCustomCourse] = useState([]);
  const [courseName, setCourseName] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');
  const [customCourse, setCustomCourse] = useState([]);
  const [courseName, setCourseName] = useState('');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [additionalSearchResults, setAdditionalSearchResults] = useState([]);
  const [additionalSearchStatus, setAdditionalSearchStatus] = useState('idle');
  const [sheetY, setSheetY] = useState(null);
  const sheetRef = useRef(null);
  const isDragging = useRef(false);
  const startY = useRef(0);
  const currentY = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => () => {
    isMountedRef.current = false;
  }, []);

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
  const courseSteps = useMemo(
    () => {
      if (activeCourse) {
        return activeCourse.steps.map((step) => ({
          ...step,
          spot: getSpotById(step.spotId),
        })).filter((s) => s.spot);
      }
      return customCourse;
    },
    [activeCourse, customCourse],
  );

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
    if (
      spot.type === 'api_spot'
      && (spot.detailAvailable === false || !spot.address || !spot.image)
      && Number.isFinite(spot.lat)
      && Number.isFinite(spot.lng)
    ) {
      loadSpotEnrichment(spot).then((enrichment) => {
        if (!isMountedRef.current) return;
        setActiveSpot((current) => (
          current?.id === spot.id ? { ...current, ...enrichment } : current
        ));
      });
    }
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

  const handleAddToCustomCourse = useCallback((spot) => {
    setCustomCourse((current) => {
      if (current.some((step) => step.spot.id === spot.id)) {
        return current;
      }

      return [
        ...current,
        {
          spotId: spot.id,
          order: current.length + 1,
          duration: '약 1시간',
          transit: current.length > 0
            ? { type: 'walk', line: '도보 이동', duration: '15분', cost: '무료', stopName: '다음 장소 방향' }
            : null,
          spot,
        },
      ];
    });
    setActiveSpot(null);
  }, []);

  const handleRemoveFromCustomCourse = useCallback((spotId) => {
    setCustomCourse((current) => (
      current
        .filter((step) => step.spot.id !== spotId)
        .map((step, index) => ({ ...step, order: index + 1 }))
    ));
  }, []);

  const handleSaveCustomCourse = () => {
    if (customCourse.length === 0) return;

    const title = courseName.trim() || '나만의 포항 뚜벅이 코스';
    const savedCourse = {
      id: Date.now(),
      title,
      savedAt: new Date().toISOString().slice(0, 10),
      spots: customCourse.length,
      duration: `${customCourse.length}시간`,
      coverColor: 'linear-gradient(135deg, #0055d4, #0099ff)',
      steps: customCourse.map((step) => ({
        ...step,
        spot: {
          id: step.spot.id,
          contentId: step.spot.contentId,
          contentTypeId: step.spot.contentTypeId,
          source: step.spot.source,
          name: step.spot.name,
          lat: step.spot.lat,
          lng: step.spot.lng,
          address: step.spot.address,
          image: step.spot.image,
          thumbnail: step.spot.thumbnail,
          usage: step.spot.usage,
          spotRole: step.spot.spotRole,
          categoryLabel: step.spot.categoryLabel,
          tags: step.spot.tags ?? [],
        },
      })),
    };

    try {
      const saved = JSON.parse(localStorage.getItem('savedCourses') || '[]');
      localStorage.setItem('savedCourses', JSON.stringify([...saved, savedCourse]));
      setCourseName('');
      setShowSaveModal(false);
      setCustomCourse([]);
      navigate('/profile/my-courses');
    } catch {
      alert('코스 저장에 실패했습니다.');
    }
  };
      alert('코스 저장에 실패했습니다.');
    }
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
  const handleTouchStart = (event) => {
    if (window.innerWidth >= 768) return;
    isDragging.current = true;
    startY.current = event.touches[0].clientY;

    const currentYStyle = sheetRef.current?.style.getPropertyValue('--sheet-y');
    currentY.current = currentYStyle ? parseFloat(currentYStyle) : (sheetY ?? getInitialSheetY());

    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none';
    }
  };

  const handleTouchMove = (event) => {
    if (!isDragging.current || !sheetRef.current) return;

    const deltaY = event.touches[0].clientY - startY.current;
    const viewportHeight = window.innerHeight;
    const expandedY = 70;
    const collapsedY = viewportHeight - 115;
    const nextY = Math.min(Math.max(currentY.current + deltaY, expandedY), collapsedY);

    sheetRef.current.style.setProperty('--sheet-y', `${nextY}px`);
  };

  const handleTouchEnd = () => {
    if (!isDragging.current) return;
    isDragging.current = false;

    if (sheetRef.current) {
      sheetRef.current.style.transition = 'transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)';
    }

    const currentYStyle = sheetRef.current?.style.getPropertyValue('--sheet-y');
    let finalY = currentYStyle ? parseFloat(currentYStyle) : currentY.current;
    const viewportHeight = window.innerHeight;
    const expandedY = 70;
    const halfY = viewportHeight * 0.45;
    const collapsedY = viewportHeight - 115;

    if (Math.abs(finalY - currentY.current) < 5) {
      finalY = Math.abs(finalY - expandedY) < 10 ? collapsedY : expandedY;
    } else {
      const totalRange = collapsedY - expandedY;
      const startedFromMiddle = Math.abs(currentY.current - halfY) < 30;
      const threshold = startedFromMiddle ? (totalRange / 5) * 2 : totalRange / 7;

      if (finalY < expandedY + threshold) {
        finalY = expandedY;
      } else if (finalY > collapsedY - threshold) {
        finalY = collapsedY;
      } else {
        finalY = halfY;
      }
    }

    if (sheetRef.current) {
      sheetRef.current.style.setProperty('--sheet-y', `${finalY}px`);
    }
    setSheetY(finalY);
  };

  // ── 렌더링 ──
  const isCourseMode = !!activeCourse;
  const isTimelineMode = isCourseMode || customCourse.length > 0;
  const sheetDisplayY = sheetY ?? getInitialSheetY();
  const isSheetCollapsed = typeof window !== 'undefined'
    ? sheetDisplayY >= window.innerHeight - 165
    : false;
  const visibleTourSpots = useMemo(() => {
    const baseSpots = spotScope === 'all'
      ? tourSpots
      : tourSpots.filter((spot) => spot.spotRole === 'hub_spot' || !spot.spotRole);
    const filteredSpots = spotScope === 'all' && activeCategory !== 'all'
      ? baseSpots.filter((spot) => CATEGORY_FILTERS.find((item) => item.id === activeCategory)?.variants.includes(getMarkerPresentation(spot).variant))
      : baseSpots;
    if (activeSpot && !filteredSpots.some((spot) => spot.id === activeSpot.id)) {
      return [...filteredSpots, activeSpot];
    }
    return filteredSpots;
  }, [activeCategory, activeSpot, spotScope, tourSpots]);
  const mapMarkers = useMemo(
    () => isCourseMode
      ? courseSteps.map((stepInfo) => ({
          spot: stepInfo.spot,
          stepInfo: {
            order: stepInfo.order,
            duration: stepInfo.duration,
            transit: stepInfo.transit,
          },
          label: stepInfo.order,
          variant: 'course',
          active: activeSpot?.id === stepInfo.spot.id,
          dimmed: activeSpot?.id !== stepInfo.spot.id,
        }))
      : visibleTourSpots.map((spot) => {
          const customStep = customCourse.find((step) => step.spot.id === spot.id);
          const presentation = getMarkerPresentation(spot);
          return {
            spot,
            stepInfo: customStep
              ? {
                  order: customStep.order,
                  duration: customStep.duration,
                  transit: customStep.transit,
                }
              : null,
            label: customStep ? customStep.order : presentation.symbol,
            variant: customStep ? 'course' : presentation.variant,
            active: activeSpot?.id === spot.id,
            dimmed: false,
          };
        }),
    [activeSpot?.id, courseSteps, customCourse, isCourseMode, visibleTourSpots],
  );
  const handleMapMarkerClick = useCallback(
    (entry) => handleSpotClick(entry.spot, entry.stepInfo),
    [handleSpotClick],
  );
  const localSearchResults = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase('ko-KR');
    if (!query) return [];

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

        {/* 카카오맵 */}
        <div
          className="map-area"
          onClick={() => {
            setShowCourseDropdown(false);
            setIsSearchFocused(false);
          }}
        >
          <div className="map-search" onClick={(event) => event.stopPropagation()}>
            {!isCourseMode && (
              <div className="map-scope-toggle" aria-label="지도 스팟 범위">
                <button
                  type="button"
                  className={spotScope === 'hub' ? 'active' : ''}
                  onClick={() => {
                    setSpotScope('hub');
                    setActiveCategory('all');
                    setActiveSpot(null);
                  }}
                >
                  중심 스팟
                </button>
                <button
                  type="button"
                  className={spotScope === 'all' ? 'active' : ''}
                  onClick={() => setSpotScope('all')}
                >
                  전체 보기
                </button>
              </div>
            )}
            {!isCourseMode && spotScope === 'all' && (
              <div className="category-filter-bar" aria-label="지도 카테고리 필터">
                {CATEGORY_FILTERS.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    className={`filter-chip ${activeCategory === category.id ? 'active' : ''}`}
                    onClick={() => setActiveCategory(category.id)}
                  >
                    {category.label}
                  </button>
                ))}
              </div>
            )}
            <div className={`map-search-input-wrap ${isSearchFocused ? 'focused' : ''}`}>
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onFocus={() => setIsSearchFocused(true)}
                onKeyDown={handleSearchKeyDown}
                placeholder={isCourseMode ? '현재 코스 스팟 검색' : '포항 스팟 이름 검색'}
                aria-label="지도 스팟 검색"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="map-search-clear"
                  onClick={() => setSearchQuery('')}
                  aria-label="검색어 지우기"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {isSearchFocused && searchQuery.trim() && (
              <div className="map-search-results">
                {localSearchResults.length > 0 && (
                  <section className="map-search-section">
                    <p className="map-search-section-title">
                      {isCourseMode ? '현재 코스' : '관광스팟'}
                    </p>
                    {localSearchResults.map((entry) => (
                      <button
                        type="button"
                        key={entry.spot.id}
                        className="map-search-result"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => handleSearchSelect(entry)}
                      >
                        <MapPin size={16} aria-hidden="true" />
                        <span>
                          <strong>{entry.spot.name}</strong>
                          <small>
                            {[
                              entry.spot.spotRole === 'hub_spot' ? '중심 스팟' : null,
                              entry.spot.categoryLabel,
                              entry.spot.address,
                            ].filter(Boolean).join(' · ')}
                          </small>
                        </span>
                      </button>
                    ))}
                  </section>
                )}
                {!isCourseMode && additionalSearchResults.length > 0 && (
                  <section className="map-search-section">
                    <p className="map-search-section-title">포항의 다른 장소</p>
                    {additionalSearchResults.map((entry) => (
                      <button
                        type="button"
                        key={entry.spot.id}
                        className="map-search-result"
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => handleSearchSelect(entry)}
                      >
                        <MapPin size={16} aria-hidden="true" />
                        <span>
                          <strong>{entry.spot.name}</strong>
                          <small>{[entry.spot.categoryLabel, entry.spot.address].filter(Boolean).join(' · ')}</small>
                        </span>
                      </button>
                    ))}
                  </section>
                )}
                {!isCourseMode && additionalSearchStatus === 'loading' && (
                  <p className="map-search-status">포항의 다른 장소를 찾는 중이에요.</p>
                )}
                {localSearchResults.length === 0
                  && additionalSearchResults.length === 0
                  && additionalSearchStatus !== 'loading' && (
                  <p className="map-search-empty">일치하는 장소가 없습니다.</p>
                )}
              </div>
            )}
          </div>
          {!isCourseMode && spotScope === 'all' && (
            <div className="map-marker-legend" aria-label="지도 마커 범례">
              {MARKER_LEGEND.map((item) => (
                <span key={item.variant}>
                  <i className={`legend-${item.variant}`}>{item.symbol}</i>
                  {item.label}
                </span>
              ))}
            </div>
          )}
          <KakaoMap
            markers={mapMarkers}
            polylineCoordinates={isTimelineMode ? polylineCoords : []}
            flyTarget={flyTarget}
            onMarkerClick={handleMapMarkerClick}
          />
        </div>
      </div>

      {/* ── 오른쪽: 코스 타임라인 OR 스팟 목록 안내 ── */}
      <div
        ref={sheetRef}
        className={`timeline-container ${isSheetCollapsed ? 'collapsed' : ''}`}
        style={{ '--sheet-y': `${sheetDisplayY}px` }}
      >
          className="bottom-sheet-handle-area"
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        >
          {(() => {
            const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
            const currentDisplayedY = sheetDisplayY;
            const isCollapsed = currentDisplayedY >= viewportHeight - 165;
            const isExpanded = currentDisplayedY <= 90;
            if (isCollapsed) {
              return (
                <div className="tap-to-open-hint">
                  <ChevronsUp size={16} />
                  <span>탭 하여 열기</span>
                  <ChevronsUp size={16} />
                </div>
              );
            }

            if (isExpanded) {
              return (
                <div className="tap-to-close-hint">
                  <ChevronsDown size={16} />
                  <span>탭 하여 닫기</span>
                  <ChevronsDown size={16} />
                </div>
              );
            return <div className="bottom-sheet-pill" />;
          })()}
        </div>

        <div className="timeline-content-scroll">
          {isTimelineMode ? (
            <>
            <div className="timeline-header-row">
              <div className="timeline-header-title">
                <h2>{isCourseMode ? '코스 일정' : '내 코스'}</h2>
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
                {isCourseMode ? '코스 해제' : '초기화'}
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
                        <button
                          type="button"
                          className="delete-spot-btn"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleRemoveFromCustomCourse(stepInfo.spot.id);
                          }}
                        >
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
            {!isCourseMode && customCourse.length > 0 && (
              <div className="timeline-footer">
                <button
                  type="button"
                  className="save-custom-course-btn"
                  onClick={() => {
                    setCourseName('');
                    setShowSaveModal(true);
                  }}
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

      {showSaveModal && (
        <div className="save-modal-overlay" onClick={() => setShowSaveModal(false)}>
          <div className="save-modal" onClick={(event) => event.stopPropagation()}>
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
                  onChange={(event) => setCourseName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') handleSaveCustomCourse();
                  }}
                />
                <span className={`save-course-char-count ${courseName.length >= 20 ? 'limit' : ''}`}>
                  {courseName.length}/20
                </span>
              </div>
            </div>
            <div className="save-modal-actions">
              <button
                type="button"
                className="save-modal-cancel"
                onClick={() => setShowSaveModal(false)}
              >
                취소
              </button>
              <button
                type="button"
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
