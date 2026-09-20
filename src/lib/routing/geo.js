/**
 * 거리·도보 계산 유틸리티.
 *
 * 이 파일을 포함한 src/lib/routing/* 전체는 순수 모듈이다.
 * React, DOM, fetch를 import하지 않는다. 그래야 node 스크립트에서 직접 실행해
 * 테스트 프레임워크 없이 검증할 수 있다.
 */

const EARTH_RADIUS_METERS = 6371008.8;

/**
 * 도보 경로는 직선이 아니므로 직선거리에 우회계수를 곱해 보정한다.
 * 실제 보행 경로가 직선거리 대비 얼마나 긴지를 나타내는 값으로, 격자형 도심에서
 * 통상 1.3~1.4를 쓴다. 레퍼런스 대조에서 체계적 과소추정이 확인되면 1.4로 올린다.
 *
 * 주의: 이 계수는 보행 전용이다. 버스 노선 거리(cumMeters)에는 적용하지 않는다.
 */
export const DETOUR_FACTOR = 1.35;

/**
 * 걷는 속도 프로필 (m/분).
 * normal 67m/분 = 4.0km/h로, 국내 교통영향평가의 표준 보행속도다.
 */
export const WALK_PROFILES = {
  slow: 55, // 3.3km/h
  normal: 67, // 4.0km/h
  fast: 80, // 4.8km/h
};

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

/** 두 지점 사이의 대권거리(m). */
export function haversineMeters(a, b) {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  const lat1 = Number(a.lat);
  const lng1 = Number(a.lng);
  const lat2 = Number(b.lat);
  const lng2 = Number(b.lng);
  if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return Number.POSITIVE_INFINITY;

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat
    + Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * sinLng * sinLng;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** haversine 계산 전에 쓰는 값싼 사각형 필터. 반경 밖이 확실하면 false. */
export function withinBox(point, center, radiusMeters) {
  if (!point || !center) return false;
  const latDelta = radiusMeters / 111320;
  if (Math.abs(point.lat - center.lat) > latDelta) return false;
  const cosLat = Math.cos(toRadians(center.lat));
  const lngDelta = radiusMeters / (111320 * Math.max(0.01, Math.abs(cosLat)));
  return Math.abs(point.lng - center.lng) <= lngDelta;
}

/** 실제로 걷게 되는 거리(m). 직선거리 × 우회계수. */
export function walkMeters(a, b, { detourFactor = DETOUR_FACTOR } = {}) {
  return haversineMeters(a, b) * detourFactor;
}

/**
 * 선택적 OSM resolver를 적용한 보행 구간 판정.
 * blocked는 절대 직선거리 계산으로 되돌리지 않으며, unknown만 기존 계산을 사용한다.
 */
export function resolveWalkingSegment(a, b, {
  pedestrianResolver = null,
  detourFactor = DETOUR_FACTOR,
} = {}) {
  const fallbackMeters = walkMeters(a, b, { detourFactor });
  const straightMeters = haversineMeters(a, b);
  if (typeof pedestrianResolver !== 'function') {
    return {
      usable: Number.isFinite(fallbackMeters),
      status: 'unknown',
      source: 'fallback',
      meters: fallbackMeters,
      coordinates: [[a?.lat, a?.lng], [b?.lat, b?.lng]],
      reason: 'pedestrian-graph-unavailable',
    };
  }

  let resolved;
  try {
    resolved = pedestrianResolver(a, b);
  } catch {
    resolved = { status: 'unknown', reason: 'pedestrian-resolver-error' };
  }

  if (resolved?.status === 'blocked') {
    return {
      usable: false,
      status: 'blocked',
      source: 'osm',
      meters: Number.POSITIVE_INFINITY,
      coordinates: [],
      reason: resolved.reason ?? 'explicit-pedestrian-restriction',
    };
  }

  const osmMeters = Number(resolved?.meters);
  if (
    resolved?.status === 'allowed'
    && Number.isFinite(osmMeters)
    && osmMeters >= 0
    && (!Number.isFinite(straightMeters) || osmMeters >= straightMeters * 0.99)
  ) {
    return {
      usable: true,
      status: 'allowed',
      source: 'osm',
      meters: osmMeters,
      seconds: Number.isFinite(Number(resolved.seconds)) ? Number(resolved.seconds) : null,
      coordinates: Array.isArray(resolved.coordinates) && resolved.coordinates.length >= 2
        ? resolved.coordinates
        : [[a?.lat, a?.lng], [b?.lat, b?.lng]],
      reason: resolved.reason ?? 'verified-pedestrian-path',
    };
  }

  return {
    usable: Number.isFinite(fallbackMeters),
    status: 'unknown',
    source: 'fallback',
    meters: fallbackMeters,
    coordinates: [[a?.lat, a?.lng], [b?.lat, b?.lng]],
    reason: resolved?.reason ?? 'pedestrian-path-unknown',
  };
}

/** 도보 소요시간(초). */
export function walkSeconds(meters, metersPerMinute = WALK_PROFILES.normal) {
  if (!Number.isFinite(meters) || meters <= 0) return 0;
  const speed = Number.isFinite(metersPerMinute) && metersPerMinute > 0
    ? metersPerMinute
    : WALK_PROFILES.normal;
  return (meters / speed) * 60;
}

/** 좌표 목록을 감싸는 경계 상자. 지도 setBounds용. */
export function boundsOf(points) {
  const valid = (points ?? []).filter(
    (point) => point && Number.isFinite(point.lat) && Number.isFinite(point.lng),
  );
  if (valid.length === 0) return null;
  return valid.reduce(
    (box, point) => ({
      minLat: Math.min(box.minLat, point.lat),
      maxLat: Math.max(box.maxLat, point.lat),
      minLng: Math.min(box.minLng, point.lng),
      maxLng: Math.max(box.maxLng, point.lng),
    }),
    {
      minLat: valid[0].lat,
      maxLat: valid[0].lat,
      minLng: valid[0].lng,
      maxLng: valid[0].lng,
    },
  );
}

/** 두 지점 사이를 stepMeters 간격으로 샘플링. 경관 점수 계산에 쓴다. */
export function interpolatePath(a, b, stepMeters = 100) {
  const distance = haversineMeters(a, b);
  if (!Number.isFinite(distance)) return [];
  const steps = Math.max(1, Math.ceil(distance / stepMeters));
  const points = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    points.push({
      lat: a.lat + (b.lat - a.lat) * t,
      lng: a.lng + (b.lng - a.lng) * t,
    });
  }
  return points;
}
