import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpDown, ChevronDown, Clock, Info, Map as MapIcon, X } from 'lucide-react';

import KakaoMap from '../components/KakaoMap';
import RouteOptionCard from '../components/route/RouteOptionCard';
import PlaceSearchField from '../components/route/PlaceSearchField';
import WalkSpeedSetting from '../components/route/WalkSpeedSetting';
import { usePreferences, PREFERENCE_OPTIONS } from '../state/PreferencesProvider';
import { useGeolocation } from '../hooks/useGeolocation';
import { loadTransitGraph } from '../services/transitGraph';
import { loadTourSpots } from '../services/tourSpots';
import {
  WALK_PROFILES,
  buildWeights,
  dedupePlans,
  paretoFront,
  planCandidates,
  planSignature,
  rankAndLabel,
  refineWithRealtime,
  selectNearbyTransitAlternatives,
  createCombinedScenicScoreResolver,
  createScenicScoreResolver,
  walkingGeometryKey,
} from '../lib/routing/index.js';
import { currentTimeString, resolveDepartureTime, timeStringToSeconds } from '../lib/routeFormat';
import { loadRealtimeArrivalsForPlans, shouldUseRealtime } from '../services/transitRealtime';
import { createPedestrianLookup } from '../services/pedestrianLookup';
import { goBackOr } from '../lib/navigation';
import { loadHaeparangOverlapScores, loadKakaoWalkingRoute } from '../services/supplementaryApis';
import './RoutePlanner.css';

const WALKING_LABEL = { high: '많이 걷기', moderate: '적당히 걷기', low: '최소 걷기' };
const BUDGET_LABEL = { free: '최대한 절약', low: '합리적으로', any: '시간이 더 중요' };
const TAXI_LABEL = { blocked: '비허용', discouraged: '억제', allowed: '허용' };
const MAX_KAKAO_WALK_REQUESTS = 6;

function encodePlace(place) {
  if (!place) return '';
  return place.spotId ? String(place.spotId) : `${place.lat},${place.lng}`;
}

function decodePlace(raw, nameRaw, tourSpots) {
  if (!raw) return null;
  if (raw.includes(',')) {
    const [lat, lng] = raw.split(',').map(Number);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return { lat, lng, name: nameRaw || '선택한 위치' };
  }
  const spot = tourSpots.find((entry) => String(entry.id) === raw || String(entry.contentId) === raw);
  return spot ? { lat: spot.lat, lng: spot.lng, name: spot.name, spotId: spot.id } : null;
}

function keepVisibleCardOrder(previousCards, nextCards) {
  if (!Array.isArray(previousCards) || previousCards.length === 0) return nextCards;
  const order = new Map(previousCards.map((card, index) => [planSignature(card), index]));
  const stable = [...nextCards].sort((a, b) => {
    const aOrder = order.get(planSignature(a));
    const bOrder = order.get(planSignature(b));
    if (aOrder === undefined && bOrder === undefined) return 0;
    if (aOrder === undefined) return 1;
    if (bOrder === undefined) return -1;
    return aOrder - bOrder;
  });
  const recommendedIndex = stable.findIndex((card) => card.labels?.includes('추천'));
  if (recommendedIndex <= 0) return stable;
  return [stable[recommendedIndex], ...stable.filter((_, index) => index !== recommendedIndex)];
}

function RoutePlanner() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { preferences, updatePreferences, status: preferencesStatus, storage: preferencesStorage, error: preferencesError, retry: retryPreferences } = usePreferences();
  const geolocation = useGeolocation();

  const [initialDeparture] = useState(() => resolveDepartureTime(searchParams.get('at')));
  const [tourSpots, setTourSpots] = useState([]);
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [departureMode, setDepartureMode] = useState(initialDeparture.mode);
  const [departTime, setDepartTime] = useState(initialDeparture.value);
  const [graphState, setGraphState] = useState({ status: 'loading', graph: null, isDemo: false });
  const [graphAttempt, setGraphAttempt] = useState(0);
  const [planState, setPlanState] = useState({ status: 'idle', cards: [] });
  const [showPrefsPanel, setShowPrefsPanel] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [initializedFromUrl, setInitializedFromUrl] = useState(false);
  const [pedestrianReadyVersion, setPedestrianReadyVersion] = useState(0);
  const pedestrianLookup = useMemo(() => createPedestrianLookup(), []);
  const scenicScoreFor = useMemo(() => createScenicScoreResolver(tourSpots), [tourSpots]);
  const preloadedPedestrianRoute = useRef('');
  const haeparangCache = useRef({ searchKey: '', requests: new Map(), scores: {} });
  const [haeparangReadyVersion, setHaeparangReadyVersion] = useState(0);

  // ── 초기 로드: 관광지 목록(스팟ID 복원용) + 노선망 그래프 ──
  useEffect(() => {
    let cancelled = false;
    setGraphState({ status: 'loading', graph: null, isDemo: false });
    loadTourSpots().then((payload) => { if (!cancelled) setTourSpots(payload.spots ?? []); }).catch(() => {});
    loadTransitGraph()
      .then(({ graph, isDemo }) => { if (!cancelled) setGraphState({ status: 'ready', graph, isDemo }); })
      .catch(() => { if (!cancelled) setGraphState({ status: 'error', graph: null, isDemo: false }); });
    return () => { cancelled = true; };
  }, [graphAttempt]);

  // ── URL(from/to/at)에서 최초 1회 상태 복원 ──
  useEffect(() => {
    if (initializedFromUrl || tourSpots.length === 0) return;
    const fromParam = searchParams.get('from');
    const toParam = searchParams.get('to');
    if (fromParam) setOrigin(decodePlace(fromParam, searchParams.get('fromName'), tourSpots));
    if (toParam) setDestination(decodePlace(toParam, searchParams.get('toName'), tourSpots));
    setInitializedFromUrl(true);
  }, [initializedFromUrl, searchParams, tourSpots]);

  // ── 상태가 바뀌면 URL도 갱신한다 (새로고침·공유 가능하게) ──
  const syncUrl = useCallback((nextOrigin, nextDestination, nextDepartTime) => {
    const next = new URLSearchParams();
    if (nextOrigin) {
      next.set('from', encodePlace(nextOrigin));
      if (!nextOrigin.spotId) next.set('fromName', nextOrigin.name ?? '');
    }
    if (nextDestination) {
      next.set('to', encodePlace(nextDestination));
      if (!nextDestination.spotId) next.set('toName', nextDestination.name ?? '');
    }
    if (nextDepartTime) next.set('at', nextDepartTime);
    const returnTo = searchParams.get('returnTo');
    if (returnTo) next.set('returnTo', returnTo);
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const departureUrlValue = departureMode === 'now' ? 'now' : departTime;
  const handleOriginSelect = (place) => {
    setOrigin(place);
    if (!place) setShowMap(false);
    syncUrl(place, destination, departureUrlValue);
  };
  const handleDestinationSelect = (place) => {
    setDestination(place);
    if (!place) setShowMap(false);
    syncUrl(origin, place, departureUrlValue);
  };
  const handleDepartTimeChange = (value) => {
    setDepartureMode('scheduled');
    setDepartTime(value);
    syncUrl(origin, destination, value);
  };
  const handleDepartureModeChange = (mode) => {
    if (mode === 'now') {
      const current = currentTimeString();
      setDepartureMode('now');
      setDepartTime(current);
      syncUrl(origin, destination, 'now');
      return;
    }
    setDepartureMode('scheduled');
    syncUrl(origin, destination, departTime);
  };
  const handleSwap = () => {
    setOrigin(destination);
    setDestination(origin);
    syncUrl(destination, origin, departureUrlValue);
  };
  const handleUseCurrentLocation = () => {
    geolocation.request();
  };

  useEffect(() => {
    if (geolocation.status === 'ready' && geolocation.position) {
      handleOriginSelect(geolocation.position);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geolocation.status]);

  // 과거 버전 URL의 오래된 고정 시각은 from/to 복원이 끝난 뒤 `at=now`로 정리한다.
  useEffect(() => {
    if (!initializedFromUrl || departureMode !== 'now' || searchParams.get('at') === 'now') return;
    syncUrl(origin, destination, 'now');
  }, [initializedFromUrl, departureMode, searchParams, origin, destination, syncUrl]);

  useEffect(() => {
    const searchKey = origin && destination
      ? `${Number(origin.lat).toFixed(6)}:${Number(origin.lng).toFixed(6)}>${Number(destination.lat).toFixed(6)}:${Number(destination.lng).toFixed(6)}`
      : '';
    if (haeparangCache.current.searchKey !== searchKey) {
      haeparangCache.current = { searchKey, requests: new Map(), scores: {} };
    }
  }, [origin, destination]);

  // ── 경로 계산 ──
  useEffect(() => {
    if (!origin || !destination || graphState.status !== 'ready') {
      setPlanState({ status: 'idle', cards: [] });
      return undefined;
    }
    let cancelled = false;
    const weights = buildWeights(preferences);
    const walkSpeed = WALK_PROFILES[preferences.walkSpeed] ?? WALK_PROFILES.normal;
    const departAtSeconds = timeStringToSeconds(departTime);
    const searchKey = `${Number(origin.lat).toFixed(6)}:${Number(origin.lng).toFixed(6)}>${Number(destination.lat).toFixed(6)}:${Number(destination.lng).toFixed(6)}`;
    const activeScenicScoreFor = preferences.walkingPreference === 'high'
      && haeparangCache.current.searchKey === searchKey
      ? createCombinedScenicScoreResolver(scenicScoreFor, haeparangCache.current.scores)
      : scenicScoreFor;
    const pedestrianRouteKey = JSON.stringify({
      from: [origin.lat, origin.lng],
      to: [destination.lat, destination.lng],
      walkingPreference: preferences.walkingPreference,
      walkSpeed: preferences.walkSpeed,
    });
    const pedestrianReady = preloadedPedestrianRoute.current === pedestrianRouteKey;
    const routingContext = {
      graph: graphState.graph,
      departAtSeconds,
      weights,
      walkSpeed,
      scenicScoreFor: activeScenicScoreFor,
    };
    const { plans } = planCandidates({
      origin,
      destination,
      ...routingContext,
      pedestrianResolver: pedestrianReady ? pedestrianLookup.resolve : null,
    });

    if (!pedestrianReady) {
      preloadedPedestrianRoute.current = pedestrianRouteKey;
      pedestrianLookup.preloadPlans(plans).then(() => {
        if (!cancelled) setPedestrianReadyVersion((version) => version + 1);
      });
    }

    const makeCards = (candidatePlans) => {
      const deduped = dedupePlans(candidatePlans);
      const baseline = deduped.filter((plan) => plan.kind === 'walk' || plan.kind === 'taxi');
      const alternatives = selectNearbyTransitAlternatives(deduped, { weights });
      const front = paretoFront(deduped, { alwaysKeep: [...baseline, ...alternatives] });
      return rankAndLabel(front, weights);
    };

    const initial = makeCards(plans);
    const hasBusPlans = initial.all.some((plan) => (
      plan.legs.some((leg) => leg.mode === 'bus')
    ));
    const realtimeEligible = hasBusPlans && shouldUseRealtime(departAtSeconds);
    setPlanState({
      status: initial.cards.length > 0 ? 'ready' : 'empty',
      cards: initial.cards,
      realtime: realtimeEligible ? 'loading' : 'hidden',
      refining: true,
      observedAtMs: null,
    });

    // 후보 전체를 무제한 호출하지 않고, 중복을 제거한 보행 구간만 제한적으로
    // 카카오에서 받아 같은 비용 함수로 한 번 재계산한다. 실패한 구간은 OSM
    // resolver 또는 기존 직선 추정으로 자동 fallback한다.
    let latestPlans = plans;
    let walkingResolver = pedestrianReady ? pedestrianLookup.resolve : null;
    const coordinateKey = (point) => `${Number(point?.lat).toFixed(6)}:${Number(point?.lng).toFixed(6)}`;
    const walkingEndpoints = [];
    const walkingKeys = new Set();
    // 최종 표시 후보만 실제 보행 거리로 보정한다. 전체 내부 후보를 호출하면
    // 카카오 도보 API의 일일 쿼터를 빠르게 소모한다.
    for (const plan of initial.cards) {
      for (const leg of plan.legs ?? []) {
        if (leg.mode !== 'walk' || !leg.from || !leg.to) continue;
        const key = `${coordinateKey(leg.from)}>${coordinateKey(leg.to)}`;
        if (walkingKeys.has(key)) continue;
        walkingKeys.add(key);
        walkingEndpoints.push({ key, from: leg.from, to: leg.to });
        if (walkingEndpoints.length >= MAX_KAKAO_WALK_REQUESTS) break;
      }
      if (walkingEndpoints.length >= MAX_KAKAO_WALK_REQUESTS) break;
    }
    const kakaoRequest = walkingEndpoints.length > 0
      ? Promise.all(walkingEndpoints.map(async (endpoint) => {
        try {
          return [endpoint.key, await loadKakaoWalkingRoute(endpoint.from, endpoint.to)];
        } catch {
          return [endpoint.key, null];
        }
      }))
      : Promise.resolve([]);

    const requestHaeparangScores = (candidatePlans) => {
      if (preferences.walkingPreference !== 'high') return;
      const cache = haeparangCache.current;
      if (cache.searchKey !== searchKey) return;
      const segments = [];
      const seen = new Set();
      for (const candidate of candidatePlans) {
        for (const leg of candidate.legs ?? []) {
          if (leg.mode !== 'walk' || !Array.isArray(leg.coordinates) || leg.coordinates.length < 2) continue;
          const key = walkingGeometryKey(leg.from, leg.to, leg.coordinates);
          if (seen.has(key)) continue;
          seen.add(key);
          segments.push({ key, coordinates: leg.coordinates });
          if (segments.length >= 12) break;
        }
        if (segments.length >= 12) break;
      }
      if (segments.length === 0) return;

      const requestKey = segments.map((segment) => segment.key).sort().join('|');
      let entry = cache.requests.get(requestKey);
      if (!entry) {
        entry = { applied: false, promise: loadHaeparangOverlapScores(segments) };
        cache.requests.set(requestKey, entry);
      }
      entry.promise
        .then((payload) => {
          if (cancelled || entry.applied || haeparangCache.current !== cache) return;
          entry.applied = true;
          Object.assign(cache.scores, payload?.scores ?? {});
          setHaeparangReadyVersion((version) => version + 1);
        })
        .catch(() => {
          entry.applied = true;
        });
    };

    kakaoRequest.then((entries) => {
      if (cancelled) return;
      const routes = new Map(entries.filter(([, route]) => route));
      if (routes.size > 0) {
        const remoteResolver = (from, to) => {
          const route = routes.get(`${coordinateKey(from)}>${coordinateKey(to)}`);
          if (route) {
            return {
              status: 'allowed',
              meters: route.distanceMeters,
              seconds: route.durationSeconds,
              coordinates: route.coordinates,
              reason: 'kakao-walking-route',
            };
          }
          return pedestrianReady ? pedestrianLookup.resolve(from, to) : { status: 'unknown' };
        };
        walkingResolver = remoteResolver;
        const reranked = planCandidates({
          origin,
          destination,
          ...routingContext,
          pedestrianResolver: walkingResolver,
        }).plans;
        latestPlans = reranked;
        const next = makeCards(reranked);
        setPlanState((current) => ({
          ...current,
          status: next.cards.length > 0 ? 'ready' : 'empty',
          cards: keepVisibleCardOrder(current.cards, next.cards),
          refining: false,
        }));
      } else {
        setPlanState((current) => ({ ...current, refining: false }));
      }
      requestHaeparangScores(latestPlans);
    });

    if (!realtimeEligible || initial.cards.length === 0) return () => { cancelled = true; };

    loadRealtimeArrivalsForPlans(initial.all)
      .then(({ arrivalsByStopId, arrivalCount, observedAtMs, realtimeBaseSeconds }) => {
        if (cancelled) return;
        if (arrivalCount === 0) {
          setPlanState((current) => ({ ...current, realtime: 'unavailable' }));
          return;
        }
        const refined = refineWithRealtime(latestPlans, arrivalsByStopId, {
          ...routingContext,
          pedestrianResolver: walkingResolver,
          realtimeBaseSeconds,
        });
        const next = makeCards(refined);
        setPlanState((current) => ({
          ...current,
          status: next.cards.length > 0 ? 'ready' : 'empty',
          cards: keepVisibleCardOrder(current.cards, next.cards),
          realtime: 'live',
          observedAtMs,
        }));
      })
      .catch(() => {
        if (!cancelled) setPlanState((current) => ({ ...current, realtime: 'unavailable' }));
      });

    return () => { cancelled = true; };
  }, [origin, destination, departureMode, departTime, preferences, graphState, pedestrianReadyVersion, pedestrianLookup, scenicScoreFor, haeparangReadyVersion]);

  const mapMarkers = useMemo(() => {
    const markers = [];
    if (origin) {
      markers.push({
        spot: { id: '__origin', lat: origin.lat, lng: origin.lng, name: origin.name, type: 'origin' },
        stepInfo: null, label: '출', variant: 'route-origin', active: false, dimmed: false, clusterable: false,
      });
    }
    if (destination) {
      markers.push({
        spot: { id: '__destination', lat: destination.lat, lng: destination.lng, name: destination.name, type: 'destination' },
        stepInfo: null, label: '도', variant: 'route-destination', active: false, dimmed: false, clusterable: false,
      });
    }
    return markers;
  }, [origin, destination]);

  const fitBounds = useMemo(() => {
    if (!origin || !destination) return null;
    return [[origin.lat, origin.lng], [destination.lat, destination.lng]];
  }, [origin, destination]);

  const handleBack = () => {
    const returnTo = searchParams.get('returnTo');
    if (returnTo?.startsWith('/') && !returnTo.startsWith('//')) {
      navigate(returnTo, { replace: true });
    } else {
      goBackOr(navigate, '/map');
    }
  };

  const openRouteCard = (card, index) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('plan', planSignature(card));
    navigate(`/route/plan/${index}?${nextParams.toString()}`, {
      state: {
        routeSnapshot: {
          card,
          realtime: planState.realtime,
          observedAtMs: planState.observedAtMs,
        },
      },
    });
  };

  return (
    <div className="route-planner-page">
      <header className="route-planner-header">
        <button type="button" className="route-back-btn" onClick={handleBack} aria-label="뒤로 가기">
          <ArrowLeft size={20} />
        </button>
        <h1>길찾기</h1>
      </header>

      <div className="route-planner-form">
        <div className="route-planner-fields">
          <PlaceSearchField
            label="출발"
            placeholder="출발지를 검색하세요"
            value={origin?.name ?? ''}
            onSelect={handleOriginSelect}
            allowCurrentLocation
            currentLocationStatus={geolocation.status}
            onRequestCurrentLocation={handleUseCurrentLocation}
          />
          <button type="button" className="route-swap-btn" onClick={handleSwap} aria-label="출발지·도착지 바꾸기">
            <ArrowUpDown size={16} />
          </button>
          <PlaceSearchField
            label="도착"
            placeholder="도착지를 검색하세요"
            value={destination?.name ?? ''}
            onSelect={handleDestinationSelect}
          />
        </div>

        {geolocation.errorMessage && (
          <p className="route-geo-notice"><Info size={13} /> {geolocation.errorMessage}</p>
        )}

        <div className="route-planner-controls">
          <div className="route-departure-control">
            <span className="route-control-label"><Clock size={14} aria-hidden="true" /> 출발</span>
            <div className="route-departure-modes" aria-label="출발 시각 방식">
              <button
                type="button"
                className={`route-departure-mode ${departureMode === 'now' ? 'active' : ''}`}
                onClick={() => handleDepartureModeChange('now')}
                aria-pressed={departureMode === 'now'}
              >
                지금 출발
              </button>
              <button
                type="button"
                className={`route-departure-mode ${departureMode === 'scheduled' ? 'active' : ''}`}
                onClick={() => handleDepartureModeChange('scheduled')}
                aria-pressed={departureMode === 'scheduled'}
              >
                시간 지정
              </button>
            </div>
            {departureMode === 'scheduled' && (
              <label className="route-time-field">
                <span className="sr-only">출발 시각</span>
                <input
                  type="time"
                  value={departTime}
                  onChange={(event) => handleDepartTimeChange(event.target.value)}
                />
              </label>
            )}
          </div>

          <button
            type="button"
            className="route-prefs-toggle"
            onClick={() => setShowPrefsPanel((value) => !value)}
          >
            {WALKING_LABEL[preferences.walkingPreference]} · {BUDGET_LABEL[preferences.budget]} ·
            {' '}택시 {TAXI_LABEL[preferences.taxiMode] ?? '억제'}
            <ChevronDown size={14} className={showPrefsPanel ? 'rotated' : ''} />
          </button>
        </div>

        {showPrefsPanel && (
          <fieldset className="route-prefs-panel" disabled={preferencesStatus === 'loading'} style={{ margin: 0, minWidth: 0, border: 0 }}>
            {preferencesStatus === 'loading' && <p role="status">계정의 여행 스타일을 불러오는 중이에요…</p>}
            {preferencesError && <p role="alert">{preferencesError} <button type="button" onClick={retryPreferences}>다시 시도</button></p>}
            {preferencesStorage === 'account' && <p>여기서 바꾼 조건은 이번 이용에 적용됩니다. 기본 설정은 여행 스타일에서 저장해 주세요.</p>}
            <div className="route-prefs-row">
              <span className="route-prefs-row-label">걷기 선호</span>
              <div className="route-prefs-chip-group">
                {PREFERENCE_OPTIONS.WALKING_PREFERENCES.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`route-prefs-chip ${preferences.walkingPreference === key ? 'active' : ''}`}
                    onClick={() => updatePreferences({ walkingPreference: key })}
                  >
                    {WALKING_LABEL[key]}
                  </button>
                ))}
              </div>
            </div>
            <div className="route-prefs-row">
              <span className="route-prefs-row-label">예산</span>
              <div className="route-prefs-chip-group">
                {PREFERENCE_OPTIONS.BUDGETS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`route-prefs-chip ${preferences.budget === key ? 'active' : ''}`}
                    onClick={() => updatePreferences({ budget: key })}
                  >
                    {BUDGET_LABEL[key]}
                  </button>
                ))}
              </div>
            </div>
            <div className="route-prefs-row">
              <span className="route-prefs-row-label">택시</span>
              <div className="route-prefs-chip-group">
                {PREFERENCE_OPTIONS.TAXI_MODES.map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`route-prefs-chip ${preferences.taxiMode === key ? 'active' : ''}`}
                    onClick={() => updatePreferences({ taxiMode: key })}
                  >
                    {TAXI_LABEL[key]}
                  </button>
                ))}
              </div>
            </div>
            <div className="route-prefs-row">
              <span className="route-prefs-row-label">걸음 속도</span>
              <WalkSpeedSetting
                value={preferences.walkSpeed}
                onChange={(walkSpeed) => updatePreferences({ walkSpeed })}
              />
            </div>
          </fieldset>
        )}
      </div>

      <div className="route-planner-content">
        <section className="route-planner-results" aria-labelledby="route-results-title">
          <h2 id="route-results-title" className={origin && destination ? 'route-planner-results-title' : 'sr-only'}>
            {origin && destination ? '추천 경로' : '길찾기 결과'}
          </h2>
        {graphState.status === 'error' ? (
          <div className="route-planner-empty" role="alert">
            <p>길찾기 데이터를 불러오지 못했습니다. 연결 상태를 확인해 주세요.</p>
            <button type="button" className="btn btn-outline" onClick={() => setGraphAttempt((value) => value + 1)}>다시 시도</button>
          </div>
        ) : graphState.status === 'loading' ? (
          <p className="route-planner-empty" role="status">길찾기 데이터를 불러오는 중이에요…</p>
        ) : !origin || !destination ? (
          <p className="route-planner-empty">출발지와 도착지를 입력하면 경로를 찾아드려요.</p>
        ) : planState.status === 'empty' ? (
          <p className="route-planner-empty">이 조건으로는 경로를 찾지 못했어요. 걷기 선호나 택시 허용을 바꿔보세요.</p>
        ) : (
          <>
            {(planState.refining || planState.realtime === 'loading') && (
              <p className="route-realtime-status" role="status" aria-live="polite">
                경로와 실시간 정보를 정밀하게 확인 중…
              </p>
            )}
            {!planState.refining && planState.realtime === 'live' && (
              <p className="route-realtime-status is-live" role="status">● 실시간 버스 도착정보 반영</p>
            )}
            {!planState.refining && planState.realtime === 'unavailable' && (
              <p className="route-realtime-status" role="status">실시간 정보가 없어 배차 기준으로 안내합니다.</p>
            )}
            {planState.cards[0] && (
              <RouteOptionCard
                key={planSignature(planState.cards[0])}
                card={planState.cards[0]}
                onClick={() => openRouteCard(planState.cards[0], 0)}
              />
            )}
            <button
              type="button"
              className="route-map-toggle"
              onClick={() => setShowMap((value) => !value)}
              aria-expanded={showMap}
              aria-controls="route-map-panel"
            >
              <MapIcon size={17} aria-hidden="true" />
              {showMap ? '지도 접기' : '지도에서 보기'}
            </button>
          </>
        )}
        </section>

        {origin && destination && (
          <section id="route-map-panel" className={`route-planner-map-panel ${showMap ? 'is-open' : ''}`} aria-labelledby="route-map-title">
            <div className="route-planner-map-heading">
              <h2 id="route-map-title" className="route-planner-map-title">출발지와 도착지</h2>
              <button type="button" className="route-map-close" onClick={() => setShowMap(false)} aria-label="지도 접기">
                <X size={18} />
              </button>
            </div>
            <div className="route-planner-map">
              <KakaoMap markers={mapMarkers} fitBounds={fitBounds} ariaLabel={`${origin.name}에서 ${destination.name}까지의 길찾기 지도`} />
            </div>
          </section>
        )}

        {planState.status === 'ready' && planState.cards.length > 1 && (
          <section className="route-planner-alternatives" aria-labelledby="route-alternatives-title">
            <h2 id="route-alternatives-title" className="route-planner-results-title">다른 경로</h2>
            {planState.cards.slice(1).map((card, offset) => (
              <RouteOptionCard
                key={planSignature(card)}
                card={card}
                onClick={() => openRouteCard(card, offset + 1)}
              />
            ))}
          </section>
        )}
      </div>
    </div>
  );
}

export default RoutePlanner;
