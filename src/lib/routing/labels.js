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
  LEAST_WALK: '덜 걷기',
  LEAVE_NOW: '바로 출발',
  SCENIC: '예쁜 길 산책',
  TAXI_WIN: '택시가 이득',
  NO_TRANSFER: '환승 없이',
  RELIABLE: '확실한 길',
};

/** '예쁜 길 산책' 라벨을 붙일 최소 경관 점수. */
const SCENIC_THRESHOLD = 0.55;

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

  const transitPlans = scored.filter((plan) => plan.legs.some((leg) => leg.mode === 'bus'));
  const taxiOnly = scored.find((plan) => plan.kind === 'taxi');

  // 걷기 상한을 넘는 경로는 추천 후보에서 빼되 목록에서 지우지는 않는다.
  // "최소 걷기"를 고른 사람에게 30분 도보를 1번 카드로 주면 안 되지만,
  // 그런 선택지가 있다는 사실 자체는 알려줄 수 있다.
  const primary = scored.filter((plan) => !plan.exceedsWalkLimit);
  const pool = primary.length > 0 ? primary : scored;

  // 라벨 하나는 경로 하나만 차지한다. 한 경로가 여러 라벨을 받는 건 허용한다
  // (가장 빠르면서 가장 저렴할 수도 있다).
  const assigned = new Map();
  const hasLabel = (label) => [...assigned.values()].some((labels) => labels.includes(label));
  const claimUnique = (plan, label) => {
    if (!plan || hasLabel(label)) return;
    assigned.set(plan, [...(assigned.get(plan) ?? []), label]);
  };

  // 1. 추천 — 일반화 비용 최저. 항상 첫 카드.
  const recommended = minBy(pool, (plan) => plan.cost);
  claimUnique(recommended, LABELS.RECOMMENDED);

  // 2~5. 각 축의 최선.
  claimUnique(minBy(pool, (plan) => plan.arriveAt), LABELS.FASTEST);
  claimUnique(minBy(pool, (plan) => plan.fareKrw), LABELS.CHEAPEST);
  claimUnique(minBy(pool, (plan) => plan.walkSeconds), LABELS.LEAST_WALK);
  claimUnique(minBy(pool, (plan) => plan.waitSeconds), LABELS.LEAVE_NOW);

  // 6. 예쁜 길 — 경관 점수가 충분할 때만.
  const scenicCandidates = pool.filter((plan) => plan.scenicScore >= SCENIC_THRESHOLD);
  if (scenicCandidates.length > 0) {
    claimUnique(
      scenicCandidates.reduce((best, plan) => (plan.scenicScore > best.scenicScore ? plan : best)),
      LABELS.SCENIC,
    );
  }

  // 7. 택시가 이득 — 순위와 무관한 지배 규칙.
  const bestTransit = minBy(transitPlans, (plan) => plan.totalSeconds);
  const advantage = taxiAdvantage(taxiOnly, bestTransit);
  if (advantage) {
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
  const cards = [...assigned.keys()]
    .sort((a, b) => {
      if (a.labels.includes(LABELS.RECOMMENDED)) return -1;
      if (b.labels.includes(LABELS.RECOMMENDED)) return 1;
      return a.cost - b.cost;
    })
    .slice(0, SEARCH_LIMITS.maxCards);

  return {
    cards,
    all: scored.sort((a, b) => a.cost - b.cost),
  };
}
