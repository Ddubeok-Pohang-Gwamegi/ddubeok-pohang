import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
import MarkerClusterGroup from 'react-leaflet-cluster';
import { Bus, Footprints, MapPin, ChevronDown, ChevronsUp, ChevronsDown, X, ListOrdered, Edit2, Trash2, AlertTriangle, Navigation, ArrowLeft, ArrowUp, ArrowDown, Plus, Search } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import { ALL_SPOTS, getSpotById } from '../data/spots';
import { loadTourSpots, resetTourSpotsCache } from '../services/tourSpots';
import { loadTransitGraph } from '../services/transitGraph';
import { computeAccessibility, buildWeights, planCandidates, WALK_PROFILES } from '../lib/routing/index.js';
import { formatDuration, formatKrw } from '../lib/routeFormat';
import { searchAdditionalPlaces } from '../services/supplementaryApis';
import SpotBottomSheet from '../components/SpotBottomSheet';
import KakaoMap from '../components/KakaoMap';
import { useSavedCourses } from '../state/SavedCoursesProvider';
import { useCourseDraft } from '../state/CourseDraftProvider';
import { useSharedCourses } from '../state/SharedCoursesProvider';
import { getEditorialCourseById, getEditorialCover } from '../lib/editorialCourses';
import { getCourseStayDuration } from '../lib/editorialCourseTime.js';
import { useAuth } from '../state/AuthProvider';
import { useSpotDiscovery } from '../state/spotDiscoveryContext';
import SpotVisitCandidatePanel from '../features/spotDiscovery/components/SpotVisitCandidatePanel';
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

const MARKER_LEGEND = [
  { variant: 'hub', label: '중심(거점)', symbol: '⭐' },
  { variant: 'general', label: '일반 스팟', symbol: '📍' },
  { variant: 'food', label: '음식점', symbol: '🍽️' },
  { variant: 'leisure', label: '레저', symbol: '🎢' },
  { variant: 'lodging', label: '숙박', symbol: '🛏️' },
  { variant: 'support', label: '기타 편의', symbol: 'ℹ️' },
];

function toSavedMapCourse(savedCourse) {
  const steps = Array.isArray(savedCourse?.steps) ? savedCourse.steps : [];
  const firstSpot = steps[0]?.spot;
  return {
    ...savedCourse,
    id: savedCourse.id,
    mapCenter: firstSpot && Number.isFinite(firstSpot.lat) && Number.isFinite(firstSpot.lng)
      ? [firstSpot.lat, firstSpot.lng]
      : [36.035, 129.36],
    mapZoom: 13,
    steps,
  };
}

function savedCourseCover(savedCourse) {
  if (savedCourse?.coverImage) {
    return `linear-gradient(to right, rgba(15,23,42,0.4), rgba(15,23,42,0.1)), url('${savedCourse.coverImage}') center/cover`;
  }
  return savedCourse?.coverColor || 'linear-gradient(135deg, #0055d4, #0099ff)';
}

function getMarkerPresentation(spot) {
  if (spot.spotRole === 'hub_spot') return { variant: 'hub', symbol: '⭐' };
  if (spot.usage === 'food') return { variant: 'food', symbol: '🍽️' };
  if (spot.usage === 'leisure_facility') return { variant: 'leisure', symbol: '🎢' };
  if (spot.usage === 'lodging') return { variant: 'lodging', symbol: '🛏️' };
  if (spot.spotRole === 'general_spot') return { variant: 'general', symbol: '📍' };
  return { variant: 'support', symbol: 'ℹ️' };
}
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
  const { saveCourse, removeCourse, savedCourses, syncing: savedCoursesSyncing } = useSavedCourses();
  const { draftSteps: customCourse, addSpot, removeSpot, reorderSpots, clearDraft } = useCourseDraft();
  const { courses: sharedCourses, editorialCourses, status: sharedStatus, refresh: refreshShared } = useSharedCourses();
  const { isLoggedIn } = useAuth();
  const spotDiscovery = useSpotDiscovery();
  const stopSpotDiscovery = spotDiscovery.stop;

  const courseIdParam = searchParams.get('courseId');
  const savedCourseIdParam = searchParams.get('savedCourseId');
  const isNavigationMode = searchParams.get('mode') === 'navigation';
  const selectedSavedCourse = useMemo(
    () => savedCourses.find((course) => String(course.id) === String(savedCourseIdParam)) ?? null,
    [savedCourseIdParam, savedCourses],
  );
  const selectedCourse = useMemo(() => {
    if (courseIdParam) {
      const course = getEditorialCourseById(sharedCourses, courseIdParam)
        || sharedCourses.find((item) => String(item.id) === String(courseIdParam));
      return course ? { type: 'recommended', id: course.id, course } : null;
    }
    if (!selectedSavedCourse) return null;
    if (selectedSavedCourse.kind === 'course') {
      const course = getEditorialCourseById(sharedCourses, selectedSavedCourse.courseId)
        || sharedCourses.find((item) => String(item.id) === String(selectedSavedCourse.courseId));
      return course ? { type: 'recommended', id: course.id, course } : null;
    }
    return { type: 'saved', id: selectedSavedCourse.id, course: toSavedMapCourse(selectedSavedCourse) };
  }, [courseIdParam, selectedSavedCourse, sharedCourses]);
  const activeCourse = selectedCourse?.course ?? null;

  // 삭제됐거나 로그인 전환 뒤 현재 저장소에서 찾을 수 없는 개인 코스 URL은
  // 오류 화면 대신 전체 지도로 안전하게 복귀한다. 동기화 중에는 성급히 지우지 않는다.
  useEffect(() => {
    if (!savedCourseIdParam || savedCoursesSyncing || selectedSavedCourse) return;
    setSearchParams({}, { replace: true });
  }, [savedCourseIdParam, savedCoursesSyncing, selectedSavedCourse, setSearchParams]);

  const customCourseShortcuts = useMemo(
    () => savedCourses
      .filter((course) => course.kind === 'custom')
      .map((saved) => ({ saved, course: toSavedMapCourse(saved), type: 'saved' })),
    [savedCourses],
  );

  const bookmarkedCourseShortcuts = useMemo(() => {
    return savedCourses
      .filter((course) => course.kind === 'course')
      .map((saved) => {
        const course = getEditorialCourseById(sharedCourses, saved.courseId)
          || sharedCourses.find((item) => String(item.id) === String(saved.courseId));
        return course ? { saved, course, type: 'recommended' } : null;
      })
      .filter(Boolean);
  }, [savedCourses, sharedCourses]);

  const [activeSpot, setActiveSpot] = useState(null);
  const spotSelectionRequestRef = useRef(0);
  const kakaoMapRef = useRef(null);
  const [showCourseDropdown, setShowCourseDropdown] = useState(false);
  const [showAllCustomCourses, setShowAllCustomCourses] = useState(false);
  const [showAllBookmarkedCourses, setShowAllBookmarkedCourses] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [tourSpots, setTourSpots] = useState([]);
  const [tourStatus, setTourStatus] = useState('loading');
  const [tourLoadRetry, setTourLoadRetry] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [showVisitCandidates, setShowVisitCandidates] = useState(false);
  const searchInputRef = useRef(null);
  const [spotScope, setSpotScope] = useState('hub');
  const [transitGraph, setTransitGraph] = useState(null);
  const [legComparisons, setLegComparisons] = useState(new Map());

  const [activeCategory, setActiveCategory] = useState('all');
  const [courseName, setCourseName] = useState('');
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [additionalSearchResults, setAdditionalSearchResults] = useState([]);
  const [additionalSearchStatus, setAdditionalSearchStatus] = useState('idle');
  // 바텀 시트 (드래그) 상태
  const [sheetY, setSheetY] = useState(null);
  const sheetRef = useRef(null);
  const isDragging = useRef(false);
  const startY = useRef(0);
  const currentY = useRef(0);
  const isMountedRef = useRef(true);

  useEffect(() => {
    // React StrictMode는 개발 환경에서 effect를 setup → cleanup → setup 순서로
    // 한 번 더 검증한다. 재설정하지 않으면 이후 스팟 선택이 모두 무시된다.
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => () => {
    stopSpotDiscovery({ silent: true });
  }, [stopSpotDiscovery]);

  // ── API에서 투어 스팟 불러오기 ──
  useEffect(() => {
    let cancelled = false;
    if (tourLoadRetry > 0) resetTourSpotsCache();
    setTourStatus('loading');
    loadTourSpots()
      .then((payload) => {
        if (cancelled) return;
        const spots = payload.spots ?? [];
        setTourSpots(spots);
        setTourStatus(spots.length > 0 ? 'ready' : 'error');
      })
      .catch(() => {
        if (cancelled) return;
        setTourStatus('error');
      });
    return () => { cancelled = true; };
  }, [tourLoadRetry]);

  useEffect(() => {
    if (activeCourse) {
      setAdditionalSearchResults([]);
      setAdditionalSearchStatus('idle');
      return undefined;
    }
    const query = searchQuery.trim();
    if (!query) {
      setAdditionalSearchResults([]);
      setAdditionalSearchStatus('idle');
      return undefined;
    }
    setAdditionalSearchStatus('loading');
    const timerId = window.setTimeout(() => {
      searchAdditionalPlaces(query, { size: 8 })
        .then((payload) => {
          const places = (payload.places ?? []).map((place) => ({
            spot: {
              id: `kakao-${place.placeId}`,
              contentId: place.placeId,
              name: place.name,
              address: place.address,
              lat: place.lat,
              lng: place.lng,
              type: 'general_spot',
              categoryLabel: place.category || '일반 장소',
              tags: [],
              description: '카카오 장소검색 결과',
              image: '',
              source: 'kakao',
            },
          })).filter(({ spot }) => Number.isFinite(spot.lat) && Number.isFinite(spot.lng));
          setAdditionalSearchResults(places);
          setAdditionalSearchStatus('ready');
        })
        .catch(() => {
          setAdditionalSearchResults([]);
          setAdditionalSearchStatus('error');
        });
    }, 300);
    return () => window.clearTimeout(timerId);
  }, [activeCourse, searchQuery]);

  // ── 노선망 그래프 (뚜벅이 접근성 등급 + 실제 도보/택시/버스 비교기에 쓴다) ──
  useEffect(() => {
    let cancelled = false;
    loadTransitGraph()
      .then(({ graph }) => { if (!cancelled) setTransitGraph(graph); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // 코스 선택 시 해당 코스 중심으로 지도 이동
  useEffect(() => {
    if (activeCourse) {
      kakaoMapRef.current?.flyToCenter(activeCourse.mapCenter, activeCourse.mapZoom);
      setActiveSpot(null);
    } else {
      kakaoMapRef.current?.flyToCenter([36.0350, 129.3600], 13);
    }
  }, [courseIdParam, activeCourse]);

  // 코스 선택 시 사용할 스팟 목록과 폴리라인
  const courseSteps = useMemo(
    () => {
      if (activeCourse) {
        return activeCourse.steps.map((step) => ({
          ...step,
          spot: step.spot || tourSpots.find((s) => s.id === step.spotId) || getSpotById(step.spotId),
        })).filter((s) => s.spot);
      }
      return customCourse;
    },
    [activeCourse, customCourse, tourSpots],
  );

  // ── 뚜벅이 접근성 등급 (plan.md Phase 6 "공짜 부산물") ──
  // 노선망 그래프에서 실제로 계산한다. 그래프가 아직 안 실렸으면 등급을 매기지 않는다
  // (로딩 중이라고 임의의 중간값을 보여주면 그 자체가 거짓 정보가 된다).
  const spotAccessibility = useMemo(() => {
    if (!transitGraph) return new Map();
    const map = new Map();
    courseSteps.forEach(({ spot }) => {
      if (!spot || map.has(spot.id)) return;
      map.set(spot.id, computeAccessibility(transitGraph, spot));
    });
    return map;
  }, [transitGraph, courseSteps]);

  // ── 구간별 실제 도보/택시/버스 비교 (TODO(mock) 대체) ──
  // 이전 정류장이 아니라 "코스의 이전 스팟"을 기준으로, 실제 라우팅 코어로 계산한다.
  useEffect(() => {
    if (!transitGraph || courseSteps.length < 2) {
      setLegComparisons(new Map());
      return;
    }
    const weights = buildWeights();
    const departAtSeconds = (() => {
      const now = new Date();
      return now.getHours() * 3600 + now.getMinutes() * 60;
    })();

    const next = new Map();
    for (let i = 1; i < courseSteps.length; i += 1) {
      const from = courseSteps[i - 1].spot;
      const to = courseSteps[i].spot;
      if (!from || !to) continue;
      const { plans } = planCandidates({
        origin: from,
        destination: to,
        departAtSeconds,
        graph: transitGraph,
        weights,
        walkSpeed: WALK_PROFILES.normal,
      });
      const taxiPlan = plans.find((plan) => plan.kind === 'taxi');
      const transitPlan = plans
        .filter((plan) => plan.kind === 'transit' || plan.kind === 'transit+taxi')
        .sort((a, b) => a.totalSeconds - b.totalSeconds)[0];
      if (taxiPlan && transitPlan) {
        next.set(to.id, { taxiPlan, transitPlan });
      }
    }
    setLegComparisons(next);
  }, [transitGraph, courseSteps]);

  // KakaoMap의 polylineCoordinates 이펙트는 이 배열을 참조 비교로 deps 판정한다.
  // 매 렌더 새 배열을 넘기면 이펙트가 계속 재실행되고, 렌더가 idle 이벤트를 다시 부르면서
  // 무한 렌더 루프가 될 수 있다 — 반드시 courseSteps가 바뀔 때만 새로 만든다.
  const polylineCoords = useMemo(
    () => courseSteps.map((s) => [s.spot.lat, s.spot.lng]),
    [courseSteps],
  );
  const polylineOptions = {
    color: '#0055d4',
    weight: 3.5,
    dashArray: '8, 6',
    opacity: 0.75,
  };

  const handleSpotClick = (spot, stepInfo = null, moveMap = true) => {

    const selectionRequest = spotSelectionRequestRef.current + 1;
    spotSelectionRequestRef.current = selectionRequest;
    setShowCourseDropdown(false);
    const openSpot = (enrichment = {}) => {

      if (!isMountedRef.current || spotSelectionRequestRef.current !== selectionRequest) return;
      const enrichedSpot = { ...spot, ...enrichment };
      if (enrichment.image) {
        setTourSpots((current) => current.map((item) => (
          item.id === spot.id ? { ...item, ...enrichment } : item
        )));
      }

      setActiveSpot({ ...enrichedSpot, ...(stepInfo ?? {}) });
    };

    if (moveMap && Number.isFinite(spot.lat) && Number.isFinite(spot.lng)) {
      kakaoMapRef.current?.flyTo(spot.lat, spot.lng);
    }

    openSpot();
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

  const handleSavedCourseSelect = (savedCourse) => {
    if (savedCourse.kind === 'course') {
      handleCourseSelect(savedCourse.courseId);
      return;
    }
    setSearchParams({ savedCourseId: String(savedCourse.id) });
    setShowCourseDropdown(false);
    setActiveSpot(null);
  };

  const handleAddToCustomCourse = useCallback((spot) => {
    addSpot(spot);
    setActiveSpot(null);
  }, [addSpot]);

  const handleRemoveFromCustomCourse = useCallback((spotId) => {
    removeSpot(spotId);
  }, [removeSpot]);

  const handleMoveCustomCourseSpot = useCallback((fromIndex, toIndex) => {
    reorderSpots(fromIndex, toIndex);
  }, [reorderSpots]);

  const handleSaveCustomCourse = async () => {
    if (customCourse.length === 0) return;

    const title = courseName.trim() || '나만의 포항 뚜벅이 코스';
    const savedCourse = {
      id: `custom-${Date.now()}`,
      kind: 'custom',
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
          copyrightType: step.spot.copyrightType,
          images: step.spot.images,
          photoCredits: step.spot.photoCredits,
          usage: step.spot.usage,
          spotRole: step.spot.spotRole,
          categoryLabel: step.spot.categoryLabel,
          tags: step.spot.tags ?? [],
        },
      })),
    };

    try {
      await saveCourse(savedCourse);
      setCourseName('');
      setShowSaveModal(false);
      clearDraft();
      navigate('/profile/my-courses');
    } catch {
      alert('코스 저장에 실패했습니다.');
    }
  };

  const handleDeleteSelectedSavedCourse = async () => {
    if (selectedCourse?.type !== 'saved' || !selectedSavedCourse) return;
    if (!window.confirm(`'${selectedSavedCourse.title}' 코스를 삭제할까요?`)) return;

    try {
      await removeCourse(selectedSavedCourse.id);
      setSearchParams({}, { replace: true });
      setActiveSpot(null);
    } catch {
      alert('코스를 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    }
  };

  const handleTimelineClick = (stepInfo) => {
    handleSpotClick(stepInfo.spot, {
      order: stepInfo.order,
      duration: stepInfo.duration,
      transit: stepInfo.transit,
    });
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
    return visibleTourSpots
      .filter((spot) => spot.name.toLowerCase().includes(query))
      .map((spot) => ({ spot }));
  }, [searchQuery, visibleTourSpots]);

  const handleSearchSelect = (entry) => {
    if (entry.spot.source === 'kakao') {
      setTourSpots((current) => current.some((spot) => spot.id === entry.spot.id)
        ? current
        : [...current, entry.spot]);
    }
    handleSpotClick(entry.spot, entry.stepInfo);
    setSearchQuery('');
    setIsSearchFocused(false);
    setIsSearchExpanded(false);
  };
  const handleSearchKeyDown = (e) => {
    if (e.key === 'Escape') {
      setSearchQuery('');
      setIsSearchFocused(false);
      setIsSearchExpanded(false);
    }
  };
  const handleSearchIconClick = () => {
    setIsSearchExpanded(true);
    setTimeout(() => searchInputRef.current?.focus(), 50);
  };
  const handleSearchCollapse = () => {
    if (!searchQuery) {
      setIsSearchExpanded(false);
      setIsSearchFocused(false);
    }
  };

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
                    ? `추천 체류 ${getCourseStayDuration(activeCourse).label}`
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
                {editorialCourses.map((c) => (
                  <button
                    key={c.id}
                    className={`dropdown-item ${activeCourse?.id === c.id ? 'selected' : ''}`}
                    onClick={() => handleCourseSelect(c.id)}
                  >
                    <span className="dropdown-item-title">{c.title}</span>
                    <span className="dropdown-item-meta">
                      체류 {getCourseStayDuration(c).label} · {c.steps.length}개 스팟
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className={`live-location-controls ${spotDiscovery.isActive ? 'is-tracking' : ''}`}>
          <button
            type="button"
            disabled={spotDiscovery.status === 'starting' || (isLoggedIn && tourStatus !== 'ready')}
            onClick={() => {
              if (!isLoggedIn) {
                navigate('/profile/account');
                return;
              }
              if (spotDiscovery.status === 'stopped' && spotDiscovery.candidates.length > 0) {
                setShowVisitCandidates(true);
                return;
              }
              if (spotDiscovery.isActive) spotDiscovery.stop();
              else spotDiscovery.start({ spots: tourSpots, courseId: activeCourse?.id ?? null });
            }}
          >
            {!isLoggedIn
              ? '로그인 후 스팟 발견'
              : spotDiscovery.status === 'starting'
                ? '탐험 준비 중…'
                : spotDiscovery.isActive
                  ? '스팟 발견 중지'
                  : spotDiscovery.status === 'stopped' && spotDiscovery.candidates.length > 0
                    ? '인증 후보 먼저 확인'
                  : '스팟 발견 시작'}
          </button>
          {spotDiscovery.candidates.length > 0 && (
            <button
              type="button"
              className="visit-candidate-open"
              onClick={() => setShowVisitCandidates(true)}
            >
              인증 가능 {spotDiscovery.candidates.length}곳
            </button>
          )}
          <span role="status">
            {!isLoggedIn && '로그인 사용자만 방문 인증과 XP 적립을 이용할 수 있어요.'}
            {isLoggedIn && spotDiscovery.status === 'idle' && '시작하면 인증을 위해 위치 기록을 최대 24시간 임시 보관합니다.'}
            {spotDiscovery.status === 'stopped' && (
              spotDiscovery.candidates.length > 0
                ? '스팟 발견이 중지됐어요. 남은 후보를 인증해 주세요.'
                : '스팟 발견이 중지됐어요. 언제든 다시 시작할 수 있어요.'
            )}
            {spotDiscovery.status === 'waiting' && '위치 신호를 기다리고 있어요…'}
            {spotDiscovery.position && `내 위치 · 정확도 약 ${Math.round(spotDiscovery.position.accuracy)}m · ${new Date(spotDiscovery.position.updatedAt).toLocaleTimeString('ko-KR')} 갱신`}
            {spotDiscovery.isSyncing && ' · 서버 확인 중'}
            {spotDiscovery.error}
          </span>
          {courseIdParam && !activeCourse && <span role="status">{sharedStatus === 'loading' ? '공유 코스 로딩 중…' : sharedStatus === 'error' ? <button onClick={refreshShared}>공유 코스 다시 불러오기</button> : '코스를 찾을 수 없습니다.'}</span>}
        </div>

        {/* 카카오맵 */}
        <div
          className="map-area"
          onClick={() => {
            setShowCourseDropdown(false);
            setIsSearchFocused(false);
            if (!searchQuery) setIsSearchExpanded(false);
          }}
        >
          <div className="map-search" onClick={(event) => event.stopPropagation()}>
            <div className="map-top-row">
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
              {!isCourseMode && !isSearchExpanded && (
                <button
                  type="button"
                  className="map-route-btn"
                  onClick={() => navigate('/route')}
                >
                  <Navigation size={15} />
                  길찾기
                </button>
              )}
              {/* 모바일: 아이콘만 표시 → 탭하면 입력창 확장 */}
              <button
                type="button"
                className={`map-search-icon-btn ${isSearchExpanded ? 'hidden' : ''}`}
                onClick={handleSearchIconClick}
                aria-label="스팟 검색"
              >
                <Search size={20} />
              </button>
              <div className={`map-search-input-wrap ${isSearchFocused ? 'focused' : ''} ${isSearchExpanded ? 'expanded' : ''}`}>
                <Search size={18} aria-hidden="true" />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  onFocus={() => setIsSearchFocused(true)}
                  onBlur={handleSearchCollapse}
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
                <button
                  type="button"
                  className="map-search-close-btn"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { setSearchQuery(''); setIsSearchExpanded(false); setIsSearchFocused(false); }}
                  aria-label="검색 닫기"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {!isCourseMode && spotScope === 'all' && (
              <div className="map-category-filters" aria-label="지도 스팟 범주">
                {CATEGORY_FILTERS.map((category) => (
                  <button
                    key={category.id}
                    type="button"
                    className={`filter-pill ${activeCategory === category.id ? 'active' : ''}`}
                    onClick={() => setActiveCategory(category.id)}
                  >
                    {category.label}
                  </button>
                ))}
              </div>
            )}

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
            ref={kakaoMapRef}
            userLocation={spotDiscovery.position}
            markers={mapMarkers}
            polylineCoordinates={isTimelineMode ? polylineCoords : []}
            onMarkerClick={handleMapMarkerClick}
          />

          {/* ── 지도 영역 내부 중앙 모달창 ── */}
          {activeSpot && (
            <SpotBottomSheet
              spot={activeSpot}
              onClose={() => {
                spotSelectionRequestRef.current += 1;
                setActiveSpot(null);
              }}
              onAddToCourse={!isCourseMode ? handleAddToCustomCourse : undefined}
            />
          )}
        </div>
      </div>

      <SpotVisitCandidatePanel
        open={showVisitCandidates}
        onClose={() => setShowVisitCandidates(false)}
      />

      {/* ── 오른쪽: 코스 타임라인 OR 스팟 목록 안내 ── */}
      <div
        ref={sheetRef}
        className={`timeline-container ${isSheetCollapsed ? 'collapsed' : ''}`}
        style={{ '--sheet-y': `${sheetDisplayY}px` }}
      >
        <div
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
            }
            return <div className="bottom-sheet-pill" />;
          })()}
        </div>

        <div className="timeline-content-scroll">
          {isTimelineMode ? (
            <>
            <div className="timeline-header-row">
              <div className="timeline-header-title">
                <h2>{isCourseMode ? (selectedCourse?.type === 'saved' ? '내 코스' : '코스 일정') : '내 코스'}</h2>
                {!isCourseMode && customCourse.length > 0 && (
                  <button
                    className={`edit-course-btn ${isEditMode ? 'active' : ''}`}
                    onClick={() => setIsEditMode(!isEditMode)}
                  >
                    <Edit2 size={13} />
                    편집
                  </button>
                )}
              </div>
              <button
                className="exit-course-btn"
                onClick={() => {
                  handleCourseSelect(null);
                  clearDraft();
                }}
              >
                <X size={14} />
                {isCourseMode ? '코스 해제' : '초기화'}
              </button>
              {selectedCourse?.type === 'saved' && (
                <button className="delete-saved-course-btn" onClick={handleDeleteSelectedSavedCourse}>
                  <Trash2 size={14} />
                  코스 삭제
                </button>
              )}
            </div>
            
            {isEditMode && (
              <div className="mock-warning-banner">
                <AlertTriangle size={16} />
                <span>⚠️ 코스가 길어지면 당일 여행이 힘들 수 있어요.</span>
              </div>
            )}

            <div className="timeline">
              {courseSteps.map((stepInfo, stepIndex) => (
                <div key={stepInfo.spot.id}>
                  {/* 스팟 아이템 */}
                  <div
                    className={`timeline-item ${activeSpot?.id === stepInfo.spot.id ? 'active' : ''} ${isEditMode ? 'edit-mode' : ''}`}
                    onClick={() => !isEditMode && handleTimelineClick(stepInfo)}
                  >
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
                          <div className="poi-access-rating" title={spotAccessibility.get(stepInfo.spot.id)?.label ?? '접근성 계산 중'}>
                            {[...Array(3)].map((_, i) => (
                              <Footprints
                                key={i}
                                size={12}
                                className={i < (spotAccessibility.get(stepInfo.spot.id)?.rating ?? -1) ? 'active' : 'inactive'}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                      
                      {isEditMode && !isCourseMode && (
                        <div className="edit-step-actions">
                          <button
                            type="button"
                            className="move-spot-btn"
                            aria-label={`${stepInfo.spot.name} 순서를 앞으로 이동`}
                            disabled={stepIndex === 0}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleMoveCustomCourseSpot(stepIndex, stepIndex - 1);
                            }}
                          >
                            <ArrowUp size={15} />
                          </button>
                          <button
                            type="button"
                            className="move-spot-btn"
                            aria-label={`${stepInfo.spot.name} 순서를 뒤로 이동`}
                            disabled={stepIndex === courseSteps.length - 1}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleMoveCustomCourseSpot(stepIndex, stepIndex + 1);
                            }}
                          >
                            <ArrowDown size={15} />
                          </button>
                          <button
                            type="button"
                            className="delete-spot-btn"
                            aria-label={`${stepInfo.spot.name} 코스에서 제거`}
                            onClick={(event) => {
                              event.stopPropagation();
                              handleRemoveFromCustomCourse(stepInfo.spot.id);
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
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
                        
                        {/* src/lib/routing 실제 계산 결과. 그래프가 아직 없거나(데모 그래프로 대체됨)
                            해당 구간에 택시·대중교통 후보가 둘 다 안 나오면 비교 자체를 보여주지 않는다 —
                            가짜 숫자를 채우느니 안 보여주는 편이 낫다. */}
                        {stepInfo.transit.type === 'bus' && legComparisons.has(stepInfo.spot.id) && (() => {
                          const { taxiPlan, transitPlan } = legComparisons.get(stepInfo.spot.id);
                          const maxSeconds = Math.max(taxiPlan.totalSeconds, transitPlan.totalSeconds, 1);
                          const taxiPct = Math.max(10, Math.round((taxiPlan.totalSeconds / maxSeconds) * 100));
                          const transitPct = Math.max(10, Math.round((transitPlan.totalSeconds / maxSeconds) * 100));
                          const savedMinutes = Math.round((transitPlan.totalSeconds - taxiPlan.totalSeconds) / 60);
                          const extraKrw = taxiPlan.fareKrw - transitPlan.fareKrw;
                          return (
                            <div className="transit-comparison">
                              <div className="comparison-row">
                                <span className="comp-label taxi">택시</span>
                                <div className="comp-bar-container">
                                  <div className="comp-bar taxi" style={{ width: `${taxiPct}%` }}>{formatDuration(taxiPlan.totalSeconds)}</div>
                                </div>
                                <span className="comp-cost">{formatKrw(taxiPlan.fareKrw)}</span>
                              </div>
                              <div className="comparison-row">
                                <span className="comp-label bus">버스</span>
                                <div className="comp-bar-container">
                                  <div className="comp-bar bus" style={{ width: `${transitPct}%` }}>{formatDuration(transitPlan.totalSeconds)}</div>
                                </div>
                                <span className="comp-cost save">{formatKrw(transitPlan.fareKrw)}</span>
                              </div>
                              {savedMinutes > 0 && extraKrw > 0 && (
                                <div className="comparison-result">
                                  🎉 {savedMinutes}분 더 걷고 <strong>{extraKrw.toLocaleString('ko-KR')}원 절약!</strong>
                                </div>
                              )}
                              {savedMinutes < 0 && (
                                <div className="comparison-result">
                                  💡 택시가 {Math.abs(savedMinutes)}분 더 빨라요 (+{extraKrw < 0 ? Math.abs(extraKrw).toLocaleString('ko-KR') : 0}원)
                                </div>
                              )}
                            </div>
                          );
                        })()}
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

              {customCourseShortcuts.length > 0 && (
                <section className="personal-course-shortcuts" aria-label="내가 만든 코스">
                  <div className="personal-course-heading">
                    <h3>내가 만든 코스</h3>
                    {customCourseShortcuts.length > 3 && (
                      <button type="button" className="personal-course-expand" onClick={() => setShowAllCustomCourses((open) => !open)} aria-expanded={showAllCustomCourses}>
                        {showAllCustomCourses ? '접기' : '전체 보기'}
                      </button>
                    )}
                  </div>
                  <div className="course-shortcut-list personal-course-list">
                    {(showAllCustomCourses ? customCourseShortcuts : customCourseShortcuts.slice(0, 3)).map(({ saved, course, type }) => (
                      <button
                        key={saved.id}
                        className="course-shortcut-card personal-course-card"
                        onClick={() => handleSavedCourseSelect(saved)}
                      >
                        <div
                          className="shortcut-img"
                          style={{
                            background: type === 'saved'
                              ? savedCourseCover(saved)
                              : `linear-gradient(to right, rgba(15,23,42,0.4), rgba(15,23,42,0.1)), url('${getEditorialCover(course, tourSpots)}') center/cover`,
                          }}
                        />
                        <div className="shortcut-info">
                          <small>{type === 'saved' ? '직접 만든 코스' : '저장한 추천 코스'}</small>
                          <strong>{course.title}</strong>
                          <span>{course.steps?.length ?? saved.spots ?? 0}개 스팟</span>
                        </div>
                        <ChevronDown
                          size={16}
                          style={{ transform: 'rotate(-90deg)', color: 'var(--text-light)', flexShrink: 0 }}
                        />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {bookmarkedCourseShortcuts.length > 0 && (
                <section className="personal-course-shortcuts" aria-label="저장한 코스">
                  <div className="personal-course-heading">
                    <h3>저장한 코스</h3>
                    {bookmarkedCourseShortcuts.length > 3 && (
                      <button type="button" className="personal-course-expand" onClick={() => setShowAllBookmarkedCourses((open) => !open)} aria-expanded={showAllBookmarkedCourses}>
                        {showAllBookmarkedCourses ? '접기' : '전체 보기'}
                      </button>
                    )}
                  </div>
                  <div className="course-shortcut-list personal-course-list">
                    {(showAllBookmarkedCourses ? bookmarkedCourseShortcuts : bookmarkedCourseShortcuts.slice(0, 3)).map(({ saved, course, type }) => (
                      <button key={saved.id} className="course-shortcut-card personal-course-card" onClick={() => handleSavedCourseSelect(saved)}>
                        <div className="shortcut-img" style={{ background: `linear-gradient(to right, rgba(15,23,42,0.4), rgba(15,23,42,0.1)), url('${getEditorialCover(course, tourSpots)}') center/cover` }} />
                        <div className="shortcut-info">
                          <small>{type === 'saved' ? '직접 만든 코스' : '저장한 추천 코스'}</small>
                          <strong>{course.title}</strong>
                          <span>{course.steps?.length ?? saved.spots ?? 0}개 스팟</span>
                        </div>
                        <ChevronDown size={16} style={{ transform: 'rotate(-90deg)', color: 'var(--text-light)', flexShrink: 0 }} />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {customCourseShortcuts.length === 0 && bookmarkedCourseShortcuts.length === 0 && (
                <p className="empty-personal-courses">아직 만든 코스나 저장한 코스가 없어요.<br />지도에서 코스를 만들거나, 추천 코스에서 저장해 보세요.</p>
              )}
            </div>
          )}
        </div>
      </div>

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
