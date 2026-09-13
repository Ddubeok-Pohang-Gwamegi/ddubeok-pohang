/**
 * 경로 탐색.
 *
 * 2단계로 나뉜다:
 *   1) planCandidates — 순수·동기. 실시간 정보 없이 후보를 만들고,
 *      "어느 정류장의 실시간 도착정보가 필요한지"를 알려준다.
 *   2) 호출자가 그 정류장들만 조회한다 (검색당 8회 이하).
 *   3) refineWithRealtime — 같은 구조를 실시간 정보로 다시 계산한다.
 *
 * 이렇게 나눠야 코어가 fetch를 몰라도 되고, 네트워크 호출이 알려진 집합으로 묶인다.
 */

import { SEARCH_LIMITS, TAXI_BRIDGE_WAIT_THRESHOLD_SECONDS } from './config.js';
import { generalizedCost } from './cost.js';
import { haversineMeters, resolveWalkingSegment } from './geo.js';
import { findStopsNear, patternsThroughStop, stopsForSpot } from './graph.js';
import { materializePlan, planSignature } from './plan.js';

/** 출발지/도착지의 인근 정류장. 관광지면 사전계산값을 쓴다. */
function accessStops(graph, place, {
  walkSpeed, limit, radiusMeters,
}) {
  // 후보 집합은 기존 방식으로 고정한다. OSM은 materialize 단계에서 거리 보정과
  // blocked 제거에만 쓴다. 여기서 OSM 거리로 반경을 자르면 기존 버스 후보가
  // 통째로 사라져 장거리 도보만 남을 수 있다.
  if (place.spotId) {
    const precomputed = stopsForSpot(graph, place.spotId, { metersPerMinute: walkSpeed });
    if (precomputed && precomputed.length > 0) return precomputed.slice(0, limit);
  }
  return findStopsNear(graph, place, {
    radiusMeters,
    limit,
    metersPerMinute: walkSpeed,
  });
}

/**
 * 한 패턴 위에서 승차 지점 이후의 모든 하차 후보를 평가한다.
 *
 * ★ 실패사례 3의 해결책 ★
 *
 * "1시간 통승 대신 중간에 내려서 10분 걸으면 30분"이라는 경로는, 목적지에서 가장 가깝지
 * '않은' 정류장을 평가해야만 발견된다. 최근접 정류장만 보는 최적화를 하면 이 기능이 통째로
 * 사라진다.
 *
 * ⚠️ 조기 종료(pruning)를 넣지 말 것.
 *
 * "목적지에서 멀어지기 시작하면 그만 본다"는 최적화를 넣었다가 버그를 만들었다.
 * 우회 노선은 목적지에서 잠깐 멀어졌다가 다시 가까워진다 — 남쪽으로 우회했다가 죽도시장으로
 * 돌아오는 105번이 정확히 그렇다. 멀어지는 구간에서 스캔을 끊으면 정작 목적지 정류장을
 * 못 보고, 배차 12분짜리 노선 대신 45분짜리를 추천하게 된다.
 *
 * 전수 스캔 비용은 무시할 만하다. 정류장 하나당 haversine 한 번이고, 전체 탐색은
 * evalBudget으로 이미 막혀 있다.
 */
function collectAlightCandidates(
  graph,
  pattern,
  boardSeq,
  destination,
  budget,
  _pedestrianResolver = null,
) {
  const candidates = [];

  for (let seq = boardSeq + 1; seq < pattern.stopIdx.length; seq += 1) {
    if (budget.spent >= budget.limit) break;
    budget.spent += 1;

    const stop = graph.stops[pattern.stopIdx[seq]];
    if (!stop) continue;

    if (haversineMeters(stop, destination) <= SEARCH_LIMITS.egressRadiusMetersHard) {
      // 후보 발견 반경은 기존 계산을 유지하고 실제 OSM 거리는 materialize에서 반영한다.
      const walking = resolveWalkingSegment(stop, destination);
      if (walking.usable && walking.meters <= SEARCH_LIMITS.egressRadiusMetersHard) {
        candidates.push({ seq, stop, egressMeters: walking.meters });
      }
    }
  }

  return candidates;
}

/** 구조를 만들어 실제 경로로 변환하고, 성립하면 목록에 넣는다. */
function tryStructure(structure, ctx, out) {
  const plan = materializePlan(structure, ctx);
  if (plan) out.push(plan);
  return plan;
}

/**
 * 후보 경로들을 생성한다. 순수 함수이며 네트워크를 쓰지 않는다.
 *
 * @param {object} params
 * @param {object} params.origin      {lat, lng, name?, spotId?}
 * @param {object} params.destination {lat, lng, name?, spotId?}
 * @param {number} params.departAtSeconds 자정 기준 출발 시각(초)
 * @param {object} params.graph hydrateGraph 결과
 * @param {object} params.weights buildWeights 결과
 * @param {number} params.walkSpeed m/분
 * @param {object} [params.calibration]
 * @param {object} [params.arrivalsByStopId] 있으면 실시간을 반영해 계산한다
 * @param {Function} [params.scenicScoreFor]
 * @param {Function} [params.pedestrianResolver] allowed/unknown/blocked 보행 판정 함수
 * @returns {{plans, realtimeStopIds, diagnostics}}
 */
export function planCandidates({
  origin,
  destination,
  departAtSeconds,
  graph,
  weights,
  walkSpeed,
  calibration = null,
  arrivalsByStopId = null,
  scenicScoreFor = () => 0,
  pedestrianResolver = null,
  at = new Date(),
  _allowOriginRescue = true,
}) {
  const ctx = {
    graph,
    departAtSeconds,
    walkSpeed,
    calibration,
    arrivalsByStopId,
    scenicScoreFor,
    pedestrianResolver,
    at,
  };
  const budget = { spent: 0, limit: SEARCH_LIMITS.evalBudget };
  const plans = [];
  const diagnostics = { directCandidates: 0, transferCandidates: 0, budgetExhausted: false };

  // --- 1. 도보 전용. 항상 계산하고 항상 남긴다 (비교 기준선). -----------------
  tryStructure(
    { kind: 'walk', steps: [{ type: 'walk', from: origin, to: destination, label: '목적지까지 도보' }] },
    ctx,
    plans,
  );

  // --- 2. 택시 전용. 비허용이면 후보 자체를 만들지 않는다. ------------------
  if (weights.taxiMode !== 'blocked') {
    tryStructure(
      { kind: 'taxi', steps: [{ type: 'taxi', from: origin, to: destination, label: '택시로 이동' }] },
      ctx,
      plans,
    );
  }

  // --- 3. 접근/이탈 정류장 --------------------------------------------------
  const originStops = accessStops(graph, origin, {
    walkSpeed,
    limit: SEARCH_LIMITS.originStops,
    radiusMeters: SEARCH_LIMITS.accessRadiusMeters,
    pedestrianResolver,
  });

  if (originStops.length === 0) {
    // 출발지 주변에 정류장이 아예 없다. 도보·택시만 가능하다.
    diagnostics.noOriginStops = true;
    return { plans, realtimeStopIds: [], diagnostics };
  }

  // --- 4. 직통 ------------------------------------------------------------
  const directByPattern = new Map();

  for (const access of originStops) {
    for (const entry of patternsThroughStop(graph, access.stopIndex)) {
      if (budget.spent >= budget.limit) break;

      const pattern = graph.routes[entry.routeIndex]?.patterns?.[entry.patternIndex];
      if (!pattern) continue;

      const alights = collectAlightCandidates(
        graph, pattern, entry.seq, destination, budget, pedestrianResolver,
      );
      diagnostics.directCandidates += alights.length;

      for (const alight of alights) {
        const structure = {
          kind: 'transit',
          steps: [
            { type: 'walk', from: origin, to: access.stop, label: `${access.stop.name} 정류장까지` },
            {
              type: 'bus',
              routeIndex: entry.routeIndex,
              patternIndex: entry.patternIndex,
              boardSeq: entry.seq,
              alightSeq: alight.seq,
            },
            { type: 'walk', from: alight.stop, to: destination, label: '목적지까지' },
          ],
        };
        const plan = materializePlan(structure, ctx);
        if (!plan) continue;

        // 패턴당 상위 N개만 남긴다. 같은 노선에서 조금씩 다른 경로가 카드를 다 먹지 않게.
        const key = `${entry.routeIndex}:${entry.patternIndex}`;
        const bucket = directByPattern.get(key) ?? [];
        bucket.push({ plan, cost: generalizedCost(plan, weights) });
        directByPattern.set(key, bucket);
      }
    }
  }

  directByPattern.forEach((bucket) => {
    bucket
      .sort((a, b) => a.cost - b.cost)
      .slice(0, SEARCH_LIMITS.plansPerPattern)
      .forEach(({ plan }) => plans.push(plan));
  });

  // --- 5. 1회 환승 ---------------------------------------------------------
  const bestDirect = plans
    .filter((plan) => plan.kind === 'transit')
    .reduce((best, plan) => (best === null || plan.arriveAt < best.arriveAt ? plan : best), null);

  collectTransferPlans({
    graph, origin, destination, originStops, ctx, budget, plans, diagnostics, bestDirect,
  });

  // --- 6. 택시 브리지 ------------------------------------------------------
  // 접근/이탈 도보가 과하거나 대기가 긴 경우에만 검토한다.
  if (weights.taxiMode !== 'blocked') {
    collectTaxiBridgePlans({
      graph, origin, destination, originStops, ctx, weights, plans, walkSpeed,
    });
  }

  diagnostics.budgetExhausted = budget.spent >= budget.limit;
  diagnostics.evaluated = budget.spent;

  // 실시간 조회가 필요한 정류장 = 각 경로의 첫 버스 승차 정류장.
  const realtimeStopIds = [...new Set(
    plans
      .map((plan) => plan.legs.find((leg) => leg.mode === 'bus')?.boardStop?.stopId)
      .filter(Boolean),
  )];

  // 관광지는 빌드 시 저장한 가까운 정류장 후보를 우선 사용한다. 다만 가까운
  // 정류장들이 같은 지역 노선/방향으로만 채워져 버스 경로를 하나도 만들지
  // 못한 경우에는, 그때만 현재 정적 그래프에서 주변 8개를 다시 찾아 구조한다.
  //
  // 정상 검색까지 항상 후보를 넓히면 추천 결과가 불필요하게 바뀌고 탐색 예산을
  // 더 자주 소진한다. 이 2차 탐색은 외부 API를 호출하지 않으며, 같은 코어를 쓰는
  // 목록·상세·URL 새로고침에서 동일하게 적용된다.
  const hasTransitPlan = plans.some((plan) => plan.kind === 'transit');
  const hasPrecomputedOriginStops = Boolean(origin?.spotId && graph.spotStops.has(origin.spotId));
  if (_allowOriginRescue && !hasTransitPlan && hasPrecomputedOriginStops) {
    const rescued = planCandidates({
      origin: { ...origin, spotId: undefined },
      destination,
      departAtSeconds,
      graph,
      weights,
      walkSpeed,
      calibration,
      arrivalsByStopId,
      scenicScoreFor,
      pedestrianResolver,
      at,
      _allowOriginRescue: false,
    });
    if (rescued.plans.some((plan) => plan.kind === 'transit')) {
      return {
        ...rescued,
        diagnostics: {
          ...rescued.diagnostics,
          originRescue: true,
          initialEvaluated: diagnostics.evaluated,
          rescueEvaluated: rescued.diagnostics.evaluated,
          evaluated: (diagnostics.evaluated ?? 0) + (rescued.diagnostics.evaluated ?? 0),
          budgetExhausted: diagnostics.budgetExhausted || rescued.diagnostics.budgetExhausted,
        },
      };
    }
  }

  return { plans, realtimeStopIds, diagnostics };
}

/** 1회 환승 경로. 직통이 없거나 나쁠 때 특히 중요하다. */
function collectTransferPlans({
  graph, origin, destination, originStops, ctx, budget, plans, diagnostics, bestDirect,
}) {
  const maxFirstRideSeconds = SEARCH_LIMITS.maxTransferInVehicleMinutes * 60;
  const intermediates = [];

  for (const access of originStops) {
    for (const entry of patternsThroughStop(graph, access.stopIndex)) {
      const pattern = graph.routes[entry.routeIndex]?.patterns?.[entry.patternIndex];
      if (!pattern) continue;

      for (let seq = entry.seq + 1; seq < pattern.stopIdx.length; seq += 1) {
        if (budget.spent >= budget.limit) return;
        budget.spent += 1;

        const stop = graph.stops[pattern.stopIdx[seq]];
        if (!stop) continue;

        // 1차 승차가 너무 길면 환승 후보로 부적절하다.
        const meters = (pattern.cumMeters[seq] ?? 0) - (pattern.cumMeters[entry.seq] ?? 0);
        if (meters / 8 > maxFirstRideSeconds) break; // 대략 시속 29km 기준 상한

        // 목적지에 가까워지는 방향이어야 의미가 있다.
        const gain = haversineMeters(access.stop, destination) - haversineMeters(stop, destination);
        if (gain <= 0) continue;

        intermediates.push({ access, entry, seq, stop, gain });
      }
    }
  }

  intermediates
    .sort((a, b) => b.gain - a.gain)
    .slice(0, SEARCH_LIMITS.transferStops)
    .forEach(({ access, entry, seq, stop }) => {
      if (budget.spent >= budget.limit) return;

      const nearby = findStopsNear(graph, stop, {
        radiusMeters: SEARCH_LIMITS.transferWalkMetersMax,
        limit: 4,
        metersPerMinute: ctx.walkSpeed,
      });

      for (const transfer of nearby) {
        for (const second of patternsThroughStop(graph, transfer.stopIndex)) {
          if (budget.spent >= budget.limit) return;
          // 같은 패턴으로 갈아타는 건 의미가 없다.
          if (second.routeIndex === entry.routeIndex && second.patternIndex === entry.patternIndex) {
            continue;
          }

          const pattern2 = graph.routes[second.routeIndex]?.patterns?.[second.patternIndex];
          if (!pattern2) continue;

          const alights = collectAlightCandidates(
            graph, pattern2, second.seq, destination, budget, ctx.pedestrianResolver,
          )
            .sort((left, right) => left.egressMeters - right.egressMeters);
          diagnostics.transferCandidates += alights.length;

          for (const alight of alights.slice(0, 2)) {
            const steps = [
              { type: 'walk', from: origin, to: access.stop, label: `${access.stop.name} 정류장까지` },
              {
                type: 'bus',
                routeIndex: entry.routeIndex,
                patternIndex: entry.patternIndex,
                boardSeq: entry.seq,
                alightSeq: seq,
              },
            ];
            // 같은 정류장이 아니면 환승 도보를 넣는다.
            if (transfer.stopIndex !== stop.index) {
              steps.push({ type: 'walk', from: stop, to: transfer.stop, label: '환승 정류장까지' });
            }
            steps.push({
              type: 'bus',
              routeIndex: second.routeIndex,
              patternIndex: second.patternIndex,
              boardSeq: second.seq,
              alightSeq: alight.seq,
            });
            steps.push({ type: 'walk', from: alight.stop, to: destination, label: '목적지까지' });

            const plan = materializePlan({ kind: 'transit', steps }, ctx);
            if (!plan) continue;
            // 직통보다 나쁜 환승은 볼 이유가 없다.
            if (bestDirect && plan.arriveAt >= bestDirect.arriveAt) continue;
            // 걷기 선호 상한은 후보를 없애는 조건이 아니라 최종 추천 조건이다.
            // 여기서 삭제하면 "최소 걷기"일수록 이용 가능한 환승 버스가 사라져
            // 오히려 전 구간 도보만 남을 수 있다.
            plans.push(plan);
          }
        }
      }
    });
}

/**
 * 택시를 "다리"로만 쓰는 경로.
 *
 * 호미곶·내연산처럼 버스는 있는데 마지막 3km가 없는 목적지의 정직한 답이다.
 * 전구간 택시는 비싸고, 전구간 버스는 불가능하거나 두 시간 걸린다.
 */
function collectTaxiBridgePlans({
  graph, origin, destination, originStops, ctx, weights, plans, walkSpeed,
}) {
  const maxWalkSeconds = weights.maxWalkMinutesPerLeg * 60;

  const needsBridge = plans.some((plan) => {
    if (plan.kind !== 'transit') return false;
    const longWalk = plan.legs.some((leg) => leg.mode === 'walk' && leg.seconds > maxWalkSeconds);
    return longWalk || plan.waitSeconds > TAXI_BRIDGE_WAIT_THRESHOLD_SECONDS;
  });
  // 버스 경로가 아예 없는 것도 브리지가 필요한 상황이다.
  const noTransit = !plans.some((plan) => plan.kind === 'transit');
  if (!needsBridge && !noTransit) return;

  // 마지막 구간 택시: 버스로 최대한 가까이 간 뒤 택시.
  const lastMile = plans
    .filter((plan) => plan.kind === 'transit')
    .map((plan) => {
      const lastBus = [...plan.legs].reverse().find((leg) => leg.mode === 'bus');
      return lastBus ? { plan, alightStop: lastBus.alightStop } : null;
    })
    .filter(Boolean)
    .sort((a, b) => haversineMeters(a.alightStop, destination) - haversineMeters(b.alightStop, destination))
    .slice(0, 4);

  lastMile.forEach(({ plan }) => {
    const steps = [];
    for (const leg of plan.legs) {
      if (leg.mode === 'walk' && leg.to === destination) break;
      if (leg.mode === 'wait') continue;
      if (leg.mode === 'bus') {
        steps.push({
          type: 'bus',
          routeIndex: leg.routeIndex,
          patternIndex: leg.patternIndex,
          boardSeq: leg.boardSeq,
          alightSeq: leg.alightSeq,
        });
      } else if (leg.mode === 'walk') {
        steps.push({ type: 'walk', from: leg.from, to: leg.to, label: leg.label });
      }
    }
    const lastBus = [...plan.legs].reverse().find((leg) => leg.mode === 'bus');
    if (!lastBus) return;
    steps.push({ type: 'taxi', from: lastBus.alightStop, to: destination, label: '목적지까지 택시' });

    tryStructure({ kind: 'transit+taxi', steps }, ctx, plans);
  });

  // 첫 구간 택시: 연결이 좋은 정류장까지 택시로 간 뒤 버스.
  // 노선이 많고 배차가 짧은 정류장을 고른다.
  const hubs = graph.stops
    .filter((stop) => {
      const distance = haversineMeters(origin, stop);
      return distance > 400 && distance < 4000 && graph.stopRoutes.has(stop.index);
    })
    .map((stop) => {
      const patterns = patternsThroughStop(graph, stop.index);
      const headways = patterns
        .map((entry) => graph.routes[entry.routeIndex]?.intervalMinutes)
        .filter((value) => Number.isFinite(value));
      const bestHeadway = headways.length > 0 ? Math.min(...headways) : 60;
      return { stop, score: patterns.length / bestHeadway, gain: haversineMeters(origin, destination) - haversineMeters(stop, destination) };
    })
    .filter((entry) => entry.gain > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  hubs.forEach(({ stop }) => {
    for (const entry of patternsThroughStop(graph, stop.index)) {
      const pattern = graph.routes[entry.routeIndex]?.patterns?.[entry.patternIndex];
      if (!pattern) continue;
      const alights = collectAlightCandidates(
        graph,
        pattern,
        entry.seq,
        destination,
        { spent: 0, limit: 200 },
        ctx.pedestrianResolver,
      );
      const best = alights.sort((a, b) => a.egressMeters - b.egressMeters)[0];
      if (!best) continue;

      tryStructure({
        kind: 'transit+taxi',
        steps: [
          { type: 'taxi', from: origin, to: stop, label: `${stop.name} 정류장까지 택시` },
          {
            type: 'bus',
            routeIndex: entry.routeIndex,
            patternIndex: entry.patternIndex,
            boardSeq: entry.seq,
            alightSeq: best.seq,
          },
          { type: 'walk', from: best.stop, to: destination, label: '목적지까지' },
        ],
      }, ctx, plans);
      break; // 정류장당 하나면 충분하다.
    }
  });

  void originStops;
  void walkSpeed;
}

/**
 * 실시간 도착정보를 반영해 같은 구조를 다시 계산한다.
 *
 * 구조(어느 정류장·어느 노선)는 그대로 두고 시간만 다시 매긴다.
 * 실시간 정보가 들어오면 "탈 수 있는 줄 알았던 버스"가 탈 수 없게 되거나 그 반대가 된다.
 */
export function refineWithRealtime(plans, arrivalsByStopId, ctx) {
  const refined = [];

  for (const plan of plans) {
    // 버스가 없는 경로는 실시간과 무관하다.
    if (!plan.legs.some((leg) => leg.mode === 'bus')) {
      refined.push(plan);
      continue;
    }

    const steps = [];
    for (const leg of plan.legs) {
      if (leg.mode === 'wait') continue;
      if (leg.mode === 'bus') {
        steps.push({
          type: 'bus',
          routeIndex: leg.routeIndex,
          patternIndex: leg.patternIndex,
          boardSeq: leg.boardSeq,
          alightSeq: leg.alightSeq,
        });
      } else {
        steps.push({ type: leg.mode, from: leg.from, to: leg.to, label: leg.label });
      }
    }

    const updated = materializePlan({ kind: plan.kind, steps }, { ...ctx, arrivalsByStopId });
    // 실시간을 반영했더니 성립하지 않으면(막차 종료 등) 그 경로는 버린다.
    if (updated) refined.push(updated);
  }

  return refined;
}

/** 서명이 같은 경로 중 가장 빨리 도착하는 하나만 남긴다. */
export function dedupePlans(plans) {
  const best = new Map();
  plans.forEach((plan) => {
    const signature = planSignature(plan);
    const existing = best.get(signature);
    if (!existing || plan.arriveAt < existing.arriveAt) best.set(signature, plan);
  });
  return [...best.values()];
}
