/**
 * TAGO 노선 정차순서를 상행/하행 패턴으로 분리한다.
 *
 * getRouteAcctoThrghSttnList는 상행과 하행 정류장을 한 배열에 섞어 반환한다.
 * 이걸 분리하지 못하면 "종점을 관통해서 반대편으로 계속 가는" 가짜 경로가 만들어진다.
 * 그래서 분리에 실패한 노선은 routable: false로 표시해 라우터가 아예 제외한다.
 * 가짜 버스를 보여주느니 버스를 안 보여주는 게 낫다.
 *
 * 순수 모듈이다. 빌드 스크립트와 테스트 스크립트가 함께 import한다.
 */

import { haversineMeters } from '../../src/lib/routing/geo.js';

/** 반대편 노선(맞은편 정류장)으로 볼 최대 거리. 왕복 2차선 도로의 양쪽 정류장 간격. */
const MIRROR_DISTANCE_METERS = 80;

/** 접힘점으로 인정하기 위해 연속으로 미러링되어야 하는 정류장 수. */
const MIRROR_RUN_LENGTH = 5;

/** 중복 order 방식으로 판정하기 위한 최소 중복 비율. */
const DUPLICATE_ORDER_RATIO = 0.3;

function sortByOrder(stops) {
  return [...stops].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

function hasValidCoordinates(stop) {
  return Number.isFinite(stop?.lat) && Number.isFinite(stop?.lng);
}

/**
 * 1단계: updowncd(direction) 필드로 분리.
 * TAGO가 이 필드를 주면 추측할 필요가 없다.
 */
function splitByDirectionField(stops) {
  const directions = new Set(
    stops.map((stop) => stop.direction).filter((value) => value !== null && value !== undefined),
  );
  // 전부 null이면 이 방법을 쓸 수 없다.
  if (directions.size === 0) return null;
  // 일부만 있으면 신뢰할 수 없다.
  if (stops.some((stop) => stop.direction === null || stop.direction === undefined)) return null;

  const ordered = sortByOrder(stops);
  const hasUniqueOrders = new Set(ordered.map((stop) => stop.order)).size === ordered.length;

  // TAGO가 전체 운행 순서를 1..N으로 주고 방향 전환 지점만 표시하는 노선은
  // 다음 방향의 첫 정류장이 이전 방향의 실제 종점이다. 두 패턴이 그 경계 정류장을
  // 공유해야 방향 전환 직전 승객이 종점까지 갈 수 있다.
  if (hasUniqueOrders) {
    const runs = [];
    ordered.forEach((stop) => {
      const current = runs[runs.length - 1];
      if (!current || current.direction !== stop.direction) {
        runs.push({ direction: stop.direction, stops: [stop] });
      } else {
        current.stops.push(stop);
      }
    });

    if (runs.length === directions.size && runs.every((run) => run.stops.length >= 2)) {
      return runs.map((run, index) => {
        const nextBoundary = runs[index + 1]?.stops[0];
        return {
          direction: run.direction,
          stops: nextBoundary ? [...run.stops, nextBoundary] : run.stops,
          confidence: 'high',
          routable: true,
        };
      });
    }
  }

  const groups = [...directions].sort().map((direction) => ({
    direction,
    stops: sortByOrder(stops.filter((stop) => stop.direction === direction)),
  }));

  // 한쪽 방향만 있는 경우는 순환노선이거나 단방향 노선이다. 그대로 인정한다.
  return groups
    .filter((group) => group.stops.length >= 2)
    .map((group) => ({ ...group, confidence: 'high', routable: true }));
}

/**
 * 2단계-A: 중복 order 탐지.
 * 상·하행이 각자 1..N으로 독립 번호를 매기고 교차 반환된 경우,
 * 같은 order 값이 정확히 두 번씩 나타난다.
 */
function splitByDuplicateOrder(stops) {
  const counts = new Map();
  stops.forEach((stop) => {
    counts.set(stop.order, (counts.get(stop.order) ?? 0) + 1);
  });

  const duplicated = [...counts.values()].filter((count) => count === 2).length;
  if (duplicated / counts.size < DUPLICATE_ORDER_RATIO) return null;

  // order별로 묶고, 각 그룹의 첫 번째를 A패턴, 두 번째를 B패턴에 넣되
  // 직전 정류장과 가까운 쪽을 이어붙여 두 갈래를 유지한다.
  const orders = [...counts.keys()].sort((a, b) => a - b);
  const byOrder = new Map(orders.map((order) => [order, stops.filter((s) => s.order === order)]));

  const patternA = [];
  const patternB = [];
  orders.forEach((order) => {
    const candidates = byOrder.get(order);
    if (candidates.length === 1) {
      // 한쪽에만 있는 정류장. 가까운 갈래에 붙인다.
      const target = nearestPattern(candidates[0], patternA, patternB);
      target.push(candidates[0]);
      return;
    }
    const [first, second] = candidates;
    // 직전 정류장 기준으로 어느 쪽에 이어지는지 판단한다.
    const lastA = patternA[patternA.length - 1];
    const lastB = patternB[patternB.length - 1];
    if (!lastA || !lastB) {
      patternA.push(first);
      patternB.push(second);
      return;
    }
    const straight = haversineMeters(lastA, first) + haversineMeters(lastB, second);
    const crossed = haversineMeters(lastA, second) + haversineMeters(lastB, first);
    if (straight <= crossed) {
      patternA.push(first);
      patternB.push(second);
    } else {
      patternA.push(second);
      patternB.push(first);
    }
  });

  if (patternA.length < 2 || patternB.length < 2) return null;

  return [
    { direction: 0, stops: patternA, confidence: 'medium', routable: true },
    { direction: 1, stops: patternB, confidence: 'medium', routable: true },
  ];
}

function nearestPattern(stop, patternA, patternB) {
  const lastA = patternA[patternA.length - 1];
  const lastB = patternB[patternB.length - 1];
  if (!lastA) return patternA;
  if (!lastB) return patternB;
  return haversineMeters(lastA, stop) <= haversineMeters(lastB, stop) ? patternA : patternB;
}

/**
 * 2단계-B: 접힘점 탐지.
 * 상·하행이 1..N 단일 번호로 이어져 있는 경우, 종점을 지나 되돌아오는 지점에서
 * 앞쪽 정류장의 "맞은편"에 해당하는 정류장이 연속으로 나타난다.
 */
function splitByFoldPoint(stops) {
  const ordered = sortByOrder(stops);
  const total = ordered.length;
  if (total < 2 * MIRROR_RUN_LENGTH) return null;

  const minSeparation = Math.floor(total / 4);
  const mirrored = ordered.map((stop, index) => {
    if (index < minSeparation || !hasValidCoordinates(stop)) return false;
    for (let j = 0; j <= index - minSeparation; j += 1) {
      if (!hasValidCoordinates(ordered[j])) continue;
      if (haversineMeters(stop, ordered[j]) < MIRROR_DISTANCE_METERS) return true;
    }
    return false;
  });

  // 미러링이 MIRROR_RUN_LENGTH개 연속으로 시작되는 첫 지점이 접힘점이다.
  let foldIndex = -1;
  for (let i = 0; i + MIRROR_RUN_LENGTH <= total; i += 1) {
    if (mirrored.slice(i, i + MIRROR_RUN_LENGTH).every(Boolean)) {
      foldIndex = i;
      break;
    }
  }

  if (foldIndex < 2 || total - foldIndex < 2) return null;

  return [
    { direction: 0, stops: ordered.slice(0, foldIndex), confidence: 'medium', routable: true },
    { direction: 1, stops: ordered.slice(foldIndex), confidence: 'medium', routable: true },
  ];
}

/**
 * 노선 정차순서를 패턴으로 분리한다.
 *
 * @param {Array} stops getBusRouteStops의 stops 배열
 * @param {object} [options]
 * @param {number} [options.splitAtOrder] 수동 보정값. 이 order 이상을 하행으로 분리한다.
 * @returns {Array<{direction, stops, confidence, routable}>}
 */
export function splitPatterns(stops, { splitAtOrder = null } = {}) {
  const usable = (stops ?? []).filter((stop) => stop?.stopId && Number.isFinite(stop.order));
  if (usable.length < 2) return [];

  // 수동 보정이 있으면 무조건 우선한다.
  if (Number.isFinite(splitAtOrder)) {
    const ordered = sortByOrder(usable);
    const head = ordered.filter((stop) => stop.order < splitAtOrder);
    const tail = ordered.filter((stop) => stop.order >= splitAtOrder);
    if (head.length >= 2 && tail.length >= 2) {
      return [
        { direction: 0, stops: [...head, tail[0]], confidence: 'high', routable: true },
        { direction: 1, stops: tail, confidence: 'high', routable: true },
      ];
    }
  }

  const byField = splitByDirectionField(usable);
  if (byField && byField.length > 0) return byField;

  const byDuplicate = splitByDuplicateOrder(usable);
  if (byDuplicate) return byDuplicate;

  const byFold = splitByFoldPoint(usable);
  if (byFold) return byFold;

  // 3단계: 포기. 라우팅에서 제외하되 표시용으로는 남긴다.
  return [
    {
      direction: 0,
      stops: sortByOrder(usable),
      confidence: 'low',
      routable: false,
    },
  ];
}

export const SPLIT_CONSTANTS = {
  MIRROR_DISTANCE_METERS,
  MIRROR_RUN_LENGTH,
  DUPLICATE_ORDER_RATIO,
};
