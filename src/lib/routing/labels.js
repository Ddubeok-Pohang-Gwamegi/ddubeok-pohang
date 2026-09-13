/**
 * 경로에 라벨을 붙이고 카드 순서를 정한다.
 *
 * 사용자가 원한 건 "최적 경로 하나"가 아니라 "서로 다른 선택지들"이다.
 * 각 카드는 자기가 왜 존재하는지를 라벨로 설명해야 한다.
 */

import { SEARCH_LIMITS } from './config.js';
import { generalizedCost, violatesWalkLimits } from './cost.js';

export const LABELS = {
  RECOMMENDED: '추천',
  FASTEST: '가장 빠름',
  CHEAPEST: '가장 저렴',
  LEAST_WALK: '도보 최소',
  LEAVE_NOW: '바로 출발',
  SCENIC: '예쁜 길 산책',
  TAXI_WIN: '택시가 이득',
  NO_TRANSFER: '환승 없이',
  RELIABLE: '확실한 길',
  ALTERNATIVE_BUS: '다른 버스',
};

/** '예쁜 길 산책' 라벨을 붙일 최소 경관 점수. */
const SCENIC_THRESHOLD = 0.55;
const ALTERNATIVE_BUS_MAX_DELAY_SECONDS = 15 * 60;
const ALTERNATIVE_BUS_MAX_EXTRA_WALK_METERS = {
  high: 1200,
  moderate: 700,
  low: 250,
};
const ALTERNATIVE_BUS_MAX_ROUTES = 3;
const HIGH_WALK_COST_TOLERANCE = 0.15;
const HIGH_WALK_MAX_EXTRA_ARRIVAL_SECONDS = 15 * 60;
const HIGH_WALK_MIN_WAIT_SAVING_SECONDS = 60;

/**
 * 많이 걷기는 긴 도보 자체를 보상하지 않는다.
 * 종합비용이 거의 같고, 그 대가로 대기 또는 환승이 줄어드는 경우에만
 * 더 걷는 경로를 선택한다. 경관 점수가 없는 장소에서도 설명 가능한
 * 객관적 기준만 사용하기 위한 보조 규칙이다.
 */
function preferUsefulWalking(pool, baseline) {
  if (!baseline || !Number.isFinite(baseline.cost)) return baseline;

  const maxCost = baseline.cost * (1 + HIGH_WALK_COST_TOLERANCE);
  const maxArrival = baseline.arriveAt + HIGH_WALK_MAX_EXTRA_ARRIVAL_SECONDS;
  const candidates = pool.filter((plan) => (
    plan !== baseline
    && plan.walkSeconds > baseline.walkSeconds
    && plan.cost <= maxCost
    && plan.arriveAt <= maxArrival
    && (
      plan.transfers < baseline.transfers
      || plan.waitSeconds <= baseline.waitSeconds - HIGH_WALK_MIN_WAIT_SAVING_SECONDS
    )
  ));

  return candidates.reduce((best, plan) => {
    if (!best) return plan;
    return plan.walkSeconds > best.walkSeconds
      || (plan.walkSeconds === best.walkSeconds && plan.cost < best.cost)
      ? plan
      : best;
  }, baseline);
}

function busRouteKey(plan) {
  return plan.legs
    .filter((leg) => leg.mode === 'bus')
    .map((leg) => String(leg.routeNumber || leg.routeId || '')
      .replace(/\s*\([^)]*\)\s*$/, '')
      .trim())
    .join('>');
}

function displayOptionKey(plan) {
  const routeKey = busRouteKey(plan);
  return routeKey ? `${plan.kind}:${routeKey}` : `kind:${plan.kind}`;
}

/**
 * 가장 빠른 버스와 시간 차이가 작고 걷기가 과도하게 늘지 않는 서로 다른 노선을 남긴다.
 * 같은 노선의 하차 지점만 다른 후보는 하나로 묶는다.
 */
export function selectNearbyTransitAlternatives(plans, {
  maxDelaySeconds = ALTERNATIVE_BUS_MAX_DELAY_SECONDS,
  maxExtraWalkMeters,
  maxRoutes = ALTERNATIVE_BUS_MAX_ROUTES,
  weights = null,
} = {}) {
  const walkingPreference = weights?.walkingPreference ?? 'moderate';
  const allowedExtraWalk = Number.isFinite(maxExtraWalkMeters)
    ? maxExtraWalkMeters
    : ALTERNATIVE_BUS_MAX_EXTRA_WALK_METERS[walkingPreference]
      ?? ALTERNATIVE_BUS_MAX_EXTRA_WALK_METERS.moderate;
  const transit = plans
    .filter((plan) => plan.legs.some((leg) => leg.mode === 'bus'))
    .filter((plan) => !plan.legs.some((leg) => leg.mode === 'taxi'))
    .sort((left, right) => left.arriveAt - right.arriveAt || left.walkMeters - right.walkMeters);
  const compliant = weights ? transit.filter((plan) => !violatesWalkLimits(plan, weights)) : transit;
  const eligible = compliant.length > 0 ? compliant : transit;
  const fastest = eligible[0];
  if (!fastest) return [];

  const selected = [];
  const routeKeys = new Set();
  for (const plan of eligible) {
    if (plan.arriveAt > fastest.arriveAt + maxDelaySeconds) continue;
    if (plan.walkMeters > fastest.walkMeters + allowedExtraWalk) continue;
    if (plan.transfers > fastest.transfers + 1) continue;
    const key = busRouteKey(plan);
    if (!key || routeKeys.has(key)) continue;
    routeKeys.add(key);
    selected.push(plan);
    if (selected.length >= maxRoutes) break;
  }
  return selected;
}

/**
 * 택시 지배 규칙.
 *
 * ★ 실패사례 2의 이중 안전장치 ★
 *
 * "택시 15분 6천원 vs 버스 2시간"에서 택시를 보여주겠다는 건 이 앱의 헤드라인 약속이다.
 * 그런 약속을 가중치 계산 결과에만 맡기면 안 된다. 가중치는 튜닝하다가 언제든 뒤집힌다.
 * 그래서 순위와 무관하게 이 조건이 참이면 무조건 카드를 발행한다.
 */
export function taxiAdvantage(taxiPlan, bestTransitPlan) {
  if (!taxiPlan || !bestTransitPlan) return null;

  const taxiMinutes = taxiPlan.totalSeconds / 60;
  const transitMinutes = bestTransitPlan.totalSeconds / 60;
  const extraKrw = taxiPlan.fareKrw - bestTransitPlan.fareKrw;

  // 시간이 절반 이하로 줄고, 추가 비용이 감당할 만한 수준일 때.
  if (taxiMinutes > transitMinutes * 0.5) return null;
  if (extraKrw > 15000) return null;

  return {
    savedMinutes: Math.round(transitMinutes - taxiMinutes),
    extraKrw,
    transitMinutes: Math.round(transitMinutes),
    taxiMinutes: Math.round(taxiMinutes),
  };
}

function minBy(plans, selector) {
  return plans.reduce(
    (best, plan) => (best === null || selector(plan) < selector(best) ? plan : best),
    null,
  );
}

/**
 * 경로들에 라벨을 붙이고 카드 순서로 정렬한다.
 *
 * 라벨 하나당 경로 하나만 차지한다. 한 경로가 여러 라벨을 받을 수는 있다
 * (가장 빠르면서 가장 저렴할 수도 있으니까).
 *
 * @returns {{cards, all}}
 */
export function rankAndLabel(plans, weights) {
  if (plans.length === 0) return { cards: [], all: [] };

  // 비용을 붙이고 선호도 위반 여부를 표시한다.
  const scored = plans.map((plan) => ({
    ...plan,
    cost: generalizedCost(plan, weights),
    exceedsWalkLimit: violatesWalkLimits(plan, weights),
    labels: [],
  }));

  const hasTaxi = (plan) => plan.legs.some((leg) => leg.mode === 'taxi');
  const transitPlans = scored.filter((plan) => (
    plan.legs.some((leg) => leg.mode === 'bus') && !hasTaxi(plan)
  ));
  const taxiOnly = scored.find((plan) => plan.kind === 'taxi');

  // 걷기 상한을 넘는 경로는 추천 후보에서 빼되 목록에서 지우지는 않는다.
  // "최소 걷기"를 고른 사람에게 30분 도보를 1번 카드로 주면 안 되지만,
  // 그런 선택지가 있다는 사실 자체는 알려줄 수 있다.
  const primary = scored.filter((plan) => !plan.exceedsWalkLimit);
  const taxiMode = weights.taxiMode ?? (weights.taxiAllowed ? 'allowed' : 'discouraged');
  const nonTaxi = scored.filter((plan) => !hasTaxi(plan));
  const compliantNonTaxi = nonTaxi.filter((plan) => !plan.exceedsWalkLimit);
  const pool = taxiMode === 'allowed'
    ? (primary.length > 0 ? primary : scored)
    : compliantNonTaxi.length > 0
      ? compliantNonTaxi
      : transitPlans.length > 0
        ? transitPlans
        : (primary.length > 0 ? primary : []);
  const usingWalkLimitFallback = taxiMode !== 'allowed'
    && compliantNonTaxi.length === 0
    && transitPlans.length > 0;

  // 라벨 하나는 경로 하나만 차지한다. 한 경로가 여러 라벨을 받는 건 허용한다
  // (가장 빠르면서 가장 저렴할 수도 있다).
  const assigned = new Map();
  const hasLabel = (label) => [...assigned.values()].some((labels) => labels.includes(label));
  const claimUnique = (plan, label) => {
    if (!plan || hasLabel(label)) return;
    assigned.set(plan, [...(assigned.get(plan) ?? []), label]);
  };

  // 1. 추천 — 일반화 비용 최저. 단, "최소 걷기"는 허용된 교통수단 중
  // 실제 도보 시간이 가장 짧은 경로를 우선한다.
  // 장소나 노선이 아니라 사용자가 선택한 이동 선호를 추천 결과에 반영하는 규칙이다.
  const lowWalkPool = weights.walkingPreference === 'low'
    ? pool
    : [];
  const costRecommended = minBy(pool, (plan) => plan.cost);
  const recommended = lowWalkPool.length > 0
    ? [...lowWalkPool].sort((left, right) => (
      left.walkSeconds - right.walkSeconds
      || left.cost - right.cost
      || left.arriveAt - right.arriveAt
    ))[0]
    : weights.walkingPreference === 'high'
      ? preferUsefulWalking(pool, costRecommended)
      : costRecommended;
  if (recommended && usingWalkLimitFallback) recommended.walkLimitFallback = true;
  claimUnique(recommended, LABELS.RECOMMENDED);

  // 비슷한 시간에 도착하는 서로 다른 버스는 한 경로가 모든 라벨을 독점해도 함께 보여준다.
  selectNearbyTransitAlternatives(transitPlans, { weights }).slice(1).forEach((plan) => {
    assigned.set(plan, [...(assigned.get(plan) ?? []), LABELS.ALTERNATIVE_BUS]);
  });

  // 2~5. 각 축의 최선.
  claimUnique(minBy(pool, (plan) => plan.arriveAt), LABELS.FASTEST);
  claimUnique(minBy(pool, (plan) => plan.fareKrw), LABELS.CHEAPEST);
  claimUnique(minBy(pool, (plan) => plan.walkSeconds), LABELS.LEAST_WALK);
  claimUnique(minBy(pool, (plan) => plan.waitSeconds), LABELS.LEAVE_NOW);

  // 6. 예쁜 길 — 경관 점수가 충분할 때만.
  const scenicCandidates = weights.walkingPreference === 'high'
    ? pool.filter((plan) => plan.scenicScore >= SCENIC_THRESHOLD)
    : [];
  if (scenicCandidates.length > 0) {
    claimUnique(
      scenicCandidates.reduce((best, plan) => (plan.scenicScore > best.scenicScore ? plan : best)),
      LABELS.SCENIC,
    );
  }

  // 7. 택시가 이득 — 순위와 무관한 지배 규칙.
  const bestTransit = minBy(transitPlans, (plan) => plan.totalSeconds);
  const advantage = taxiAdvantage(taxiOnly, bestTransit);
  if (advantage && taxiMode !== 'blocked') {
    claimUnique(taxiOnly, LABELS.TAXI_WIN);
    taxiOnly.taxiAdvantage = advantage;
  }

  // 8. 환승 없이 — 추천안이 환승을 포함할 때만 의미가 있다.
  if (recommended?.transfers > 0) {
    const direct = minBy(
      transitPlans.filter((plan) => plan.transfers === 0 && !plan.exceedsWalkLimit),
      (plan) => plan.cost,
    );
    claimUnique(direct, LABELS.NO_TRANSFER);
  }

  // 9. 확실한 길 — 추천안의 신뢰도가 낮을 때의 탈출구.
  //    "내 추정에 도박하고 싶지 않다"는 사용자를 위한 것이다.
  if (recommended && recommended.confidence !== 'high') {
    const reliable = minBy(
      pool.filter((plan) => plan.confidence === 'high' && plan !== recommended),
      (plan) => plan.cost,
    );
    claimUnique(reliable, LABELS.RELIABLE);
  }

  // 라벨을 실제 객체에 반영한다.
  assigned.forEach((labels, plan) => {
    plan.labels = labels;
  });

  // 카드 정렬: 추천이 항상 1번, 나머지는 비용 순.
  const displayedOptions = new Set();
  const cards = [...assigned.keys()]
    .sort((a, b) => {
      if (a.labels.includes(LABELS.RECOMMENDED)) return -1;
      if (b.labels.includes(LABELS.RECOMMENDED)) return 1;
      return a.cost - b.cost;
    })
    .filter((plan) => {
      if (usingWalkLimitFallback && plan !== recommended) return false;
      const key = displayOptionKey(plan);
      if (displayedOptions.has(key)) return false;
      displayedOptions.add(key);
      return true;
    })
    .slice(0, SEARCH_LIMITS.maxCards);

  return {
    cards,
    all: scored.sort((a, b) => a.cost - b.cost),
  };
}
