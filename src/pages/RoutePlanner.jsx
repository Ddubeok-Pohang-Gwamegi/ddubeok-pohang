import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpDown, ChevronDown, Clock, Info } from 'lucide-react';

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
  createScenicScoreResolver,
} from '../lib/routing/index.js';
import { timeStringToSeconds } from '../lib/routeFormat';
import { loadRealtimeArrivalsForPlans, shouldUseRealtime } from '../services/transitRealtime';
import { createPedestrianLookup } from '../services/pedestrianLookup';
import { loadKakaoWalkingRoute } from '../services/supplementaryApis';
import './RoutePlanner.css';

const WALKING_LABEL = { high: '많이 걷기', moderate: '적당히 걷기', low: '최소 걷기' };
const BUDGET_LABEL = { free: '최대한 절약', low: '합리적으로', any: '시간이 더 중요' };
const TAXI_LABEL = { blocked: '비허용', discouraged: '억제', allowed: '허용' };

function nowAsHHMM() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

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

function RoutePlanner() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { preferences, updatePreferences } = usePreferences();
  const geolocation = useGeolocation();

  const [tourSpots, setTourSpots] = useState([]);
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [departTime, setDepartTime] = useState(() => searchParams.get('at') || nowAsHHMM());
  const [graphState, setGraphState] = useState({ status: 'loading', graph: null, isDemo: false });
  const [planState, setPlanState] = useState({ status: 'idle', cards: [] });
  const [showPrefsPanel, setShowPrefsPanel] = useState(false);
  const [initializedFromUrl, setInitializedFromUrl] = useState(false);
  const [pedestrianReadyVersion, setPedestrianReadyVersion] = useState(0);
  const pedestrianLookup = useMemo(() => createPedestrianLookup(), []);
  const scenicScoreFor = useMemo(() => createScenicScoreResolver(tourSpots), [tourSpots]);
  const preloadedPedestrianRoute = useRef('');

  // ── 초기 로드: 관광지 목록(스팟ID 복원용) + 노선망 그래프 ──
  useEffect(() => {
    let cancelled = false;
    loadTourSpots().then((payload) => { if (!cancelled) setTourSpots(payload.spots ?? []); }).catch(() => {});
    loadTransitGraph()
      .then(({ graph, isDemo }) => { if (!cancelled) setGraphState({ status: 'ready', graph, isDemo }); })
      .catch(() => { if (!cancelled) setGraphState({ status: 'error', graph: null, isDemo: false }); });
    return () => { cancelled = true; };
  }, []);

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
    setSearchParams(next, { replace: true });
  }, [setSearchParams]);

  const handleOriginSelect = (place) => { setOrigin(place); syncUrl(place, destination, departTime); };
  const handleDestinationSelect = (place) => { setDestination(place); syncUrl(origin, place, departTime); };
  const handleDepartTimeChange = (value) => { setDepartTime(value); syncUrl(origin, destination, value); };
  const handleSwap = () => {
    setOrigin(destination);
    setDestination(origin);
    syncUrl(destination, origin, departTime);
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
      scenicScoreFor,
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
    for (const plan of initial.all) {
      for (const leg of plan.legs ?? []) {
        if (leg.mode !== 'walk' || !leg.from || !leg.to) continue;
        const key = `${coordinateKey(leg.from)}>${coordinateKey(leg.to)}`;
        if (walkingKeys.has(key)) continue;
        walkingKeys.add(key);
        walkingEndpoints.push({ key, from: leg.from, to: leg.to });
        if (walkingEndpoints.length >= 12) break;
      }
      if (walkingEndpoints.length >= 12) break;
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
    kakaoRequest.then((entries) => {
      if (cancelled) return;
      const routes = new Map(entries.filter(([, route]) => route));
      if (routes.size === 0) return;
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
        cards: next.cards,
      }));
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
        setPlanState({
          status: next.cards.length > 0 ? 'ready' : 'empty',
          cards: next.cards,
          realtime: 'live',
          observedAtMs,
        });
      })
      .catch(() => {
        if (!cancelled) setPlanState((current) => ({ ...current, realtime: 'unavailable' }));
      });

    return () => { cancelled = true; };
  }, [origin, destination, departTime, preferences, graphState, pedestrianReadyVersion, pedestrianLookup, scenicScoreFor]);

  const mapMarkers = useMemo(() => {
    const markers = [];
    if (origin) {
      markers.push({
        spot: { id: '__origin', lat: origin.lat, lng: origin.lng, name: origin.name, type: 'origin' },
        stepInfo: null, label: '출', variant: 'route-origin', active: true, dimmed: false,
      });
    }
    if (destination) {
      markers.push({
        spot: { id: '__destination', lat: destination.lat, lng: destination.lng, name: destination.name, type: 'destination' },
        stepInfo: null, label: '도', variant: 'route-destination', active: true, dimmed: false,
      });
    }
    return markers;
  }, [origin, destination]);

  const fitBounds = useMemo(() => {
    if (!origin || !destination) return null;
    return [[origin.lat, origin.lng], [destination.lat, destination.lng]];
  }, [origin, destination]);

  return (
    <div className="route-planner-page">
      <header className="route-planner-header">
        <button type="button" className="route-back-btn" onClick={() => navigate('/map')} aria-label="지도로 돌아가기">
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
          <label className="route-time-field">
            <Clock size={15} />
            <input
              type="time"
              value={departTime}
              onChange={(event) => handleDepartTimeChange(event.target.value)}
            />
          </label>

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
          <div className="route-prefs-panel">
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
          </div>
        )}
      </div>

      {origin && destination && (
        <div className="route-planner-map">
          <KakaoMap markers={mapMarkers} fitBounds={fitBounds} />
        </div>
      )}

      <div className="route-planner-results">
        {graphState.isDemo && origin && destination && (
          <p className="route-demo-banner">
            ⚠️ 실제 노선망이 아직 없어 데모 노선망으로 안내하고 있어요 (노선망 크롤링 대기 중).
          </p>
        )}

        {!origin || !destination ? (
          <p className="route-planner-empty">출발지와 도착지를 입력하면 경로를 찾아드려요.</p>
        ) : planState.status === 'empty' ? (
          <p className="route-planner-empty">이 조건으로는 경로를 찾지 못했어요. 걷기 선호나 택시 허용을 바꿔보세요.</p>
        ) : (
          <>
            {planState.realtime === 'loading' && (
              <p className="route-realtime-status">실시간 버스 도착정보 반영 중…</p>
            )}
            {planState.realtime === 'live' && (
              <p className="route-realtime-status is-live">● 실시간 버스 도착정보 반영</p>
            )}
            {planState.realtime === 'unavailable' && (
              <p className="route-realtime-status">실시간 정보가 없어 배차 기준으로 안내합니다.</p>
            )}
            {planState.cards.map((card, index) => (
              <RouteOptionCard
                key={planSignature(card)}
                card={card}
                onClick={() => {
                  const nextParams = new URLSearchParams(searchParams);
                  nextParams.set('plan', planSignature(card));
                  navigate(`/route/plan/${index}?${nextParams.toString()}`, {
                    // 상세 화면은 URL만으로도 재계산 가능해야 하지만, 목록에서 바로 들어온
                    // 경우에는 같은 실시간 스냅샷을 먼저 보여 대기시간이 달라지지 않게 한다.
                    state: {
                      routeSnapshot: {
                        card,
                        realtime: planState.realtime,
                        observedAtMs: planState.observedAtMs,
                      },
                    },
                  });
                }}
              />
            ))}
          </>
        )}
      </div>
    </div>
  );
}

export default RoutePlanner;
