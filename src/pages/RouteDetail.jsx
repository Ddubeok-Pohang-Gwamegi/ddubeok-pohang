import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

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
  rankAndLabel,
} from '../lib/routing/index.js';
import { formatClock, formatDuration, timeStringToSeconds } from '../lib/routeFormat';
import './RouteDetail.css';

const MODE_COLOR = {
  walk: '#5d6b7f',
  taxi: '#e14a26',
  bus: '#0055d4',
};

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
 * :index번째 카드를 보여준다. 카드를 별도로 들고 다니지 않는 이유는 URL 하나가 질의를
 * 완전히 기술해야 새로고침·공유가 안전하기 때문이다(계산은 수 ms라 재계산 비용은 무시할 만하다).
 */
function RouteDetail() {
  const navigate = useNavigate();
  const { index } = useParams();
  const [searchParams] = useSearchParams();
  const { preferences } = usePreferences();

  const [tourSpots, setTourSpots] = useState([]);
  const [graphState, setGraphState] = useState({ status: 'loading', graph: null, isDemo: false });

  useEffect(() => {
    let cancelled = false;
    loadTourSpots().then((payload) => { if (!cancelled) setTourSpots(payload.spots ?? []); }).catch(() => {});
    loadTransitGraph()
      .then(({ graph, isDemo }) => { if (!cancelled) setGraphState({ status: 'ready', graph, isDemo }); })
      .catch(() => { if (!cancelled) setGraphState({ status: 'error', graph: null, isDemo: false }); });
    return () => { cancelled = true; };
  }, []);

  const origin = useMemo(
    () => decodePlace(searchParams.get('from'), searchParams.get('fromName'), tourSpots),
    [searchParams, tourSpots],
  );
  const destination = useMemo(
    () => decodePlace(searchParams.get('to'), searchParams.get('toName'), tourSpots),
    [searchParams, tourSpots],
  );
  const departTime = searchParams.get('at');

  const cards = useMemo(() => {
    if (!origin || !destination || graphState.status !== 'ready') return [];
    const weights = buildWeights(preferences);
    const walkSpeed = WALK_PROFILES[preferences.walkSpeed] ?? WALK_PROFILES.normal;
    const departAtSeconds = timeStringToSeconds(departTime);
    const { plans } = planCandidates({
      origin,
      destination,
      departAtSeconds,
      graph: graphState.graph,
      weights,
      walkSpeed,
    });
    const baseline = plans.filter((plan) => plan.kind === 'walk' || plan.kind === 'taxi');
    const front = paretoFront(dedupePlans(plans), { alwaysKeep: baseline });
    return rankAndLabel(front, weights).cards;
  }, [origin, destination, departTime, preferences, graphState]);

  const card = cards[Number(index)];

  const mapPaths = useMemo(() => {
    if (!card) return [];
    return card.legs
      .filter((leg) => leg.coordinates?.length >= 2)
      .map((leg, i) => ({
        id: `${leg.mode}-${i}`,
        coordinates: leg.coordinates,
        strokeColor: MODE_COLOR[leg.mode] ?? '#94a3b8',
        strokeStyle: leg.mode === 'walk' ? 'shortdash' : 'solid',
        strokeWeight: leg.mode === 'bus' ? 6 : 4,
      }));
  }, [card]);

  const fitBounds = useMemo(
    () => mapPaths.flatMap((path) => path.coordinates),
    [mapPaths],
  );

  const backToPlanner = () => navigate(`/route?${searchParams.toString()}`);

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

  if (graphState.status === 'loading' || tourSpots.length === 0) {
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
          <p className="route-detail-sub">{formatClock(card.arriveAt)} 도착 예정</p>
        </div>
      </header>

      {card.labels.length > 0 && (
        <div className="route-detail-labels">
          {card.labels.map((label) => <span key={label} className="route-card-label">{label}</span>)}
        </div>
      )}

      <div className="route-detail-map">
        <KakaoMap paths={mapPaths} fitBounds={fitBounds.length > 0 ? fitBounds : null} />
      </div>

      <div className="route-detail-summary">
        <span className="route-detail-duration">{formatDuration(card.totalSeconds)}</span>
        <FarePill krw={card.fareKrw} />
        <span>도보 {Math.round(card.walkMeters)}m</span>
        <ConfidenceBadge confidence={card.confidence} />
      </div>

      {graphState.isDemo && (
        <p className="route-demo-banner">⚠️ 실제 노선망이 아직 없어 데모 노선망으로 안내하고 있어요.</p>
      )}

      {card.taxiAdvantage && (
        <div className="route-card-note note-taxi route-detail-note">
          💡 버스 {card.taxiAdvantage.transitMinutes}분 vs 택시 {card.taxiAdvantage.taxiMinutes}분 —
          {' '}{card.taxiAdvantage.extraKrw.toLocaleString('ko-KR')}원 더 내고 {card.taxiAdvantage.savedMinutes}분 절약
        </div>
      )}

      <div className="route-detail-legs">
        <RouteLegList legs={card.legs} />
      </div>
    </div>
  );
}

export default RouteDetail;
