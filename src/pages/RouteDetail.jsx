import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';

import KakaoMap from '../components/KakaoMap';
import RouteLegList from '../components/route/RouteLegList';
import ConfidenceBadge from '../components/route/ConfidenceBadge';
import FarePill from '../components/route/FarePill';
import { usePreferences } from '../state/PreferencesProvider';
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
import { formatClock, formatDuration, resolveDepartureTime, timeStringToSeconds } from '../lib/routeFormat';
import {
  loadLocationsForPlan,
  loadRealtimeArrivalsForPlans,
  shouldUseRealtime,
} from '../services/transitRealtime';
import { createPedestrianLookup } from '../services/pedestrianLookup';
import { loadKakaoWalkingRoute } from '../services/supplementaryApis';
import '../components/route/route.css';
import './RouteDetail.css';

const MAX_KAKAO_WALK_REQUESTS = 6;

const MODE_COLOR = {
  walk: '#5d6b7f',
  taxi: '#e14a26',
  bus: '#0055d4',
};
const REALTIME_REFRESH_COOLDOWN_MS = 60_000;
const ROUTE_LABEL_CLASS = {
  '최단시간': 'is-fastest',
  '최저비용': 'is-cheapest',
  '도보적음': 'is-low-walk',
};

function formatUpdateAge(observedAtMs, nowMs) {
  if (!Number.isFinite(observedAtMs)) return '';
  const seconds = Math.max(0, Math.floor((nowMs - observedAtMs) / 1000));
  if (seconds < 30) return '방금 갱신';
  if (seconds < 90) return '1분 전';
  return `${Math.floor(seconds / 60)}분 전`;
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

/**
 * 경로 상세.
 *
 * URL(from/to/at)로부터 RoutePlanner와 똑같은 계산을 다시 돌려 카드 목록을 재현하고,
 * 경로 서명이 있으면 같은 경로를, 이전 URL이면 :index번째 카드를 보여준다. 카드를 별도로 들고 다니지 않는 이유는 URL 하나가 질의를
 * 완전히 기술해야 새로고침·공유가 안전하기 때문이다(계산은 수 ms라 재계산 비용은 무시할 만하다).
 */
function RouteDetail() {
  const navigate = useNavigate();
  const location = useLocation();
  const { index } = useParams();
  const [searchParams] = useSearchParams();
  const { preferences } = usePreferences();

  const [tourSpots, setTourSpots] = useState([]);
  const [graphState, setGraphState] = useState({ status: 'loading', graph: null, isDemo: false });
  const [graphAttempt, setGraphAttempt] = useState(0);
  const [realtimeState, setRealtimeState] = useState(null);
  const [vehicleState, setVehicleState] = useState(null);
  const [kakaoWalkingRoutes, setKakaoWalkingRoutes] = useState({});
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pedestrianReadyVersion, setPedestrianReadyVersion] = useState(0);
  const pedestrianLookup = useMemo(() => createPedestrianLookup(), []);
  const scenicScoreFor = useMemo(() => createScenicScoreResolver(tourSpots), [tourSpots]);
  const preloadedPedestrianRoute = useRef('');

  useEffect(() => {
    let cancelled = false;
    setGraphState({ status: 'loading', graph: null, isDemo: false });
    loadTourSpots().then((payload) => { if (!cancelled) setTourSpots(payload.spots ?? []); }).catch(() => {});
    loadTransitGraph()
      .then(({ graph, isDemo }) => { if (!cancelled) setGraphState({ status: 'ready', graph, isDemo }); })
      .catch(() => { if (!cancelled) setGraphState({ status: 'error', graph: null, isDemo: false }); });
    return () => { cancelled = true; };
  }, [graphAttempt]);

  const origin = useMemo(
    () => decodePlace(searchParams.get('from'), searchParams.get('fromName'), tourSpots),
    [searchParams, tourSpots],
  );
  const destination = useMemo(
    () => decodePlace(searchParams.get('to'), searchParams.get('toName'), tourSpots),
    [searchParams, tourSpots],
  );
  const departTime = useMemo(
    () => resolveDepartureTime(searchParams.get('at')).value,
    [searchParams],
  );
  const pedestrianRouteKey = useMemo(() => JSON.stringify({
    from: origin ? [origin.lat, origin.lng] : null,
    to: destination ? [destination.lat, destination.lng] : null,
    walkingPreference: preferences.walkingPreference,
    walkSpeed: preferences.walkSpeed,
  }), [origin, destination, preferences]);

  const calculation = useMemo(() => {
    if (!origin || !destination || graphState.status !== 'ready') return null;
    const weights = buildWeights(preferences);
    const walkSpeed = WALK_PROFILES[preferences.walkSpeed] ?? WALK_PROFILES.normal;
    const departAtSeconds = timeStringToSeconds(departTime);
    const pedestrianReady = pedestrianReadyVersion > 0
      && preloadedPedestrianRoute.current === pedestrianRouteKey;
    const { plans } = planCandidates({
      origin,
      destination,
      departAtSeconds,
      graph: graphState.graph,
      weights,
      walkSpeed,
      pedestrianResolver: pedestrianReady ? pedestrianLookup.resolve : null,
      scenicScoreFor,
    });
    return {
      plans,
      pedestrianReady,
      weights,
      realtimeEligible: shouldUseRealtime(departAtSeconds),
      routingContext: { graph: graphState.graph, departAtSeconds, weights, walkSpeed, scenicScoreFor },
    };
  }, [origin, destination, departTime, preferences, graphState, pedestrianRouteKey, pedestrianReadyVersion, pedestrianLookup, scenicScoreFor]);

  useEffect(() => {
    if (!calculation || preloadedPedestrianRoute.current === pedestrianRouteKey) return undefined;
    let cancelled = false;
    preloadedPedestrianRoute.current = pedestrianRouteKey;
    pedestrianLookup.preloadPlans(calculation.plans).then(() => {
      if (!cancelled) setPedestrianReadyVersion((version) => version + 1);
    });
    return () => { cancelled = true; };
  }, [calculation, pedestrianRouteKey, pedestrianLookup]);

  useEffect(() => {
    if (!calculation?.realtimeEligible || calculation.plans.length === 0) {
      setRealtimeState(null);
      return undefined;
    }
    let cancelled = false;
    const requestedAtMs = Date.now();
    setRealtimeState({ calculation, plans: null, status: 'loading', requestedAtMs });

    loadRealtimeArrivalsForPlans(calculation.plans)
      .then(({ arrivalsByStopId, arrivalCount, observedAtMs, realtimeBaseSeconds }) => {
        if (cancelled) return;
        if (arrivalCount === 0) {
          setRealtimeState({ calculation, plans: null, status: 'unavailable', requestedAtMs });
          return;
        }
        setRealtimeState({
          calculation,
          plans: refineWithRealtime(
            calculation.plans,
            arrivalsByStopId,
            { ...calculation.routingContext, realtimeBaseSeconds },
          ),
          status: 'live',
          observedAtMs,
          requestedAtMs,
        });
      })
      .catch(() => {
        if (!cancelled) setRealtimeState({ calculation, plans: null, status: 'unavailable', requestedAtMs });
      });

    return () => { cancelled = true; };
  }, [calculation]);

  const initialCards = useMemo(() => {
    if (!calculation) return [];
    const deduped = dedupePlans(calculation.plans);
    const baseline = deduped.filter((plan) => plan.kind === 'walk' || plan.kind === 'taxi');
    const alternatives = selectNearbyTransitAlternatives(deduped, { weights: calculation.weights });
    const front = paretoFront(deduped, { alwaysKeep: [...baseline, ...alternatives] });
    return rankAndLabel(front, calculation.weights).cards;
  }, [calculation]);

  const cards = useMemo(() => {
    if (!calculation) return [];
    if (realtimeState?.calculation !== calculation || !realtimeState.plans) return initialCards;
    const deduped = dedupePlans(realtimeState.plans);
    const baseline = deduped.filter((plan) => plan.kind === 'walk' || plan.kind === 'taxi');
    const alternatives = selectNearbyTransitAlternatives(deduped, { weights: calculation.weights });
    const front = paretoFront(deduped, { alwaysKeep: [...baseline, ...alternatives] });
    return rankAndLabel(front, calculation.weights).cards;
  }, [calculation, initialCards, realtimeState]);

  const selectedSignature = searchParams.get('plan');
  const fallbackIndex = Number(index);
  const routeSnapshot = location.state?.routeSnapshot;
  const snapshotCard = routeSnapshot?.card;
  const hasMatchingSnapshot = snapshotCard
    && routeSnapshot?.realtime === 'live'
    && Number.isFinite(routeSnapshot?.observedAtMs)
    && (!selectedSignature || planSignature(snapshotCard) === selectedSignature);
  const shouldUseSnapshotCard = hasMatchingSnapshot
    && !calculation?.pedestrianReady
    && !(realtimeState?.status === 'live' && realtimeState?.plans);
  const card = (selectedSignature
    ? (shouldUseSnapshotCard ? snapshotCard : null)
      ?? cards.find((candidate) => planSignature(candidate) === selectedSignature)
      ?? initialCards.find((candidate) => planSignature(candidate) === selectedSignature)
    : null)
    ?? cards[Number.isInteger(fallbackIndex) ? fallbackIndex : 0]
    ?? initialCards[Number.isInteger(fallbackIndex) ? fallbackIndex : 0];
  const cardHasBus = card?.legs.some((leg) => leg.mode === 'bus') ?? false;
  const cardSignature = card ? planSignature(card) : '';

  // 상세 경로의 보행 구간은 카카오 보행 API를 우선 시도한다.
  // 실패하거나 쿼터에 걸리면 기존 OSM/추정 좌표를 그대로 사용한다.
  useEffect(() => {
    if (!card || !cardSignature) {
      setKakaoWalkingRoutes({});
      return undefined;
    }
    let cancelled = false;
    const walkLegs = card.legs
      .map((leg, index) => ({ leg, index }))
      .filter(({ leg }) => leg.mode === 'walk' && leg.from && leg.to)
      .slice(0, MAX_KAKAO_WALK_REQUESTS);
    if (walkLegs.length === 0) {
      setKakaoWalkingRoutes({});
      return undefined;
    }
    setKakaoWalkingRoutes({});
    Promise.all(walkLegs.map(async ({ leg, index }) => {
      try {
        const route = await loadKakaoWalkingRoute(leg.from, leg.to);
        return [index, route];
      } catch {
        return [index, null];
      }
    })).then((entries) => {
      if (cancelled) return;
      setKakaoWalkingRoutes(Object.fromEntries(entries.filter(([, route]) => route)));
    });
    return () => { cancelled = true; };
  }, [card, cardSignature]);

  const displayCard = useMemo(() => {
    if (!card) return card;
    const legs = card.legs.map((leg, index) => {
      const route = kakaoWalkingRoutes[index];
      if (leg.mode !== 'walk' || !route) return leg;
      return {
        ...leg,
        coordinates: route.coordinates,
        meters: route.distanceMeters,
        walkingRouteSource: 'kakao',
      };
    });
    return { ...card, legs };
  }, [card, kakaoWalkingRoutes]);

  useEffect(() => {
    if (!card || !calculation?.realtimeEligible || !card.legs.some((leg) => leg.mode === 'bus')) {
      setVehicleState(null);
      return undefined;
    }
    let cancelled = false;
    setVehicleState({ cardSignature, vehicles: [], status: 'loading' });
    loadLocationsForPlan(card, graphState.graph)
      .then((result) => {
        if (!cancelled) setVehicleState({ cardSignature, ...result, status: 'live' });
      })
      .catch(() => {
        if (!cancelled) setVehicleState({ cardSignature, vehicles: [], status: 'unavailable' });
      });
    return () => { cancelled = true; };
    // 같은 승하차 경로는 실시간 재계산으로 객체가 바뀌어도 위치 API를 다시 자동 호출하지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardSignature, calculation?.realtimeEligible, graphState.graph]);

  useEffect(() => {
    if (!Number.isFinite(realtimeState?.observedAtMs) && !Number.isFinite(realtimeState?.requestedAtMs)) {
      return undefined;
    }
    setNowMs(Date.now());
    const timerId = window.setInterval(() => {
      if (document.visibilityState === 'visible') setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [realtimeState?.observedAtMs, realtimeState?.requestedAtMs]);

  const busMarkers = useMemo(() => {
    if (vehicleState?.cardSignature !== cardSignature) return [];
    return (vehicleState?.vehicles ?? []).map((vehicle, vehicleIndex) => {
      const routeNumber = String(vehicle?.routeNumber ?? '').replace(/\(.*\)$/, '') || '버스';
      return {
        spot: {
          id: `__bus-${vehicle?.routeId ?? 'unknown'}-${vehicle?.vehicleNumber || vehicleIndex}`,
          lat: vehicle?.lat,
          lng: vehicle?.lng,
          name: `${routeNumber}${routeNumber === '버스' ? '' : '번'} · ${vehicle?.stopName || '운행 중'}`,
          type: 'bus',
        },
        label: routeNumber,
        variant: 'live-bus',
        active: false,
        dimmed: false,
        clusterable: false,
      };
    }).filter((marker) => Number.isFinite(Number(marker.spot.lat)) && Number.isFinite(Number(marker.spot.lng)));
  }, [cardSignature, vehicleState]);

  const routeMarkers = useMemo(() => {
    if (!card || !origin || !destination) return busMarkers;
    const markers = [
      {
        spot: { id: '__origin', lat: origin.lat, lng: origin.lng, name: origin.name, type: 'origin' },
        label: '출', variant: 'route-origin', active: false, dimmed: false, clusterable: false,
      },
    ];
    const stops = new Map();
    for (const leg of card.legs ?? []) {
      if (leg.mode !== 'bus') continue;
      for (const [role, stop] of [['board', leg.boardStop], ['alight', leg.alightStop]]) {
        if (!stop || !Number.isFinite(Number(stop.lat)) || !Number.isFinite(Number(stop.lng))) continue;
        const key = String(stop.stopId ?? `${stop.lat},${stop.lng}`);
        const previous = stops.get(key);
        stops.set(key, {
          stop,
          role: previous && previous.role !== role ? 'transfer' : role,
        });
      }
    }
    for (const [stopId, { stop, role }] of stops) {
      markers.push({
        spot: {
          id: `__route-stop-${stopId}`,
          lat: Number(stop.lat),
          lng: Number(stop.lng),
          name: stop.name || '버스 정류장',
          type: 'route-stop',
        },
        label: role === 'transfer' ? '환' : role === 'board' ? '승' : '하',
        variant: role === 'board' ? 'route-board' : 'route-alight',
        active: false,
        dimmed: false,
        clusterable: false,
      });
    }
    markers.push({
      spot: { id: '__destination', lat: destination.lat, lng: destination.lng, name: destination.name, type: 'destination' },
      label: '도', variant: 'route-destination', active: false, dimmed: false, clusterable: false,
    });
    return [...markers, ...busMarkers];
  }, [busMarkers, card, destination, origin]);

  const refreshCooldownSeconds = Math.max(
    0,
    Math.ceil(((realtimeState?.requestedAtMs ?? 0) + REALTIME_REFRESH_COOLDOWN_MS - nowMs) / 1000),
  );
  const realtimeElapsedSeconds = realtimeState?.status === 'live'
    && Number.isFinite(realtimeState.observedAtMs)
    ? Math.max(0, (nowMs - realtimeState.observedAtMs) / 1000)
    : 0;

  const handleRealtimeRefresh = async () => {
    if (!cardHasBus || refreshCooldownSeconds > 0 || realtimeState?.status === 'refreshing') return;
    const requestedAtMs = Date.now();
    setNowMs(requestedAtMs);
    setRealtimeState((current) => ({
      ...(current ?? { calculation, plans: null }),
      status: 'refreshing',
      requestedAtMs,
    }));

    const locationRequest = loadLocationsForPlan(card, graphState.graph, { force: true })
      .then((result) => setVehicleState({ cardSignature, ...result, status: 'live' }))
      .catch(() => setVehicleState({ cardSignature, vehicles: [], status: 'unavailable' }));

    try {
      const result = await loadRealtimeArrivalsForPlans([card], { maxRequests: 1, force: true });
      if (result.arrivalCount === 0) {
        setRealtimeState({ calculation, plans: null, status: 'unavailable', requestedAtMs });
      } else {
        setRealtimeState({
          calculation,
          plans: refineWithRealtime(
            calculation.plans,
            result.arrivalsByStopId,
            { ...calculation.routingContext, realtimeBaseSeconds: result.realtimeBaseSeconds },
          ),
          status: 'live',
          observedAtMs: result.observedAtMs,
          requestedAtMs,
        });
      }
    } catch {
      setRealtimeState({ calculation, plans: null, status: 'unavailable', requestedAtMs });
    }
    await locationRequest;
  };

  const mapPaths = useMemo(() => {
    if (!card) return [];
    return displayCard.legs
      .filter((leg) => leg.coordinates?.length >= 2)
      .map((leg, i) => ({
        id: `${leg.mode}-${i}`,
        coordinates: leg.coordinates,
        strokeColor: MODE_COLOR[leg.mode] ?? '#94a3b8',
        strokeStyle: leg.mode === 'walk' ? 'shortdash' : 'solid',
        strokeWeight: leg.mode === 'bus' ? 6 : 4,
      }));
  }, [card, displayCard]);

  const fitBounds = useMemo(
    () => mapPaths.flatMap((path) => path.coordinates),
    [mapPaths],
  );

  const backToPlanner = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('plan');
    navigate(`/route?${nextParams.toString()}`, { replace: true });
  };

  if (graphState.status === 'error') {
    return (
      <div className="route-detail-page">
        <div className="route-planner-empty" role="alert">
          <p>길찾기 데이터를 불러오지 못했습니다. 연결 상태를 확인해 주세요.</p>
          <button type="button" className="btn btn-outline" onClick={() => setGraphAttempt((value) => value + 1)}>다시 시도</button>
          <button type="button" className="btn btn-outline" onClick={backToPlanner}>길찾기로 돌아가기</button>
        </div>
      </div>
    );
  }

  if (!origin || !destination) {
    return (
      <div className="route-detail-page">
        <header className="route-detail-header">
          <button type="button" className="route-back-btn" onClick={backToPlanner} aria-label="뒤로가기">
            <ArrowLeft size={20} />
          </button>
          <h1>경로 상세</h1>
        </header>
        <p className="route-planner-empty">경로 정보를 찾을 수 없어요. 길찾기 화면에서 다시 검색해 주세요.</p>
      </div>
    );
  }

  if (graphState.status === 'loading') {
    return (
      <div className="route-detail-page">
        <p className="route-planner-empty">불러오는 중이에요…</p>
      </div>
    );
  }

  if (!card) {
    return (
      <div className="route-detail-page">
        <header className="route-detail-header">
          <button type="button" className="route-back-btn" onClick={backToPlanner} aria-label="뒤로가기">
            <ArrowLeft size={20} />
          </button>
          <h1>경로 상세</h1>
        </header>
        <p className="route-planner-empty">이 경로를 찾을 수 없어요. 목록에서 다시 선택해 주세요.</p>
      </div>
    );
  }

  return (
    <div className="route-detail-page">
      <header className="route-detail-header">
        <button type="button" className="route-back-btn" onClick={backToPlanner} aria-label="뒤로가기">
          <ArrowLeft size={20} />
        </button>
        <div>
          <h1>{origin.name} → {destination.name}</h1>
          <p className="route-detail-sub">선택한 경로 상세</p>
        </div>
      </header>

      {(card.labels ?? []).length > 0 && (
        <div className="route-detail-labels">
          {(card.labels ?? []).map((label) => (
            <span key={label} className={`route-card-label ${ROUTE_LABEL_CLASS[label] ?? ''}`.trim()}>
              {label}
            </span>
          ))}
        </div>
      )}

      <div className="route-detail-content">
        <section className="route-detail-info" aria-label="경로 요약">
          <div className="route-detail-summary">
            <div className="route-detail-primary">
              <span className="route-detail-duration">{formatDuration(card.totalSeconds)}</span>
              <span className="route-detail-arrival">{formatClock(card.arriveAt)} 도착 예정</span>
            </div>
            <div className="route-detail-metrics">
              <FarePill krw={card.fareKrw} />
              <span>도보 {Math.round(card.walkMeters)}m</span>
            </div>
            <ConfidenceBadge legs={card.legs} />
          </div>

          {calculation?.realtimeEligible && cardHasBus && (
            <div className={`route-realtime-status route-realtime-toolbar ${realtimeState?.status === 'live' ? 'is-live' : ''}`}>
              <span>
                {realtimeState?.status === 'live'
                  ? `● 실시간 · ${formatUpdateAge(realtimeState.observedAtMs, nowMs)} · 운행 차량 ${busMarkers.length}대`
                  : realtimeState?.status === 'loading' || realtimeState?.status === 'refreshing'
                    ? '실시간 버스 정보 반영 중…'
                    : '실시간 정보가 없어 배차 기준으로 안내합니다.'}
              </span>
              <button
                type="button"
                className="route-realtime-refresh"
                onClick={handleRealtimeRefresh}
                disabled={refreshCooldownSeconds > 0 || realtimeState?.status === 'loading' || realtimeState?.status === 'refreshing'}
              >
                <RefreshCw size={14} aria-hidden="true" />
                {realtimeState?.status === 'refreshing'
                  ? '갱신 중'
                  : refreshCooldownSeconds > 0
                    ? `${refreshCooldownSeconds}초 후 갱신`
                    : '새로고침'}
              </button>
            </div>
          )}

          {card.taxiAdvantage && (
            <div className="route-card-note note-taxi route-detail-note">
              💡 {card.taxiAdvantage.extraKrw.toLocaleString('ko-KR')}원 추가 시 택시로 {card.taxiAdvantage.savedMinutes}분 절약
            </div>
          )}
        </section>

        <section className="route-detail-map-column" aria-label="경로 지도">
          <div className="route-detail-map">
            <KakaoMap
              markers={routeMarkers}
              paths={mapPaths}
              fitBounds={fitBounds.length > 0 ? fitBounds : null}
              ariaLabel={`${origin.name}에서 ${destination.name}까지의 상세 경로 지도`}
            />
          </div>
          <div className="route-detail-map-legend" aria-label="지도 표시 안내">
            {displayCard.legs.some((leg) => leg.mode === 'walk') && <span className="is-walk"><i aria-hidden="true" />도보</span>}
            {displayCard.legs.some((leg) => leg.mode === 'bus') && <span className="is-bus"><i aria-hidden="true" />버스</span>}
            {displayCard.legs.some((leg) => leg.mode === 'taxi') && <span className="is-taxi"><i aria-hidden="true" />택시</span>}
            <span><b className="marker-key is-start" aria-hidden="true">출</b>출발</span>
            <span><b className="marker-key is-stop" aria-hidden="true">승</b>승·하·환승</span>
            <span><b className="marker-key is-end" aria-hidden="true">도</b>도착</span>
          </div>
        </section>

        <section className="route-detail-legs" aria-labelledby="route-legs-title">
          <h2 id="route-legs-title">이동 순서</h2>
          <RouteLegList
            legs={displayCard.legs}
            origin={origin}
            destination={destination}
            realtimeElapsedSeconds={realtimeElapsedSeconds}
          />
        </section>
      </div>
    </div>
  );
}

export default RouteDetail;
