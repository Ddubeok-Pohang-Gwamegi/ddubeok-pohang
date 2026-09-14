/**
 * 경로 구조(structure)를 시각이 붙은 경로(plan)로 변환한다.
 *
 * 구조와 시간을 분리한 이유:
 *   구조 = "어느 정류장에서 몇 번 버스를 타고 어디서 내리는가" — 실시간 정보와 무관하다.
 *   시간 = 구조 + 출발시각 + 실시간 도착정보 — 실시간 데이터가 들어오면 다시 계산해야 한다.
 *
 * 이렇게 나눠두면 실시간 정보를 받은 뒤 같은 구조로 다시 materialize만 하면 된다.
 * 시간 계산이 여기저기 흩어져 있으면 실시간 반영 시 어긋나기 시작한다.
 */

import { estimateRideSeconds, evaluateBoarding, nextDepartures } from './busTiming.js';
import { busFare, taxiFare } from './fare.js';
import { TAXI_DETOUR_FACTOR, TAXI_SPEED_KMH } from './config.js';
import { haversineMeters, resolveWalkingSegment, walkSeconds } from './geo.js';
import { getPattern, getRoute, patternCoordinates, rideSegment } from './graph.js';

const CONFIDENCE_RANK = { high: 3, medium: 2, low: 1 };

/** 여러 구간의 신뢰도 중 가장 낮은 것이 경로 전체의 신뢰도다. */
function rollupConfidence(values) {
  const ranks = values
    .filter(Boolean)
    .map((value) => CONFIDENCE_RANK[value] ?? 1);
  if (ranks.length === 0) return 'high';
  const lowest = Math.min(...ranks);
  return Object.keys(CONFIDENCE_RANK).find((key) => CONFIDENCE_RANK[key] === lowest) ?? 'low';
}

function pointOf(node) {
  return { lat: node.lat, lng: node.lng };
}

/**
 * 구조를 실제 시각이 붙은 경로로 만든다.
 *
 * @param {object} structure
 * @param {string} structure.kind 'transit' | 'walk' | 'taxi' | 'transit+taxi'
 * @param {Array}  structure.steps [{type:'walk'|'bus'|'taxi', ...}]
 * @param {object} ctx
 * @param {object} ctx.graph
 * @param {number} ctx.departAtSeconds 자정 기준 출발 시각(초)
 * @param {number} ctx.walkSpeed m/분
 * @param {object} [ctx.arrivalsByStopId] { [stopId]: arrivals[] } 실시간 도착정보
 * @param {object} [ctx.calibration] routeType별 실측 속도
 * @param {Function} [ctx.scenicScoreFor] (from, to) => 0..1
 * @param {Function} [ctx.pedestrianResolver] OSM 보행 경로 판정 함수
 * @param {Date} [ctx.at] 승차 시각 (택시 심야할증 판정용)
 * @returns {object|null} 성립하지 않는 경로면 null
 */
export function materializePlan(structure, ctx) {
  const {
    graph,
    departAtSeconds,
    walkSpeed,
    arrivalsByStopId = null,
    calibration = null,
    scenicScoreFor = () => 0,
    at = new Date(),
    realtimeBaseSeconds = departAtSeconds,
    pedestrianResolver = null,
  } = ctx;

  const legs = [];
  const transferGaps = [];
  const transferRouteNumbers = [];
  const transferRouteTypes = [];
  let clock = departAtSeconds;
  let busLegCount = 0;
  let lastAlightSeconds = null;

  for (const step of structure.steps) {
    if (step.type === 'walk') {
      const walking = resolveWalkingSegment(step.from, step.to, { pedestrianResolver });
      if (!walking.usable) return null;
      const meters = walking.meters;
      const seconds = Number.isFinite(walking.seconds) && walking.seconds >= 0
        ? walking.seconds
        : walkSeconds(meters, walkSpeed);
      const scenicScore = scenicScoreFor(step.from, step.to, walking.coordinates);
      legs.push({
        mode: 'walk',
        from: step.from,
        to: step.to,
        label: step.label ?? '',
        meters: Math.round(meters),
        seconds: Math.round(seconds),
        scenicScore,
        startAt: clock,
        endAt: clock + seconds,
        coordinates: walking.coordinates,
        distanceSource: walking.source,
        pedestrianStatus: walking.status,
        pedestrianReason: walking.reason,
      });
      clock += seconds;
      continue;
    }

    if (step.type === 'taxi') {
      const straight = haversineMeters(step.from, step.to);
      const meters = Math.round(straight * TAXI_DETOUR_FACTOR);
      const seconds = Math.round(meters / ((TAXI_SPEED_KMH * 1000) / 3600));
      legs.push({
        mode: 'taxi',
        from: step.from,
        to: step.to,
        label: step.label ?? '',
        meters,
        seconds,
        fareKrw: taxiFare(meters, { at }),
        startAt: clock,
        endAt: clock + seconds,
        coordinates: [[step.from.lat, step.from.lng], [step.to.lat, step.to.lng]],
      });
      clock += seconds;
      continue;
    }

    if (step.type !== 'bus') continue;

    // --- 버스 구간 ---------------------------------------------------------
    const route = getRoute(graph, step.routeIndex);
    const pattern = getPattern(graph, step.routeIndex, step.patternIndex);
    if (!route || !pattern) return null;

    const boardStop = graph.stops[pattern.stopIdx[step.boardSeq]];
    const alightStop = graph.stops[pattern.stopIdx[step.alightSeq]];
    if (!boardStop || !alightStop) return null;

    // 이 정류장·이 노선의 실시간 도착정보만 골라낸다.
    const arrivals = arrivalsByStopId?.[boardStop.stopId]?.filter(
      (arrival) => arrival.routeId === route.routeId,
    ) ?? null;

    const { departures, closed } = nextDepartures(clock, {
      arrivals,
      intervalMinutes: route.intervalMinutes,
      firstBusTime: route.firstBusTime,
      lastBusTime: route.lastBusTime,
      // arrivalSeconds는 검색 시점부터 남은 시간이다. 정류장까지 걸은 뒤 시각에 더하면
      // 실제보다 도착이 늦어져 이미 지나간 버스를 탈 수 있다고 오판한다.
      realtimeBaseSeconds,
    });

    if (closed) return null; // 운행 시간대 밖. 이 경로는 성립하지 않는다.

    const boarding = evaluateBoarding({ arriveAtStopSeconds: clock, departures });
    if (!boarding.feasible) return null;

    // ★ 대기 구간. missedCount가 "3분 뒤 차는 못 탑니다"의 근거가 된다.
    legs.push({
      mode: 'wait',
      stop: boardStop,
      routeNumber: route.routeNumber,
      seconds: Math.round(boarding.waitSeconds),
      missedCount: boarding.missedCount,
      source: boarding.source,
      confidence: boarding.confidence,
      startAt: clock,
      endAt: boarding.boardSeconds,
    });

    if (lastAlightSeconds !== null) {
      transferGaps.push(boarding.boardSeconds - lastAlightSeconds);
      transferRouteNumbers.push(String(route.routeNumber ?? '').trim());
      transferRouteTypes.push(route.routeType ?? '');
    }

    const segment = rideSegment(graph, step.routeIndex, step.patternIndex, step.boardSeq, step.alightSeq);
    if (!segment) return null;

    const ride = estimateRideSeconds({
      meters: segment.meters,
      stopCount: segment.stopCount,
      meanSpacingMeters: segment.meanSpacingMeters,
      routeType: route.routeType,
      calibration,
    });

    legs.push({
      mode: 'bus',
      routeIndex: step.routeIndex,
      patternIndex: step.patternIndex,
      routeId: route.routeId,
      routeNumber: route.routeNumber,
      routeType: route.routeType,
      boardStop,
      alightStop,
      boardSeq: step.boardSeq,
      alightSeq: step.alightSeq,
      stopCount: segment.stopCount,
      meters: Math.round(segment.meters),
      seconds: ride.seconds,
      speedKmh: ride.speedKmh,
      speedSource: ride.source,
      intervalMinutes: route.intervalMinutes,
      startAt: boarding.boardSeconds,
      endAt: boarding.boardSeconds + ride.seconds,
      coordinates: patternCoordinates(
        graph,
        step.routeIndex,
        step.patternIndex,
        step.boardSeq,
        step.alightSeq,
      ),
    });

    clock = boarding.boardSeconds + ride.seconds;
    lastAlightSeconds = clock;
    busLegCount += 1;
  }

  if (legs.length === 0) return null;

  return finalizePlan({ structure, legs, departAtSeconds, arriveAtSeconds: clock, busLegCount, transferGaps, transferRouteNumbers, transferRouteTypes });
}

/** 구간들로부터 경로 전체의 집계값을 계산한다. */
function finalizePlan({ structure, legs, departAtSeconds, arriveAtSeconds, busLegCount, transferGaps, transferRouteNumbers, transferRouteTypes }) {
  const sumBy = (mode, field) => legs
    .filter((leg) => leg.mode === mode)
    .reduce((sum, leg) => sum + (leg[field] ?? 0), 0);

  const walkSecondsTotal = sumBy('walk', 'seconds');
  const walkMetersTotal = sumBy('walk', 'meters');
  const waitSecondsTotal = sumBy('wait', 'seconds');
  const inVehicleSeconds = sumBy('bus', 'seconds') + sumBy('taxi', 'seconds');

  const busFareKrw = busFare(busLegCount, transferGaps, { transferRouteNumbers, transferRouteTypes });
  const taxiFareKrw = sumBy('taxi', 'fareKrw');

  // 경로 전체의 경관 점수는 도보 시간으로 가중평균한다.
  // 30분 예쁜 길 + 2분 밋밋한 길이 "절반만 예쁨"이 되면 안 된다.
  const walkLegs = legs.filter((leg) => leg.mode === 'walk' && leg.seconds > 0);
  const scenicScore = walkSecondsTotal > 0
    ? walkLegs.reduce((sum, leg) => sum + (leg.scenicScore ?? 0) * leg.seconds, 0) / walkSecondsTotal
    : 0;

  const confidence = rollupConfidence([
    ...legs.filter((leg) => leg.mode === 'wait').map((leg) => leg.confidence),
    // 보정되지 않은 속도 추정은 완전히 믿을 수 없다.
    ...legs.filter((leg) => leg.mode === 'bus').map(
      (leg) => (leg.speedSource === 'calibrated' ? 'high' : 'medium'),
    ),
  ]);

  return {
    kind: structure.kind,
    legs,
    departAt: departAtSeconds,
    arriveAt: arriveAtSeconds,
    totalSeconds: arriveAtSeconds - departAtSeconds,
    walkMeters: walkMetersTotal,
    walkSeconds: walkSecondsTotal,
    waitSeconds: waitSecondsTotal,
    inVehicleSeconds,
    transfers: Math.max(0, busLegCount - 1),
    busLegCount,
    busFareKrw,
    taxiFareKrw,
    fareKrw: busFareKrw + taxiFareKrw,
    scenicScore,
    confidence,
    labels: [],
  };
}

/**
 * 같은 경로인지 판정하기 위한 서명.
 * 승·하차 정류장이 같으면 사실상 같은 경로다.
 */
export function planSignature(plan) {
  const parts = [plan.kind];
  plan.legs.forEach((leg) => {
    if (leg.mode === 'bus') {
      parts.push(`b:${leg.routeId}:${leg.boardStop.stopId}:${leg.alightStop.stopId}`);
    } else if (leg.mode === 'taxi') {
      parts.push('t');
    }
  });
  return parts.join('|');
}

export { rollupConfidence, pointOf };
