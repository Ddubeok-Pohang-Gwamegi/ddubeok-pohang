/** OSM 보행 접근 판정. 점수 없이 태그의 명시적 의미만 해석한다. */

export const PEDESTRIAN_ACCESS = Object.freeze({
  ALLOWED: 'allowed',
  UNKNOWN: 'unknown',
  BLOCKED: 'blocked',
});

const EXPLICIT_ALLOW = new Set(['yes', 'designated', 'permissive', 'official']);
const EXPLICIT_BLOCK = new Set([
  'no', 'private', 'customers', 'permit', 'destination',
  'delivery', 'agricultural', 'forestry',
]);
const ALWAYS_BLOCKED_HIGHWAYS = new Set([
  'motorway', 'motorway_link', 'trunk', 'trunk_link',
  'construction', 'proposed', 'raceway', 'bus_guideway',
]);
const PHYSICAL_BARRIERS = new Set([
  'wall', 'fence', 'hedge', 'city_wall', 'retaining_wall',
]);
const EXPLICIT_PEDESTRIAN_HIGHWAYS = new Set([
  'footway', 'pedestrian', 'steps', 'living_street',
]);
const WALKABLE_SIDEWALK = new Set(['yes', 'both', 'left', 'right']);

function result(status, reason) {
  return { status, reason };
}

/**
 * 교통수단별 제한인 foot=*를 일반 access=*보다 우선한다.
 * 알 수 없는 값이나 보도 미표기는 허용으로 추측하지 않고 unknown으로 남긴다.
 */
export function classifyPedestrianAccess(tags = {}) {
  const highway = tags.highway;
  const foot = tags.foot;
  const access = tags.access;

  if (PHYSICAL_BARRIERS.has(tags.barrier)) {
    return result(PEDESTRIAN_ACCESS.BLOCKED, `barrier=${tags.barrier}`);
  }
  if (ALWAYS_BLOCKED_HIGHWAYS.has(highway)) {
    return result(PEDESTRIAN_ACCESS.BLOCKED, `highway=${highway}`);
  }
  if (EXPLICIT_BLOCK.has(foot)) {
    return result(PEDESTRIAN_ACCESS.BLOCKED, `foot=${foot}`);
  }
  if (EXPLICIT_ALLOW.has(foot)) {
    return result(PEDESTRIAN_ACCESS.ALLOWED, `foot=${foot}`);
  }
  if (EXPLICIT_BLOCK.has(access)) {
    return result(PEDESTRIAN_ACCESS.BLOCKED, `access=${access}`);
  }
  if (EXPLICIT_ALLOW.has(access) && EXPLICIT_PEDESTRIAN_HIGHWAYS.has(highway)) {
    return result(PEDESTRIAN_ACCESS.ALLOWED, `access=${access}`);
  }
  if (EXPLICIT_PEDESTRIAN_HIGHWAYS.has(highway)) {
    return result(PEDESTRIAN_ACCESS.ALLOWED, `highway=${highway}`);
  }
  if (highway === 'path') {
    return result(PEDESTRIAN_ACCESS.UNKNOWN, 'path-without-foot-access');
  }
  if (
    WALKABLE_SIDEWALK.has(tags.sidewalk)
    || WALKABLE_SIDEWALK.has(tags['sidewalk:both'])
    || WALKABLE_SIDEWALK.has(tags['sidewalk:left'])
    || WALKABLE_SIDEWALK.has(tags['sidewalk:right'])
  ) {
    return result(PEDESTRIAN_ACCESS.ALLOWED, 'sidewalk-present');
  }
  return result(PEDESTRIAN_ACCESS.UNKNOWN, 'no-explicit-pedestrian-access');
}
