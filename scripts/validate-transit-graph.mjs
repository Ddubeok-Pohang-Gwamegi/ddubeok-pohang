/**
 * 노선망 그래프를 검증한다. 문제가 있으면 비정상 종료한다.
 *
 * 실행: npm run validate:transit-graph
 *
 * 가장 중요한 검사는 "상·하행이 분리되지 않은 패턴 탐지"다.
 * 분리에 실패한 패턴은 종점에서 반대편으로 순간이동하는 것처럼 보이므로,
 * 연속 정류장 사이에 비정상적으로 큰 거리 점프가 나타난다.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { haversineMeters } from '../src/lib/routing/geo.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const graphInput = path.resolve(scriptDirectory, '../public/data/pohang-transit-graph.json');

/**
 * 현실 대조표.
 *
 * TAGO에는 차내 소요시간이 없어서 우리가 추정한다. 그 추정이 맞는지 확인할 방법은
 * 카카오맵·네이버지도 길찾기와 대조하는 것뿐이다. 아래 expected 값을 손으로 한 번
 * 채워 넣으면 이후로는 영구 회귀 검사가 된다.
 *
 * 기준: 직통 노선은 노선번호가 정확히 일치해야 하고, 소요시간은 ±25% 이내.
 */
export const REFERENCE_TRIPS = [
  { from: '포항역', to: '죽도시장', expectedRouteNumbers: [], expectedMinutes: null },
  { from: '포항역', to: '호미곶', expectedRouteNumbers: [], expectedMinutes: null },
  { from: '시외버스터미널', to: '영일대해수욕장', expectedRouteNumbers: [], expectedMinutes: null },
  { from: '구룡포', to: '포항역', expectedRouteNumbers: [], expectedMinutes: null },
  { from: '포항역', to: '내연산', expectedRouteNumbers: [], expectedMinutes: null },
  { from: '죽도시장', to: '포스코', expectedRouteNumbers: [], expectedMinutes: null },
];

// 포항 시내 노선 중 일부는 경주·영천 경계 지역까지 운행한다. 핵심권을 벗어난
// 정류장은 검토할 수 있게 경고하되, 실제 서비스권마저 벗어난 좌표만 실패시킨다.
const POHANG_CORE_BBOX = { minLat: 35.85, maxLat: 36.45, minLng: 129.05, maxLng: 129.7 };
const REGIONAL_SERVICE_BBOX = { minLat: 35.75, maxLat: 36.5, minLng: 128.95, maxLng: 129.75 };

// 연속 정류장 사이 거리가 이보다 크면 상·하행 미분리를 의심한다.
const MAX_CONSECUTIVE_GAP_METERS = 5000;

// 첫 정류장으로부터의 거리가 단조 증가해야 하는 최소 비율.
const MIN_MONOTONIC_RATIO = 0.8;

const failures = [];
const warnings = [];

function fail(message) {
  failures.push(message);
}

function warn(message) {
  warnings.push(message);
}

let graph;
try {
  graph = JSON.parse(await readFile(graphInput, 'utf8'));
} catch (error) {
  console.error(`그래프 파일을 읽을 수 없습니다: ${graphInput}`);
  console.error('먼저 npm run build:transit-graph 를 실행하세요.');
  console.error(String(error.message));
  process.exit(1);
}

console.log(`검증 대상: ${graphInput}`);
console.log(`생성 시각: ${graph.generatedAt}`);
console.log(
  `정류장 ${graph.stats?.stopCount} · 노선 ${graph.stats?.routeCount} · 패턴 ${graph.stats?.patternCount}\n`,
);

const stops = graph.stops ?? [];
const routes = graph.routes ?? [];

// --- 정류장 검사 -------------------------------------------------------------

const seenStopIds = new Set();
stops.forEach((tuple, index) => {
  const [stopId, , , lat, lng] = tuple;
  if (!stopId) fail(`stops[${index}]: stopId가 비어 있습니다.`);
  if (seenStopIds.has(stopId)) fail(`stops[${index}]: stopId 중복 (${stopId})`);
  seenStopIds.add(stopId);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    fail(`stops[${index}] ${stopId}: 좌표가 유효하지 않습니다.`);
    return;
  }
  const outsideRegionalService = (
    lat < REGIONAL_SERVICE_BBOX.minLat || lat > REGIONAL_SERVICE_BBOX.maxLat
    || lng < REGIONAL_SERVICE_BBOX.minLng || lng > REGIONAL_SERVICE_BBOX.maxLng
  );
  if (outsideRegionalService) {
    fail(`stops[${index}] ${stopId}: 좌표가 지역 서비스 범위 밖입니다. (${lat}, ${lng})`);
    return;
  }

  const outsidePohangCore = (
    lat < POHANG_CORE_BBOX.minLat || lat > POHANG_CORE_BBOX.maxLat
    || lng < POHANG_CORE_BBOX.minLng || lng > POHANG_CORE_BBOX.maxLng
  );
  if (outsidePohangCore) {
    warn(`stops[${index}] ${stopId}: 포항 핵심권 밖 인접 지역 정류장입니다. (${lat}, ${lng})`);
  }
});

function stopPoint(index) {
  const tuple = stops[index];
  return tuple ? { lat: tuple[3], lng: tuple[4] } : null;
}

// --- 패턴 검사 ---------------------------------------------------------------

let routablePatterns = 0;
let suspectedUnsplit = 0;

routes.forEach((route, routeIndex) => {
  if (!route.routeId) fail(`routes[${routeIndex}]: routeId가 비어 있습니다.`);
  if (!Array.isArray(route.patterns) || route.patterns.length === 0) {
    fail(`routes[${routeIndex}] ${route.routeNumber}: 패턴이 없습니다.`);
    return;
  }

  route.patterns.forEach((pattern, patternIndex) => {
    const label = `${route.routeNumber}(${route.routeId}) 패턴${patternIndex}`;

    if (!Array.isArray(pattern.stopIdx) || pattern.stopIdx.length < 2) {
      fail(`${label}: 정류장이 2개 미만입니다.`);
      return;
    }
    if (pattern.cumMeters?.length !== pattern.stopIdx.length) {
      fail(`${label}: cumMeters 길이가 stopIdx와 다릅니다.`);
    }

    const dangling = pattern.stopIdx.filter((index) => !stops[index]);
    if (dangling.length > 0) {
      fail(`${label}: 존재하지 않는 정류장 인덱스 ${dangling.length}개`);
      return;
    }

    if (!pattern.routable) return;
    routablePatterns += 1;

    // 검사 1: 연속 정류장 간 거리 점프.
    // 상·하행이 안 나뉘면 접힘점에서 큰 점프가 생긴다.
    let maxGap = 0;
    for (let i = 1; i < pattern.stopIdx.length; i += 1) {
      const gap = haversineMeters(stopPoint(pattern.stopIdx[i - 1]), stopPoint(pattern.stopIdx[i]));
      maxGap = Math.max(maxGap, gap);
    }
    if (maxGap > MAX_CONSECUTIVE_GAP_METERS) {
      if (pattern.confidence === 'high') {
        warn(`${label}: 연속 정류장 간 ${Math.round(maxGap)}m 장거리 구간. TAGO 방향값은 명확하므로 외곽·급행 구간으로 유지합니다.`);
      } else {
        suspectedUnsplit += 1;
        fail(`${label}: 연속 정류장 간 ${Math.round(maxGap)}m 점프. 상·하행 미분리 의심.`);
      }
    }

    // 검사 2: 첫 정류장으로부터의 거리가 대체로 멀어져야 한다.
    // 되돌아오는 패턴은 이 비율이 급락한다.
    const origin = stopPoint(pattern.stopIdx[0]);
    let increasing = 0;
    let previousDistance = 0;
    for (let i = 1; i < pattern.stopIdx.length; i += 1) {
      const distance = haversineMeters(origin, stopPoint(pattern.stopIdx[i]));
      if (distance >= previousDistance) increasing += 1;
      previousDistance = distance;
    }
    const ratio = increasing / (pattern.stopIdx.length - 1);
    if (ratio < MIN_MONOTONIC_RATIO) {
      warn(`${label}: 기점 이탈 단조성 ${(ratio * 100).toFixed(0)}% (기준 ${MIN_MONOTONIC_RATIO * 100}%). 왕복 노선일 수 있습니다.`);
    }
  });
});

// --- 역인덱스 검사 -----------------------------------------------------------

Object.entries(graph.stopRoutes ?? {}).forEach(([stopIndex, entries]) => {
  if (!stops[Number(stopIndex)]) {
    fail(`stopRoutes[${stopIndex}]: 존재하지 않는 정류장입니다.`);
    return;
  }
  entries.forEach(([routeIndex, patternIndex, sequence]) => {
    const pattern = routes[routeIndex]?.patterns?.[patternIndex];
    if (!pattern) {
      fail(`stopRoutes[${stopIndex}]: 존재하지 않는 노선/패턴 (${routeIndex}, ${patternIndex})`);
      return;
    }
    if (pattern.stopIdx[sequence] !== Number(stopIndex)) {
      fail(`stopRoutes[${stopIndex}]: seq ${sequence}가 실제 정류장과 불일치`);
    }
  });
});

// --- 배차 정보 커버리지 ------------------------------------------------------

const withHeadway = routes.filter((route) => Number.isFinite(route.intervalMinutes)).length;
const headwayRatio = routes.length > 0 ? withHeadway / routes.length : 0;
if (headwayRatio < 0.9) {
  warn(`배차간격이 있는 노선이 ${(headwayRatio * 100).toFixed(0)}%뿐입니다. 나머지는 기본 30분으로 가정됩니다.`);
}

// --- 관광지 접근성 -----------------------------------------------------------

const spotStopCount = Object.keys(graph.spotStops ?? {}).length;
if (spotStopCount === 0) fail('spotStops가 비어 있습니다.');

// --- 결과 -------------------------------------------------------------------

console.log(`라우팅 가능 패턴: ${routablePatterns}개`);
console.log(`배차 정보 보유: ${withHeadway}/${routes.length}개 노선`);
console.log(`인근 정류장이 있는 관광지: ${spotStopCount}곳`);

if (graph.stats?.confidenceCounts) {
  const { high, medium, low } = graph.stats.confidenceCounts;
  console.log(`방향 신뢰도: high ${high} / medium ${medium} / low ${low}`);
}

if (warnings.length > 0) {
  console.log(`\n경고 ${warnings.length}건:`);
  warnings.slice(0, 20).forEach((message) => console.log(`  - ${message}`));
  if (warnings.length > 20) console.log(`  ... 외 ${warnings.length - 20}건`);
}

if (failures.length > 0) {
  console.error(`\n실패 ${failures.length}건:`);
  failures.slice(0, 30).forEach((message) => console.error(`  ✗ ${message}`));
  if (failures.length > 30) console.error(`  ... 외 ${failures.length - 30}건`);
  if (suspectedUnsplit > 0) {
    console.error(`\n상·하행 미분리 의심 패턴 ${suspectedUnsplit}개.`);
    console.error('src/data/transitPatternOverrides.json에 splitAtOrder를 지정해 보정하세요.');
  }
  process.exit(1);
}

const unfilled = REFERENCE_TRIPS.filter((trip) => trip.expectedMinutes === null).length;
if (unfilled > 0) {
  console.log(`\n[할 일] 현실 대조표 ${unfilled}/${REFERENCE_TRIPS.length}건이 비어 있습니다.`);
  console.log('  카카오맵 길찾기로 확인해 이 파일의 REFERENCE_TRIPS를 채우면 회귀 검사가 됩니다.');
}

console.log('\n검증 통과.');
