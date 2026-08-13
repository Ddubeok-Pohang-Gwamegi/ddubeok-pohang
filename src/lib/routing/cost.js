/**
 * 선호도 가중 모델.
 *
 * 모든 경로를 "일반화 비용"이라는 하나의 원(₩) 단위 숫자로 환산해 비교한다.
 *
 *   비용 = 시간가치 × (차내분 + 대기분×대기페널티 + Σ도보분×도보저항 + 환승수×환승페널티)
 *        + 버스요금×요금배수 + 택시요금×요금배수×택시허용도
 *
 * 핵심 아이디어는 도보 저항이 고정값이 아니라는 것이다. 예쁜 길을 걷는 30분과
 * 공단 옆 4차선 도로를 걷는 30분은 같은 30분이 아니다. scenicScore가 도보 저항을 낮춘다.
 *
 * 다만 하한(0.4)이 있어서 아무리 예쁜 길이어도 걷기가 공짜가 되지는 않는다.
 * 이게 없으면 모델이 "무조건 걸어라"로 퇴화한다.
 */

/** 걷기 선호도별 가중치. */
const WALKING_PREFERENCES = {
  high: { // 많이 걷기
    walkAversion: 0.8,
    maxWalkMinutesPerLeg: 45,
    maxTotalWalkMinutes: 90,
    transferPenaltyMinutes: 4,
  },
  moderate: { // 적당히 걷기
    walkAversion: 1.3,
    maxWalkMinutesPerLeg: 25,
    maxTotalWalkMinutes: 50,
    transferPenaltyMinutes: 6,
  },
  low: { // 최소 걷기
    walkAversion: 2.2,
    maxWalkMinutesPerLeg: 12,
    maxTotalWalkMinutes: 25,
    transferPenaltyMinutes: 10,
  },
};

/**
 * 예산별 시간가치와 요금 민감도.
 *
 * 시간가치가 낮다 = 돈이 시간보다 귀하다 = 오래 걸려도 싼 걸 고른다.
 * fareMultiplier는 요금 자체를 부풀려 절약 성향을 더 강하게 만든다.
 */
const BUDGET_PREFERENCES = {
  free: { valueOfTimeKrwPerMin: 60, fareMultiplier: 2.5 }, // 최대한 절약
  low: { valueOfTimeKrwPerMin: 150, fareMultiplier: 1.0 }, // 합리적으로
  any: { valueOfTimeKrwPerMin: 400, fareMultiplier: 0.5 }, // 시간이 더 중요
};

/** 대기 1분은 이동 1분보다 괴롭다. */
const WAIT_PENALTY = 1.5;

/** 경관 점수가 도보 저항을 얼마나 깎을 수 있는지. */
const SCENIC_RELIEF = 0.6;

/** 도보 저항의 하한. 경관이 아무리 좋아도 걷기는 공짜가 아니다. */
const MIN_WALK_AVERSION = 0.4;

/** 택시를 억제했을 때의 비용 배수. 비허용은 후보 생성 단계에서 제외한다. */
const TAXI_DISCOURAGED_MULTIPLIER = 3.0;
const TAXI_MODES = ['blocked', 'discouraged', 'allowed'];

/**
 * 사용자 선호도를 숫자 가중치로 변환한다.
 *
 * @param {object} preferences
 * @param {string} [preferences.walkingPreference] 'high' | 'moderate' | 'low'
 * @param {string} [preferences.budget] 'free' | 'low' | 'any'
 * @param {'blocked'|'discouraged'|'allowed'} [preferences.taxiMode]
 * @param {boolean} [preferences.taxiAllowed] 이전 저장값·호출부 호환용
 */
export function buildWeights({
  walkingPreference = 'moderate',
  budget = 'low',
  taxiMode,
  taxiAllowed,
} = {}) {
  const walk = WALKING_PREFERENCES[walkingPreference] ?? WALKING_PREFERENCES.moderate;
  const money = BUDGET_PREFERENCES[budget] ?? BUDGET_PREFERENCES.low;

  const normalizedTaxiMode = TAXI_MODES.includes(taxiMode)
    ? taxiMode
    : taxiAllowed === true
      ? 'allowed'
      : 'discouraged';

  return {
    ...walk,
    ...money,
    waitPenalty: WAIT_PENALTY,
    scenicRelief: SCENIC_RELIEF,
    taxiAllowance: normalizedTaxiMode === 'allowed' ? 1.0 : TAXI_DISCOURAGED_MULTIPLIER,
    taxiMode: normalizedTaxiMode,
    taxiAllowed: normalizedTaxiMode === 'allowed',
    walkingPreference,
    budget,
  };
}

/**
 * 경관을 반영한 실효 도보 저항.
 * 예쁜 길은 덜 힘들게 느껴지지만, 하한 아래로는 내려가지 않는다.
 */
export function effectiveWalkAversion(walkAversion, scenicRelief, scenicScore) {
  const score = Number.isFinite(scenicScore) ? Math.max(0, Math.min(1, scenicScore)) : 0;
  return Math.max(MIN_WALK_AVERSION, walkAversion - scenicRelief * score);
}

/**
 * 경로의 일반화 비용을 항목별로 계산한다.
 * 디버그 패널이 이 내역을 그대로 보여준다 — 순위가 의외일 때 이유를 알 수 있어야 한다.
 */
export function costBreakdown(plan, weights) {
  const minutes = (seconds) => (Number.isFinite(seconds) ? seconds / 60 : 0);

  const inVehicleMin = minutes(plan.inVehicleSeconds);
  const waitMin = minutes(plan.waitSeconds);

  // 도보는 구간마다 경관이 다르므로 개별로 환산한다.
  let walkPenaltyMin = 0;
  (plan.legs ?? []).forEach((leg) => {
    if (leg.mode !== 'walk') return;
    const aversion = effectiveWalkAversion(
      weights.walkAversion,
      weights.scenicRelief,
      leg.scenicScore,
    );
    walkPenaltyMin += minutes(leg.seconds) * aversion;
  });

  const transferMin = (plan.transfers ?? 0) * weights.transferPenaltyMinutes;
  const waitPenaltyMin = waitMin * weights.waitPenalty;

  const timeKrw = weights.valueOfTimeKrwPerMin
    * (inVehicleMin + waitPenaltyMin + walkPenaltyMin + transferMin);

  const busKrw = (plan.busFareKrw ?? 0) * weights.fareMultiplier;
  const taxiKrw = (plan.taxiFareKrw ?? 0) * weights.fareMultiplier * weights.taxiAllowance;

  return {
    inVehicleMin,
    waitMin,
    waitPenaltyMin,
    walkPenaltyMin,
    transferMin,
    timeKrw,
    busKrw,
    taxiKrw,
    total: timeKrw + busKrw + taxiKrw,
  };
}

/** 일반화 비용. 낮을수록 좋다. */
export function generalizedCost(plan, weights) {
  return costBreakdown(plan, weights).total;
}

/**
 * 선호도 상한을 넘는 경로인지 판정한다.
 * "최소 걷기"를 고른 사람에게 30분 도보를 1번 카드로 주면 안 된다.
 */
export function violatesWalkLimits(plan, weights) {
  const totalWalkMinutes = (plan.walkSeconds ?? 0) / 60;
  if (totalWalkMinutes > weights.maxTotalWalkMinutes) return true;

  return (plan.legs ?? []).some(
    (leg) => leg.mode === 'walk' && leg.seconds / 60 > weights.maxWalkMinutesPerLeg,
  );
}

export const COST_CONSTANTS = {
  WALKING_PREFERENCES,
  BUDGET_PREFERENCES,
  WAIT_PENALTY,
  SCENIC_RELIEF,
  MIN_WALK_AVERSION,
  TAXI_DISCOURAGED_MULTIPLIER,
  TAXI_MODES,
};
