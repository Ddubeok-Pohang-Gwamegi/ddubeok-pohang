/**
 * 라우팅 엔진 공개 인터페이스.
 *
 * 이 폴더 전체가 순수 모듈이다 — React, DOM, fetch를 쓰지 않는다.
 * 그래프와 실시간 데이터는 전부 인자로 받는다. 두 가지 이유가 있다:
 *
 *   1) node 스크립트에서 직접 import해 테스트할 수 있다 (scripts/check-routing.mjs).
 *   2) 이후 코스 자동생성기가 그대로 재사용할 수 있다 — 정해진 관광지 목록에 대해
 *      planCandidates를 쌍쌍이 호출하면 된다. 모듈 상태에 의존하면 이게 불가능해진다.
 *
 * 실시간 도착정보를 가져오는 realtimeClient.js만 예외적으로 fetch를 쓴다.
 */

export {
  DETOUR_FACTOR,
  WALK_PROFILES,
  boundsOf,
  haversineMeters,
  interpolatePath,
  resolveWalkingSegment,
  walkMeters,
  walkSeconds,
  withinBox,
} from './geo.js';

export { PEDESTRIAN_ACCESS, classifyPedestrianAccess } from './pedestrianAccess.js';

export {
  BUS_FARE,
  TAXI_FARE,
  SEARCH_LIMITS,
  SLACK_THRESHOLD_SECONDS,
} from './config.js';

export {
  WALK_PROFILE_LABELS,
  resolveWalkSpeed,
  suggestProfileFromMeasured,
} from './walkProfile.js';

export {
  findStopsNear,
  getPattern,
  getRoute,
  hydrateGraph,
  patternCoordinates,
  patternsThroughStop,
  rideSegment,
  stopById,
  stopsForSpot,
} from './graph.js';

export {
  calibrationSampleFromArrival,
  estimateRideSeconds,
  evaluateBoarding,
  foldCalibration,
  nextDepartures,
  parseServiceTime,
} from './busTiming.js';

export { busFare, taxiEstimate, taxiFare } from './fare.js';

export {
  buildWeights,
  costBreakdown,
  effectiveWalkAversion,
  generalizedCost,
  violatesWalkLimits,
} from './cost.js';

export { materializePlan, planSignature } from './plan.js';

export {
  dedupePlans,
  planCandidates,
  refineWithRealtime,
} from './search.js';

export { paretoFront } from './pareto.js';

export { LABELS, rankAndLabel, selectNearbyTransitAlternatives, taxiAdvantage } from './labels.js';
export { SCENERY_CONSTANTS, createScenicScoreResolver } from './scenery.js';
export {
  HAEPAARANG_CONSTANTS,
  calculateHaeparangOverlapRatio,
  createCombinedScenicScoreResolver,
  parseGpxCoordinates,
  walkingGeometryKey,
} from './haeparang.js';

export { ACCESSIBILITY_LABELS, computeAccessibility } from './accessibility.js';

export { filterApproachingVehicles } from './vehicleDirection.js';

export { firstBoardingTiming } from './boardingDisplay.js';
