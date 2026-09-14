/**
 * 정적 노선망 그래프의 조회 계층.
 *
 * 그래프 JSON은 용량을 줄이려고 위치 튜플로 저장되어 있다.
 * hydrateGraph가 이걸 한 번 객체로 펼치고 인덱스를 만든다. 이후 조회는 전부 O(1)~O(k).
 */

import { WALK_PROFILES, haversineMeters, resolveWalkingSegment, walkSeconds, withinBox } from './geo.js';

/**
 * 그래프 JSON을 조회 가능한 형태로 펼친다.
 *
 * routable이 false인 패턴(상·하행 분리 실패)은 stopRoutes 역인덱스에서 제외한다.
 * 라우터가 이런 패턴으로 경로를 만들면 종점을 관통하는 가짜 경로가 나오기 때문이다.
 * 패턴 자체는 남겨두므로 표시 용도로는 접근할 수 있다.
 */
export function hydrateGraph(raw) {
  if (!raw?.stops || !raw?.routes) {
    throw new Error('노선망 그래프 형식이 올바르지 않습니다.');
  }

  const stops = raw.stops.map((tuple, index) => ({
    index,
    stopId: tuple[0],
    name: tuple[1],
    stopNumber: tuple[2],
    lat: tuple[3],
    lng: tuple[4],
  }));

  const stopIndexById = new Map(stops.map((stop) => [stop.stopId, stop.index]));

  // 역인덱스에서 라우팅 불가 패턴을 걸러낸다.
  const stopRoutes = new Map();
  let excludedPatterns = 0;
  Object.entries(raw.stopRoutes ?? {}).forEach(([stopIndex, entries]) => {
    const usable = entries.filter(([routeIndex, patternIndex]) => {
      const pattern = raw.routes[routeIndex]?.patterns?.[patternIndex];
      return pattern?.routable === true;
    });
    if (usable.length > 0) {
      stopRoutes.set(Number(stopIndex), usable.map(([r, p, s]) => ({
        routeIndex: r,
        patternIndex: p,
        seq: s,
      })));
    }
  });

  raw.routes.forEach((route) => {
    route.patterns.forEach((pattern) => {
      if (!pattern.routable) excludedPatterns += 1;
    });
  });

  const spotStops = new Map(
    Object.entries(raw.spotStops ?? {}).map(([spotId, entries]) => [
      spotId,
      entries.map(([stopIndex, meters]) => ({ stopIndex, walkMeters: meters })),
    ]),
  );

  return {
    generatedAt: raw.generatedAt,
    cityCode: raw.cityCode,
    provider: raw.provider,
    stats: { ...raw.stats, excludedPatterns },
    stops,
    stopIndexById,
    routes: raw.routes,
    stopRoutes,
    spotStops,
  };
}

/** stopId로 정류장을 찾는다. */
export function stopById(graph, stopId) {
  const index = graph.stopIndexById.get(stopId);
  return index === undefined ? null : graph.stops[index];
}

/**
 * 한 지점 주변의 정류장을 가까운 순으로 찾는다.
 *
 * @returns {Array<{stopIndex, stop, walkMeters, walkSeconds}>}
 */
export function findStopsNear(graph, point, {
  radiusMeters = 900,
  limit = 8,
  metersPerMinute = WALK_PROFILES.normal,
  pedestrianResolver = null,
} = {}) {
  if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return [];

  const found = [];
  for (const stop of graph.stops) {
    // 값싼 사각형 필터로 대부분을 먼저 걸러낸다.
    if (!withinBox(stop, point, radiusMeters)) continue;
    const straight = haversineMeters(point, stop);
    if (straight > radiusMeters) continue;
    // 이 정류장에 실제로 다니는 노선이 없으면 쓸모없다.
    if (!graph.stopRoutes.has(stop.index)) continue;

    const walking = resolveWalkingSegment(point, stop, { pedestrianResolver });
    if (!walking.usable || walking.meters > radiusMeters) continue;
    const meters = walking.meters;
    found.push({
      stopIndex: stop.index,
      stop,
      walkMeters: meters,
      walkSeconds: walkSeconds(meters, metersPerMinute),
      pedestrianStatus: walking.status,
      distanceSource: walking.source,
    });
  }

  found.sort((a, b) => a.walkMeters - b.walkMeters);
  return found.slice(0, limit);
}

/**
 * 관광지의 인근 정류장. 빌드 시 사전계산된 값을 쓴다.
 * 없으면 null을 반환하므로 호출자가 findStopsNear로 넘어가면 된다.
 */
export function stopsForSpot(graph, spotId, { metersPerMinute = WALK_PROFILES.normal } = {}) {
  const precomputed = graph.spotStops.get(spotId);
  if (!precomputed) return null;

  return precomputed
    .filter((entry) => graph.stopRoutes.has(entry.stopIndex))
    .map((entry) => ({
      stopIndex: entry.stopIndex,
      stop: graph.stops[entry.stopIndex],
      walkMeters: entry.walkMeters,
      walkSeconds: walkSeconds(entry.walkMeters, metersPerMinute),
    }));
}

/** 이 정류장을 지나는 (라우팅 가능한) 패턴들. */
export function patternsThroughStop(graph, stopIndex) {
  return graph.stopRoutes.get(stopIndex) ?? [];
}

/** 패턴 객체를 꺼낸다. */
export function getPattern(graph, routeIndex, patternIndex) {
  return graph.routes[routeIndex]?.patterns?.[patternIndex] ?? null;
}

/** 노선 메타데이터를 꺼낸다. */
export function getRoute(graph, routeIndex) {
  return graph.routes[routeIndex] ?? null;
}

/**
 * 승차~하차 구간의 거리·정류장 수를 계산한다.
 *
 * @returns {{stopCount, meters, meanSpacingMeters, stopIndexes}|null}
 */
export function rideSegment(graph, routeIndex, patternIndex, boardSeq, alightSeq) {
  const pattern = getPattern(graph, routeIndex, patternIndex);
  if (!pattern || alightSeq <= boardSeq) return null;
  if (boardSeq < 0 || alightSeq >= pattern.stopIdx.length) return null;

  const meters = (pattern.cumMeters?.[alightSeq] ?? 0) - (pattern.cumMeters?.[boardSeq] ?? 0);
  const stopCount = alightSeq - boardSeq;

  return {
    stopCount,
    meters: Math.max(0, meters),
    meanSpacingMeters: stopCount > 0 ? meters / stopCount : 0,
    stopIndexes: pattern.stopIdx.slice(boardSeq, alightSeq + 1),
  };
}

/**
 * 지도에 그릴 좌표열. 정류장 좌표를 잇는 직선이다.
 * TAGO는 노선 형상(shape)을 주지 않으므로 곡선 도로에서는 각진다.
 */
export function patternCoordinates(graph, routeIndex, patternIndex, fromSeq, toSeq) {
  const pattern = getPattern(graph, routeIndex, patternIndex);
  if (!pattern) return [];
  return pattern.stopIdx
    .slice(fromSeq, toSeq + 1)
    .map((stopIndex) => graph.stops[stopIndex])
    .filter(Boolean)
    .map((stop) => [stop.lat, stop.lng]);
}
