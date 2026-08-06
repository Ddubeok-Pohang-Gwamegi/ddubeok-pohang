/**
 * 포항 버스 노선망을 TAGO에서 수집해 정적 그래프 JSON으로 만든다.
 *
 * 실행 (PowerShell):
 *   $env:TAGO_API_KEY='발급받은키'; npm run build:transit-graph
 *   (TAGO_API_KEY가 없으면 KTO_TOUR_API_KEY를 사용한다)
 *
 * 옵션:
 *   --refresh          디스크 캐시를 무시하고 전부 다시 받는다
 *   --exhaustive       모든 정류장에 대해 경유노선을 조회한다 (기본은 격자 샘플링)
 *   --limit-calls=N    이번 실행의 최대 API 호출 수 (할당량 쪼개기용)
 *
 * 왜 사전 크롤링인가:
 *   TAGO에는 "전체 노선 목록" API가 없어서 정류장을 순회하며 노선을 발견해야 한다.
 *   매 검색마다 이걸 할 수는 없으므로 한 번 모아 정적 파일로 만든다.
 *   부수 효과로 TAGO가 죽어도 길찾기가 동작한다 (실시간 도착정보만 못 씀).
 *
 * 할당량:
 *   data.go.kr 개발계정 기본 1,000회/일. 전체 크롤에 수천 회가 필요하므로
 *   하루에 못 끝낼 수 있다. 모든 응답을 scripts/.cache/에 저장하고 재실행하면
 *   이어서 진행한다. 할당량 초과를 감지하면 즉시 중단하고 정상 종료한다.
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  getBusRouteInfo,
  getBusRouteStops,
  getNearbyBusStops,
  getStopRoutes,
} from '../server/supplementary-api.mjs';
import { haversineMeters, walkMeters } from '../src/lib/routing/geo.js';
import { splitPatterns } from './lib/split-patterns.mjs';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(scriptDirectory, '..');
const cacheDirectory = path.join(scriptDirectory, '.cache', 'transit');
const reportDirectory = path.join(scriptDirectory, 'out');
const spotsInput = path.join(projectRoot, 'public/data/pohang-tour-spots.json');
const overridesInput = path.join(projectRoot, 'src/data/transitPatternOverrides.json');
const graphOutput = path.join(projectRoot, 'public/data/pohang-transit-graph.json');
const reportOutput = path.join(reportDirectory, 'transit-graph-report.json');

const POHANG_CITY_CODE = '37010';

// 포항 전역을 덮는 격자. 0.04도 ≈ 4.4km 간격.
const POHANG_BBOX = { minLat: 35.95, maxLat: 36.36, minLng: 129.15, maxLng: 129.62 };
const GRID_STEP_DEGREES = 0.04;

// 시드 중복 제거 격자. 0.008도 ≈ 880m. 이보다 가까운 시드는 결과가 거의 같다.
const SEED_DEDUPE_DEGREES = 0.008;

// 주요 교통 결절점. 격자가 놓칠 수 없는 곳들이라 명시적으로 넣는다.
const ANCHOR_POINTS = [
  { name: '포항역', lat: 36.0179, lng: 129.3435 },
  { name: '시외버스터미널', lat: 36.0134, lng: 129.3497 },
  { name: '죽도시장', lat: 36.0333, lng: 129.365 },
];

// 경유노선 조회를 샘플링할 격자 크기(도). 0.004도 ≈ 440m.
const STOP_SAMPLE_GRID_DEGREES = 0.004;

// 관광지별로 저장할 인근 정류장 수와 최대 거리.
const SPOT_STOP_LIMIT = 6;
const SPOT_STOP_MAX_METERS = 1200;

const CONCURRENCY = 4;
const CALL_DELAY_MS = 120;
const MAX_FIXPOINT_ITERATIONS = 5;

const args = process.argv.slice(2);
const options = {
  refresh: args.includes('--refresh'),
  exhaustive: args.includes('--exhaustive'),
  limitCalls: Number(args.find((a) => a.startsWith('--limit-calls='))?.split('=')[1]) || Infinity,
};

const stats = { cacheHits: 0, apiCalls: 0, failures: [] };
let quotaExhausted = false;

/** data.go.kr 할당량/키 관련 오류인지 판정한다. 이 경우 재시도는 무의미하다. */
function isQuotaError(error) {
  const message = String(error?.message ?? '');
  // 22=일일 트래픽 초과, 30=미등록 키, 31=활용기간 만료
  if (/\((?:22|30|31)\)/.test(message)) return true;
  // 할당량 초과 시 JSON이 아닌 XML 에러를 반환하는 경우가 있다.
  return message.includes('해석할 수 없습니다');
}

/**
 * 재시도해도 절대 성공할 수 없는 오류인지 판정한다.
 * 키 미설정 같은 설정 오류를 백오프 재시도하면 수백 개 시드마다 헛돌게 된다.
 */
function isFatalError(error) {
  return error?.code === 'CONFIG_ERROR' || error?.code === 'INVALID_PARAMETER';
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function cachePath(endpoint, key) {
  const hash = createHash('sha1').update(key).digest('hex').slice(0, 16);
  return path.join(cacheDirectory, endpoint, `${hash}.json`);
}

/**
 * 캐시를 먼저 확인하고, 없으면 API를 호출한 뒤 저장한다.
 * 할당량이 소진된 뒤에는 캐시만 읽고 새 호출은 하지 않는다.
 */
async function cachedCall(endpoint, key, fetcher) {
  const file = cachePath(endpoint, key);

  if (!options.refresh) {
    try {
      const cached = await readFile(file, 'utf8');
      stats.cacheHits += 1;
      return JSON.parse(cached);
    } catch {
      // 캐시 없음. 계속 진행한다.
    }
  }

  if (quotaExhausted) return null;
  if (stats.apiCalls >= options.limitCalls) {
    quotaExhausted = true;
    console.warn(`\n[중단] --limit-calls=${options.limitCalls} 도달. 재실행하면 이어집니다.`);
    return null;
  }

  let lastError = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      stats.apiCalls += 1;
      const result = await fetcher();
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, JSON.stringify(result), 'utf8');
      await sleep(CALL_DELAY_MS);
      return result;
    } catch (error) {
      lastError = error;
      if (isQuotaError(error)) {
        quotaExhausted = true;
        console.warn(`\n[중단] API 할당량이 소진되었습니다: ${error.message}`);
        console.warn('내일 같은 명령을 다시 실행하면 캐시에서 이어집니다.');
        return null;
      }
      if (isFatalError(error)) {
        // 설정 오류는 재시도해도 소용없다. 전체를 즉시 멈춘다.
        quotaExhausted = true;
        console.error(`\n[중단] ${error.message}`);
        return null;
      }
      // 일시적 오류는 백오프 후 재시도한다.
      await sleep(attempt === 0 ? 1000 : 3000);
    }
  }

  stats.failures.push({ endpoint, key, message: String(lastError?.message ?? lastError) });
  return null;
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}

/**
 * 임시 파일에 먼저 쓰고 rename으로 갈아끼운다.
 *
 * sync-tour-data.mjs는 copyFile + unlink를 쓰지만 여기서는 rename을 쓴다.
 * rename은 같은 볼륨에서 원자적이라 중간에 죽어도 반쪽짜리 파일이 남지 않고,
 * unlink를 하지 않아 삭제를 차단하는 보안 소프트웨어에 걸리지 않는다.
 * 수천 번의 API 호출 끝에 저장 단계에서 죽으면 그만큼을 통째로 날린다.
 */
async function replaceAfterSuccess(target, value) {
  const temporary = `${target}.tmp`;
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await rename(temporary, target);
}

/**
 * 시드 지점을 만든다.
 *
 * getCrdntPrxmtSttnList는 "그 지점에서 가장 가까운 100개"를 주므로, 800m 이내로 붙어 있는
 * 두 지점은 결과가 거의 같다. 개발계정 할당량이 1,000회/일이라 이런 중복은 그대로 손해다.
 * 그래서 격자 셀당 한 지점만 남긴다. 앵커는 항상 유지한다.
 */
function buildSeedPoints(spots) {
  const byCell = new Map();
  const cellOf = (lat, lng) => `${Math.round(lat / SEED_DEDUPE_DEGREES)},${Math.round(lng / SEED_DEDUPE_DEGREES)}`;

  // 격자를 먼저 넣어 포항 전역 커버리지를 보장한다.
  for (let lat = POHANG_BBOX.minLat; lat <= POHANG_BBOX.maxLat; lat += GRID_STEP_DEGREES) {
    for (let lng = POHANG_BBOX.minLng; lng <= POHANG_BBOX.maxLng; lng += GRID_STEP_DEGREES) {
      byCell.set(cellOf(lat, lng), { name: `grid ${lat.toFixed(2)},${lng.toFixed(2)}`, lat, lng });
    }
  }

  // 격자가 놓친 셀에만 관광지를 추가한다. 외곽 관광지가 여기서 살아남는다.
  spots.forEach((spot) => {
    if (!Number.isFinite(spot.lat) || !Number.isFinite(spot.lng)) return;
    const cell = cellOf(spot.lat, spot.lng);
    if (!byCell.has(cell)) byCell.set(cell, { name: spot.name, lat: spot.lat, lng: spot.lng });
  });

  // 앵커는 중복 제거 대상이 아니다. 반드시 조회한다.
  return [...ANCHOR_POINTS, ...byCell.values()];
}

/**
 * 경유노선을 조회할 정류장을 고른다.
 *
 * 모든 정류장을 조회하면 수천 회가 되는데, 노선 발견이 목적이므로 그럴 필요가 없다.
 * 격자 셀마다 대표 정류장 하나씩만 조회해도 거의 모든 노선이 발견된다
 * (모든 노선은 여러 셀을 지나가므로).
 *
 * 중요: 최종 stopRoutes 역인덱스는 이 조회 결과가 아니라 각 노선의 전체 정차순서에서
 * 만들어진다. 따라서 샘플링해도 인덱스는 완전하다. 위험은 "노선 자체를 통째로 놓치는"
 * 경우뿐인데, 격자가 포항 전역을 덮으므로 실질적으로 발생하기 어렵다.
 */
function selectStopsToProbe(stops, alreadyProbed) {
  if (options.exhaustive) {
    return stops.filter((stop) => !alreadyProbed.has(stop.stopId));
  }

  const byCell = new Map();
  stops.forEach((stop) => {
    if (alreadyProbed.has(stop.stopId)) return;
    if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) return;
    const cell = `${Math.round(stop.lat / STOP_SAMPLE_GRID_DEGREES)},${Math.round(stop.lng / STOP_SAMPLE_GRID_DEGREES)}`;
    if (!byCell.has(cell)) byCell.set(cell, stop);
  });
  return [...byCell.values()];
}

// ---------------------------------------------------------------------------

// 캐시만으로 완주할 수도 있으므로 키가 없다고 즉시 실패시키지는 않지만,
// 뒤늦게 수백 번 헛돌지 않도록 시작 시점에 분명히 경고한다.
const hasApiKey = Boolean(
  process.env.TAGO_API_KEY?.trim() || process.env.KTO_TOUR_API_KEY?.trim(),
);
if (!hasApiKey) {
  console.warn('[경고] TAGO_API_KEY / KTO_TOUR_API_KEY가 없습니다.');
  console.warn('  캐시에 없는 데이터는 받을 수 없습니다. PowerShell에서:');
  console.warn("    $env:TAGO_API_KEY='발급받은키'; npm run build:transit-graph\n");
}

console.log('포항 버스 노선망 수집을 시작합니다.');
if (options.exhaustive) console.log('  모드: 전수 조회 (--exhaustive)');
if (options.refresh) console.log('  모드: 캐시 무시 (--refresh)');

const spotsPayload = JSON.parse(await readFile(spotsInput, 'utf8'));
const spots = spotsPayload.spots.filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lng));
console.log(`관광지 ${spots.length}건을 시드로 사용합니다.`);

let overrides = {};
try {
  overrides = JSON.parse(await readFile(overridesInput, 'utf8')).routes ?? {};
  console.log(`수동 보정 ${Object.keys(overrides).length}건을 적용합니다.`);
} catch {
  // 보정 파일은 선택사항이다.
}

// --- 1단계: 시드 지점 주변 정류장 수집 --------------------------------------

const stopsById = new Map();

function rememberStop(stop) {
  if (!stop?.stopId) return;
  if (!Number.isFinite(stop.lat) || !Number.isFinite(stop.lng)) return;
  if (!stopsById.has(stop.stopId)) {
    stopsById.set(stop.stopId, {
      stopId: stop.stopId,
      name: stop.name ?? '',
      stopNumber: stop.stopNumber ?? '',
      lat: stop.lat,
      lng: stop.lng,
    });
  }
}

const seedPoints = buildSeedPoints(spots);
console.log(`\n[1/4] 시드 ${seedPoints.length}개 지점의 주변 정류장을 조회합니다.`);

await mapWithConcurrency(seedPoints, CONCURRENCY, async (point, index) => {
  const key = `${point.lat.toFixed(5)},${point.lng.toFixed(5)}`;
  const payload = await cachedCall('nearby-stops', key, () => getNearbyBusStops(point.lat, point.lng));
  if (!payload) return;
  // getCrdntPrxmtSttnList는 전국 대상이라 포항 밖 정류장도 섞여 온다.
  payload.stops
    .filter((stop) => stop.cityCode === POHANG_CITY_CODE)
    .forEach(rememberStop);
  if ((index + 1) % 50 === 0) {
    console.log(`  ${index + 1}/${seedPoints.length} · 정류장 ${stopsById.size}개`);
  }
});

console.log(`  시드 조회 완료: 정류장 ${stopsById.size}개`);

// --- 2단계: 고정점 확장으로 노선 발견 ----------------------------------------

const routesById = new Map();
const probedStops = new Set();

console.log('\n[2/4] 노선을 발견합니다 (고정점 확장).');

for (let iteration = 1; iteration <= MAX_FIXPOINT_ITERATIONS; iteration += 1) {
  if (quotaExhausted) break;

  const toProbe = selectStopsToProbe([...stopsById.values()], probedStops);
  if (toProbe.length === 0) break;

  console.log(`  반복 ${iteration}: 정류장 ${toProbe.length}개 조회`);

  const discoveredRouteIds = new Set();
  await mapWithConcurrency(toProbe, CONCURRENCY, async (stop) => {
    probedStops.add(stop.stopId);
    const payload = await cachedCall('stop-routes', stop.stopId, () => getStopRoutes(stop.stopId));
    if (!payload) return;
    payload.routes.forEach((route) => {
      if (route.routeId && !routesById.has(route.routeId)) discoveredRouteIds.add(route.routeId);
    });
  });

  if (discoveredRouteIds.size === 0) {
    console.log('    새 노선 없음. 수렴했습니다.');
    break;
  }
  console.log(`    새 노선 ${discoveredRouteIds.size}개 발견. 정차순서를 받습니다.`);

  const stopCountBefore = stopsById.size;
  await mapWithConcurrency([...discoveredRouteIds], CONCURRENCY, async (routeId) => {
    const [info, stopList] = await Promise.all([
      cachedCall('route-info', routeId, () => getBusRouteInfo(routeId)),
      cachedCall('route-stops', routeId, () => getBusRouteStops(routeId)),
    ]);
    if (!info || !stopList) return;

    stopList.stops.forEach(rememberStop);
    routesById.set(routeId, { info: info.route, stops: stopList.stops });
  });

  console.log(
    `    노선 누적 ${routesById.size}개 · 정류장 ${stopCountBefore} → ${stopsById.size}개`,
  );
}

if (routesById.size === 0) {
  console.error('\n노선을 하나도 수집하지 못했습니다. TAGO_API_KEY를 확인하세요.');
  process.exit(1);
}

// --- 3단계: 패턴 분리 및 그래프 조립 -----------------------------------------

console.log('\n[3/4] 상·하행 패턴을 분리하고 그래프를 조립합니다.');

const stopList = [...stopsById.values()].sort((a, b) => a.stopId.localeCompare(b.stopId));
const stopIndexById = new Map(stopList.map((stop, index) => [stop.stopId, index]));

const round6 = (value) => Math.round(value * 1e6) / 1e6;
const stopsTuples = stopList.map((s) => [s.stopId, s.name, s.stopNumber, round6(s.lat), round6(s.lng)]);

const routes = [];
const stopRoutes = {};
const confidenceCounts = { high: 0, medium: 0, low: 0 };
const lowConfidenceRoutes = [];
const missingHeadwayRoutes = [];

[...routesById.entries()]
  .sort(([a], [b]) => a.localeCompare(b))
  .forEach(([routeId, { info, stops }]) => {
    const patterns = splitPatterns(stops, { splitAtOrder: overrides[routeId]?.splitAtOrder ?? null })
      .map((pattern) => {
        const indices = pattern.stops
          .map((stop) => stopIndexById.get(stop.stopId))
          .filter((index) => index !== undefined);
        if (indices.length < 2) return null;

        // 정류장 간 직선거리 누적. 버스는 도로를 따라가므로 도보 우회계수를 쓰지 않는다.
        const cumMeters = [0];
        for (let i = 1; i < indices.length; i += 1) {
          const previous = stopList[indices[i - 1]];
          const current = stopList[indices[i]];
          cumMeters.push(Math.round(cumMeters[i - 1] + haversineMeters(previous, current)));
        }

        return {
          direction: pattern.direction,
          stopIdx: indices,
          cumMeters,
          confidence: pattern.confidence,
          routable: pattern.routable,
        };
      })
      .filter(Boolean);

    if (patterns.length === 0) return;

    const routeIndex = routes.length;
    routes.push({
      routeId,
      routeNumber: info.routeNumber ?? '',
      routeType: info.routeType ?? '',
      startStopName: info.startStopName ?? '',
      endStopName: info.endStopName ?? '',
      firstBusTime: info.firstBusTime ?? '',
      lastBusTime: info.lastBusTime ?? '',
      intervalMinutes: info.intervalMinutes ?? null,
      patterns,
    });

    if (info.intervalMinutes === null || info.intervalMinutes === undefined) {
      missingHeadwayRoutes.push({ routeId, routeNumber: info.routeNumber });
    }

    patterns.forEach((pattern, patternIndex) => {
      confidenceCounts[pattern.confidence] += 1;
      if (pattern.confidence === 'low') {
        lowConfidenceRoutes.push({
          routeId,
          routeNumber: info.routeNumber,
          stopCount: pattern.stopIdx.length,
        });
      }
      // 역인덱스는 노선의 전체 정차순서에서 만들어지므로 완전하다.
      pattern.stopIdx.forEach((stopIndex, sequence) => {
        if (!stopRoutes[stopIndex]) stopRoutes[stopIndex] = [];
        stopRoutes[stopIndex].push([routeIndex, patternIndex, sequence]);
      });
    });
  });

// 관광지별 인근 정류장 사전계산. 런타임에 344개 관광지의 최근접 탐색을 반복하지 않도록.
const spotStops = {};
const spotsWithoutStops = [];
spots.forEach((spot) => {
  const nearby = stopList
    .map((stop, index) => ({ index, meters: Math.round(walkMeters(spot, stop)) }))
    .filter((entry) => entry.meters <= SPOT_STOP_MAX_METERS)
    .sort((a, b) => a.meters - b.meters)
    .slice(0, SPOT_STOP_LIMIT);

  if (nearby.length === 0) {
    spotsWithoutStops.push({ id: spot.id, name: spot.name, district: spot.district });
    return;
  }
  spotStops[spot.id] = nearby.map((entry) => [entry.index, entry.meters]);
});

const graph = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  cityCode: POHANG_CITY_CODE,
  provider: '국토교통부 TAGO 버스정류소정보 + 버스노선정보',
  stats: {
    stopCount: stopsTuples.length,
    routeCount: routes.length,
    patternCount: Object.values(confidenceCounts).reduce((sum, n) => sum + n, 0),
    routablePatternCount: routes.reduce(
      (sum, route) => sum + route.patterns.filter((p) => p.routable).length,
      0,
    ),
    confidenceCounts,
    spotCount: Object.keys(spotStops).length,
    apiCalls: stats.apiCalls,
    cacheHits: stats.cacheHits,
    complete: !quotaExhausted && stats.failures.length === 0,
  },
  stops: stopsTuples,
  routes,
  stopRoutes,
  spotStops,
};

// --- 4단계: 저장 -------------------------------------------------------------

console.log('\n[4/4] 파일을 저장합니다.');

await replaceAfterSuccess(graphOutput, graph);
await replaceAfterSuccess(reportOutput, {
  generatedAt: graph.generatedAt,
  complete: graph.stats.complete,
  quotaExhausted,
  apiCalls: stats.apiCalls,
  cacheHits: stats.cacheHits,
  lowConfidenceRoutes,
  missingHeadwayRoutes,
  spotsWithoutStops,
  failures: stats.failures,
});

const sizeKb = Math.round(JSON.stringify(graph).length / 1024);

console.log(`\n완료: 정류장 ${graph.stats.stopCount}개 · 노선 ${graph.stats.routeCount}개 · 패턴 ${graph.stats.patternCount}개`);
console.log(`  방향 신뢰도: high ${confidenceCounts.high} / medium ${confidenceCounts.medium} / low ${confidenceCounts.low}`);
console.log(`  API 호출 ${stats.apiCalls}회 · 캐시 적중 ${stats.cacheHits}회`);
console.log(`  그래프: ${graphOutput} (${sizeKb}KB)`);
console.log(`  리포트: ${reportOutput}`);

if (confidenceCounts.low > 0) {
  console.warn(`\n[주의] 방향 분리에 실패한 패턴 ${confidenceCounts.low}개는 라우팅에서 제외됩니다.`);
  console.warn('  리포트의 lowConfidenceRoutes를 보고 transitPatternOverrides.json으로 보정하세요.');
}
if (spotsWithoutStops.length > 0) {
  console.warn(`\n[주의] 1200m 내 정류장이 없는 관광지 ${spotsWithoutStops.length}곳은 도보·택시로만 갈 수 있습니다.`);
}
if (quotaExhausted) {
  console.warn('\n[미완료] 할당량 소진으로 중단되었습니다. 같은 명령을 다시 실행하면 이어집니다.');
  console.warn('  현재까지 수집한 데이터로도 그래프는 생성되었지만 노선이 누락되었을 수 있습니다.');
}
