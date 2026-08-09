/**
 * 다목적 최적화: "최선" 하나가 아니라 서로 다른 장점을 가진 경로들을 남긴다.
 *
 * 시간·돈·걷기는 사람마다 중요도가 다르다. 하나의 점수로 줄 세워 1등만 보여주면
 * "나는 좀 걸어도 싼 게 좋은데"라는 사용자의 선택지를 지워버리게 된다.
 *
 * Pareto 최적이란 "다른 어떤 경로도 모든 면에서 이걸 이기지 못하는" 상태다.
 * 그런 경로들만 남기면 각각이 어떤 기준에서는 최선이 된다.
 */

import { PARETO_EPSILON } from './config.js';

/**
 * 목적함수들. 전부 "작을수록 좋다"로 통일한다.
 */
function objectives(plan) {
  return {
    arrival: plan.arriveAt,
    fare: plan.fareKrw,
    walk: plan.walkSeconds,
    transfers: plan.transfers,
  };
}

/**
 * a가 b를 지배하는가?
 *
 * epsilon은 "얼마나 나빠도 봐줄 것인가"에만 쓴다. 개선 여부는 원값으로 판정한다.
 *
 * 여기를 헷갈리기 쉽다. 개선 판정에도 epsilon을 요구하면(즉 "epsilon보다 더 나아야 한다"),
 * 1분 빠르고 100원 비싼 두 경로는 서로 지배하지 못해 둘 다 살아남는다 —
 * 근사 중복을 없애려던 목적과 정반대가 된다.
 *
 * 그래서 조건은:
 *   - 모든 항목에서 epsilon 안쪽으로 나쁘지 않고
 *   - 최소 한 항목에서 (원값 기준) 실제로 낫다
 */
function dominates(a, b, epsilon) {
  const oa = objectives(a);
  const ob = objectives(b);

  const noWorse = oa.arrival <= ob.arrival + epsilon.arrivalSeconds
    && oa.fare <= ob.fare + epsilon.fareKrw
    && oa.walk <= ob.walk + epsilon.walkSeconds
    && oa.transfers <= ob.transfers;

  if (!noWorse) return false;

  return oa.arrival < ob.arrival
    || oa.fare < ob.fare
    || oa.walk < ob.walk
    || oa.transfers < ob.transfers;
}

/** 사전식 정렬 기준. 상호 지배를 끊기 위한 결정론적 순서를 만든다. */
function rankKey(plan) {
  const o = objectives(plan);
  return [o.arrival, o.fare, o.walk, o.transfers];
}

function compareRank(a, b) {
  const ka = rankKey(a);
  const kb = rankKey(b);
  for (let i = 0; i < ka.length; i += 1) {
    if (ka[i] !== kb[i]) return ka[i] - kb[i];
  }
  return 0;
}

/**
 * Pareto 최적 경로만 남긴다.
 *
 * epsilon을 쓰면 A가 B를, B가 A를 동시에 지배하는 상황이 생길 수 있다
 * (서로 조금씩 낫고 둘 다 허용오차 안). 단순 filter로 처리하면 둘 다 사라진다.
 * 그래서 먼저 정렬해두고 "앞선 경로만 뒤의 경로를 지배할 수 있다"는 규칙을 둔다.
 *
 * @param {Array} plans
 * @param {object} [options.epsilon]
 * @param {Array} [options.alwaysKeep] 지배당해도 반드시 남길 경로 (도보·택시 기준선)
 */
export function paretoFront(plans, { epsilon = PARETO_EPSILON, alwaysKeep = [] } = {}) {
  const keepSet = new Set(alwaysKeep);
  const ordered = [...plans].sort(compareRank);
  const survivors = [];

  ordered.forEach((candidate) => {
    if (keepSet.has(candidate)) {
      survivors.push(candidate);
      return;
    }
    const dominated = survivors.some((kept) => dominates(kept, candidate, epsilon));
    if (!dominated) survivors.push(candidate);
  });

  // 입력 순서를 보존해 호출자가 예상치 못한 재정렬을 겪지 않게 한다.
  const survivorSet = new Set(survivors);
  return plans.filter((plan) => survivorSet.has(plan));
}

export { dominates, objectives };
