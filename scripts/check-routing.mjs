/**
 * 라우팅 코어 검증. 테스트 프레임워크 없이 node:assert만 쓴다.
 *
 * 실행: npm run check:routing
 *
 * src/lib/routing/*가 React·DOM·fetch를 import하지 않는 이유가 이것이다.
 * 순수 모듈이어야 여기서 직접 import해 검증할 수 있다.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  DETOUR_FACTOR,
  WALK_PROFILES,
  boundsOf,
  haversineMeters,
  interpolatePath,
  resolveWalkingSegment,
  walkMeters,
  walkSeconds,
  withinBox,
} from '../src/lib/routing/geo.js';
import { PEDESTRIAN_ACCESS, classifyPedestrianAccess } from '../src/lib/routing/pedestrianAccess.js';
import { BUS_FARE, TAXI_FARE } from '../src/lib/routing/config.js';
import { buildWeights, effectiveWalkAversion, generalizedCost, violatesWalkLimits } from '../src/lib/routing/cost.js';
import { estimateRideSeconds, evaluateBoarding, nextDepartures, parseServiceTime } from '../src/lib/routing/busTiming.js';
import { busFare, taxiFare } from '../src/lib/routing/fare.js';
import { hydrateGraph } from '../src/lib/routing/graph.js';
import { dedupePlans, planCandidates } from '../src/lib/routing/search.js';
import { materializePlan } from '../src/lib/routing/plan.js';
import { LABELS, rankAndLabel, selectNearbyTransitAlternatives, taxiAdvantage } from '../src/lib/routing/labels.js';
import { paretoFront } from '../src/lib/routing/pareto.js';
import { computeAccessibility } from '../src/lib/routing/accessibility.js';
import { filterApproachingVehicles } from '../src/lib/routing/vehicleDirection.js';
import { firstBoardingTiming } from '../src/lib/routing/boardingDisplay.js';
import { createScenicScoreResolver } from '../src/lib/routing/scenery.js';
import {
  calculateHaeparangOverlapRatio,
  createCombinedScenicScoreResolver,
  parseGpxCoordinates,
  walkingGeometryKey,
} from '../src/lib/routing/haeparang.js';
import { splitPatterns } from './lib/split-patterns.mjs';
import { resolveDepartureTime } from '../src/lib/routeFormat.js';

let passed = 0;
let failed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failed += 1;
    failures.push({ name, error });
    console.error(`  ✗ ${name}`);
    console.error(`      ${error.message}`);
  }
}

function section(title) {
  console.log(`\n${title}`);
}

// 실제 좌표. 검증 기준점으로 쓴다.
const POHANG_STATION = { lat: 36.0179, lng: 129.3435 };
const JUKDO_MARKET = { lat: 36.0333, lng: 129.365 };
const HOMIGOT = { lat: 36.0761, lng: 129.5672 };

// 심야할증이 테스트 결과를 좌우하지 않도록 시각을 고정한다.
const NOON = new Date(2026, 6, 15, 12, 0, 0);
const MIDNIGHT = new Date(2026, 6, 15, 23, 30, 0);

// ---------------------------------------------------------------------------

section('routeFormat.js — 현재 출발 시각');

test('at=now는 페이지를 연 현재 시각으로 해석한다', () => {
  assert.deepEqual(
    resolveDepartureTime('now', new Date(2026, 8, 12, 20, 34, 10)),
    { mode: 'now', value: '20:34' },
  );
});

test('10분 넘게 지난 예전 고정 시각은 현재 출발로 복구한다', () => {
  assert.deepEqual(
    resolveDepartureTime('20:02', new Date(2026, 8, 12, 20, 34, 0)),
    { mode: 'now', value: '20:34' },
  );
});

test('사전 정류장으로 버스가 없을 때만 주변 정류장으로 2차 구조 탐색한다', () => {
  const graph = hydrateGraph({
    generatedAt: '2026-09-12T00:00:00.000Z',
    cityCode: '37010',
    stats: {},
    stops: [
      ['DEAD_BOARD', '가까운 정류장', '1', 36, 129.3],
      ['USEFUL_BOARD', '조금 먼 정류장', '2', 36, 129.304],
      ['DEST', '목적지 정류장', '3', 36, 129.31],
      ['DEAD_END', '반대편 종점', '4', 36, 129.27],
    ],
    routes: [
      {
        routeId: 'DEAD', routeNumber: '10', routeType: '일반버스',
        firstBusTime: '0530', lastBusTime: '2230', intervalMinutes: 15,
        patterns: [{ direction: 0, stopIdx: [0, 3], cumMeters: [0, 1000], confidence: 'high', routable: true }],
      },
      {
        routeId: 'USEFUL', routeNumber: '20', routeType: '일반버스',
        firstBusTime: '0530', lastBusTime: '2230', intervalMinutes: 15,
        patterns: [{ direction: 0, stopIdx: [1, 2], cumMeters: [0, 700], confidence: 'high', routable: true }],
      },
    ],
    stopRoutes: {
      0: [[0, 0, 0]], 1: [[1, 0, 0]], 2: [[1, 0, 1]], 3: [[0, 0, 1]],
    },
    spotStops: { ORIGIN: [[0, 50]] },
  });
  const result = planCandidates({
    origin: { lat: 36, lng: 129.2998, name: '출발지', spotId: 'ORIGIN' },
    destination: { lat: 36, lng: 129.3101, name: '목적지' },
    departAtSeconds: 12 * 3600,
    graph,
    weights: buildWeights({ walkingPreference: 'moderate', budget: 'low', taxiMode: 'blocked' }),
    walkSpeed: WALK_PROFILES.normal,
    at: NOON,
  });

  assert.equal(result.diagnostics.originRescue, true);
  assert.ok(result.plans.some((plan) => (
    plan.kind === 'transit'
    && plan.legs.some((leg) => leg.mode === 'bus' && leg.routeId === 'USEFUL')
  )));

  graph.spotStops.set('ORIGIN', [{ stopIndex: 1, walkMeters: 500 }]);
  const alreadyConnected = planCandidates({
    origin: { lat: 36, lng: 129.2998, name: '출발지', spotId: 'ORIGIN' },
    destination: { lat: 36, lng: 129.3101, name: '목적지' },
    departAtSeconds: 12 * 3600,
    graph,
    weights: buildWeights({ walkingPreference: 'moderate', budget: 'low', taxiMode: 'blocked' }),
    walkSpeed: WALK_PROFILES.normal,
    at: NOON,
  });
  assert.equal(alreadyConnected.diagnostics.originRescue, undefined);
});

test('양포항에서 800번과 306번을 이용하는 시외버스터미널 경로를 구조한다', () => {
  const spotsPayload = JSON.parse(readFileSync(
    new URL('../public/data/pohang-tour-spots.json', import.meta.url),
    'utf8',
  ));
  const graph = hydrateGraph(JSON.parse(readFileSync(
    new URL('../public/data/pohang-transit-graph.json', import.meta.url),
    'utf8',
  )));
  const originSpot = spotsPayload.spots.find(
    (spot) => spot.id === 'locgo-a6f04d9dd5eacc5556a7cfaba223d729',
  );
  const destinationSpot = spotsPayload.spots.find(
    (spot) => spot.id === 'locgo-be674b29b4c66ddd3c760dddae917f78',
  );
  const result = planCandidates({
    origin: { ...originSpot, spotId: originSpot.id },
    destination: { ...destinationSpot, spotId: destinationSpot.id },
    departAtSeconds: 21 * 3600 + 25 * 60,
    graph,
    weights: buildWeights({ walkingPreference: 'moderate', budget: 'low', taxiMode: 'blocked' }),
    walkSpeed: WALK_PROFILES.normal,
    at: new Date(2026, 8, 12, 21, 25, 0),
  });
  const matching = result.plans.find((plan) => {
    const buses = plan.legs.filter((leg) => leg.mode === 'bus');
    return buses.length === 2
      && buses[0].boardStop.stopId === 'PHB350090101'
      && buses[0].alightStop.stopId === 'PHB350087027'
      && buses[1].boardStop.stopId === 'PHB350087027'
      && buses[1].alightStop.stopId === 'PHB350092023';
  });

  assert.equal(result.diagnostics.originRescue, true);
  assert.ok(matching);
});

test('미래 예약 시각은 새로고침해도 유지한다', () => {
  assert.deepEqual(
    resolveDepartureTime('21:10', new Date(2026, 8, 12, 20, 34, 0)),
    { mode: 'scheduled', value: '21:10' },
  );
});

// ---------------------------------------------------------------------------

section('geo.js — 거리 계산');

test('haversine: 포항역→죽도시장이 약 2.58km', () => {
  const meters = haversineMeters(POHANG_STATION, JUKDO_MARKET);
  // 평면 근사로 독립 검산 (구현을 그대로 믿지 않기 위해):
  //   Δ위도 0.0154° × 111,320 = 1,714m
  //   Δ경도 0.0215° × 111,320 × cos(36.02°) = 1,936m
  //   √(1714² + 1936²) = 2,586m
  // 이 거리에서는 평면 근사와 대권거리가 0.1% 이내로 일치해야 한다.
  assert.ok(meters > 2500 && meters < 2660, `${Math.round(meters)}m는 예상 범위 밖`);
});

test('haversine: 평면 근사와 0.5% 이내로 일치한다', () => {
  // 짧은 거리에서 haversine은 평면 피타고라스와 사실상 같아야 한다.
  // 두 방식이 어긋나면 라디안 변환이나 반지름 상수가 틀린 것이다.
  const a = POHANG_STATION;
  const b = JUKDO_MARKET;
  const meanLat = ((a.lat + b.lat) / 2) * (Math.PI / 180);
  const flat = Math.hypot(
    (b.lat - a.lat) * 111320,
    (b.lng - a.lng) * 111320 * Math.cos(meanLat),
  );
  const great = haversineMeters(a, b);
  assert.ok(Math.abs(flat - great) / great < 0.005, `평면 ${Math.round(flat)}m vs 대권 ${Math.round(great)}m`);
});

test('haversine: 같은 지점은 0m', () => {
  assert.equal(haversineMeters(POHANG_STATION, POHANG_STATION), 0);
});

test('haversine: 대칭이다', () => {
  const forward = haversineMeters(POHANG_STATION, HOMIGOT);
  const backward = haversineMeters(HOMIGOT, POHANG_STATION);
  assert.ok(Math.abs(forward - backward) < 0.001);
});

test('haversine: 좌표가 없으면 Infinity', () => {
  assert.equal(haversineMeters(null, POHANG_STATION), Number.POSITIVE_INFINITY);
  assert.equal(haversineMeters({ lat: NaN, lng: 1 }, POHANG_STATION), Number.POSITIVE_INFINITY);
});

test('walkMeters: 직선거리에 우회계수가 곱해진다', () => {
  const straight = haversineMeters(POHANG_STATION, JUKDO_MARKET);
  const walking = walkMeters(POHANG_STATION, JUKDO_MARKET);
  assert.ok(Math.abs(walking - straight * DETOUR_FACTOR) < 0.001);
  assert.ok(walking > straight, '보행 거리는 직선거리보다 길어야 한다');
});

test('walkSeconds: 보통 속도로 670m는 10분', () => {
  const seconds = walkSeconds(670, WALK_PROFILES.normal);
  assert.ok(Math.abs(seconds - 600) < 1, `${seconds}초`);
});

test('walkSeconds: 빠른 속도가 느린 속도보다 짧다', () => {
  assert.ok(walkSeconds(1000, WALK_PROFILES.fast) < walkSeconds(1000, WALK_PROFILES.normal));
  assert.ok(walkSeconds(1000, WALK_PROFILES.normal) < walkSeconds(1000, WALK_PROFILES.slow));
});

test('walkSeconds: 잘못된 입력은 기본 속도로 대체', () => {
  assert.equal(walkSeconds(670, 0), walkSeconds(670, WALK_PROFILES.normal));
  assert.equal(walkSeconds(670, NaN), walkSeconds(670, WALK_PROFILES.normal));
  assert.equal(walkSeconds(-5), 0);
});

test('withinBox: 반경 판정이 haversine과 대체로 일치', () => {
  const near = { lat: 36.018, lng: 129.344 };
  assert.ok(withinBox(near, POHANG_STATION, 500));
  assert.ok(!withinBox(HOMIGOT, POHANG_STATION, 500));
});

test('boundsOf: 유효한 좌표만 감싼다', () => {
  const box = boundsOf([POHANG_STATION, JUKDO_MARKET, { lat: NaN, lng: 0 }, null]);
  assert.equal(box.minLat, POHANG_STATION.lat);
  assert.equal(box.maxLat, JUKDO_MARKET.lat);
  assert.equal(boundsOf([]), null);
});

test('interpolatePath: 양 끝점을 포함한다', () => {
  const points = interpolatePath(POHANG_STATION, JUKDO_MARKET, 500);
  assert.ok(points.length >= 2);
  assert.ok(Math.abs(points[0].lat - POHANG_STATION.lat) < 1e-9);
  assert.ok(Math.abs(points.at(-1).lat - JUKDO_MARKET.lat) < 1e-9);
});

// ---------------------------------------------------------------------------

section('split-patterns.mjs — 상·하행 분리');

/** 한 방향으로 쭉 가는 정류장 열을 만든다. */
function makeLine(count, { startLat = 36.0, lng = 129.3, step = 0.005, prefix = 'S' } = {}) {
  return Array.from({ length: count }, (_, i) => ({
    stopId: `${prefix}${i}`,
    name: `정류장${i}`,
    lat: startLat + i * step,
    lng,
    order: i + 1,
  }));
}

test('direction 필드가 있으면 그걸로 분리한다 (confidence high)', () => {
  const up = makeLine(10, { prefix: 'U' }).map((s) => ({ ...s, direction: 0 }));
  const down = makeLine(10, { prefix: 'D', lng: 129.3005 }).map((s) => ({ ...s, direction: 1 }));
  // 실제 API처럼 섞어서 넣는다.
  const mixed = up.flatMap((s, i) => [s, down[i]]);

  const patterns = splitPatterns(mixed);
  assert.equal(patterns.length, 2);
  assert.ok(patterns.every((p) => p.confidence === 'high'));
  assert.ok(patterns.every((p) => p.routable));
  assert.equal(patterns[0].stops.length, 10);
  assert.equal(patterns[1].stops.length, 10);
  // 각 패턴은 한 방향만 담아야 한다.
  assert.ok(patterns[0].stops.every((s) => s.direction === patterns[0].stops[0].direction));
});

section('pedestrianAccess.js — OSM 보행 허용·fallback 경계');

test('OSM 보행 제한: foot=no는 blocked이며 fallback하지 않는다', () => {
  const access = classifyPedestrianAccess({ highway: 'residential', foot: 'no' });
  assert.equal(access.status, PEDESTRIAN_ACCESS.BLOCKED);
  const walking = resolveWalkingSegment(POHANG_STATION, JUKDO_MARKET, {
    pedestrianResolver: () => access,
  });
  assert.equal(walking.usable, false);
  assert.equal(walking.meters, Number.POSITIVE_INFINITY);
});

test('OSM 보행 제한: foot=yes는 일반 access=private보다 우선한다', () => {
  const access = classifyPedestrianAccess({ highway: 'service', access: 'private', foot: 'yes' });
  assert.equal(access.status, PEDESTRIAN_ACCESS.ALLOWED);
});

test('OSM 보행 제한: motorway는 foot=yes여도 blocked다', () => {
  const access = classifyPedestrianAccess({ highway: 'motorway', foot: 'yes' });
  assert.equal(access.status, PEDESTRIAN_ACCESS.BLOCKED);
});

test('OSM 보행 제한: 물리 장벽은 foot 태그가 없으면 blocked다', () => {
  const access = classifyPedestrianAccess({ barrier: 'fence' });
  assert.equal(access.status, PEDESTRIAN_ACCESS.BLOCKED);
  assert.equal(access.reason, 'barrier=fence');
});

test('OSM 보행 제한: gate는 제한 태그가 없으면 통행 불가로 단정하지 않는다', () => {
  const access = classifyPedestrianAccess({ barrier: 'gate' });
  assert.equal(access.status, PEDESTRIAN_ACCESS.UNKNOWN);
});

test('OSM 보행 제한: 명시 정보가 없는 일반 도로만 unknown fallback한다', () => {
  const access = classifyPedestrianAccess({ highway: 'residential' });
  assert.equal(access.status, PEDESTRIAN_ACCESS.UNKNOWN);
  const walking = resolveWalkingSegment(POHANG_STATION, JUKDO_MARKET, {
    pedestrianResolver: () => access,
  });
  assert.equal(walking.usable, true);
  assert.equal(walking.source, 'fallback');
  assert.equal(walking.status, 'unknown');
});

test('OSM 보행 제한: 검증된 경로는 OSM 거리와 좌표를 사용한다', () => {
  const coordinates = [[36.0179, 129.3435], [36.02, 129.35], [36.0333, 129.365]];
  const walking = resolveWalkingSegment(POHANG_STATION, JUKDO_MARKET, {
    pedestrianResolver: () => ({ status: 'allowed', meters: 3100, coordinates }),
  });
  assert.equal(walking.usable, true);
  assert.equal(walking.source, 'osm');
  assert.equal(walking.meters, 3100);
  assert.deepEqual(walking.coordinates, coordinates);
});

test('OSM 보행 제한: 직선거리보다 짧은 비정상 OSM 결과는 사용하지 않는다', () => {
  const walking = resolveWalkingSegment(POHANG_STATION, JUKDO_MARKET, {
    pedestrianResolver: () => ({ status: 'allowed', meters: 100 }),
  });
  assert.equal(walking.source, 'fallback');
  assert.equal(walking.status, 'unknown');
});

test('OSM 보행 제한: blocked 구간이 포함된 도보 경로 후보는 제거된다', () => {
  const plan = materializePlan({
    kind: 'walk',
    steps: [{ type: 'walk', from: POHANG_STATION, to: JUKDO_MARKET }],
  }, {
    graph: {},
    departAtSeconds: 12 * 3600,
    walkSpeed: WALK_PROFILES.normal,
    pedestrianResolver: () => ({ status: 'blocked', reason: 'foot=no' }),
    at: NOON,
  });
  assert.equal(plan, null);
});

section('split-patterns.mjs — 상·하행 분리 계속');

test('연속 order의 방향 전환 정류장을 이전 방향 종점으로 공유한다', () => {
  const up = makeLine(5, { prefix: 'U' }).map((stop, index) => ({
    ...stop,
    order: index + 1,
    direction: 0,
  }));
  const down = makeLine(5, { prefix: 'D', lng: 129.3005 }).map((stop, index) => ({
    ...stop,
    order: index + 6,
    direction: 1,
  }));

  const patterns = splitPatterns([...up, ...down]);
  assert.equal(patterns.length, 2);
  assert.equal(patterns[0].stops.at(-1).stopId, 'D0');
  assert.equal(patterns[0].stops.length, 6);
  assert.equal(patterns[1].stops.length, 5);
});

test('direction이 일부만 있으면 신뢰하지 않는다', () => {
  const stops = makeLine(10).map((s, i) => ({ ...s, direction: i < 5 ? 0 : null }));
  const patterns = splitPatterns(stops);
  // 필드 분리를 쓰지 않았으므로 high가 아니어야 한다.
  assert.ok(patterns.every((p) => p.confidence !== 'high'));
});

test('중복 order로 분리한다 (confidence medium)', () => {
  const up = makeLine(12, { prefix: 'U', lng: 129.3 });
  const down = makeLine(12, { prefix: 'D', lng: 129.3006 });
  // 상·하행이 각자 1..12 번호를 가지고 교차 반환된 상황.
  const mixed = up.flatMap((s, i) => [{ ...s, direction: null }, { ...down[i], direction: null }]);

  const patterns = splitPatterns(mixed);
  assert.equal(patterns.length, 2, `패턴이 ${patterns.length}개`);
  assert.ok(patterns.every((p) => p.routable));
  assert.equal(patterns[0].stops.length + patterns[1].stops.length, 24);
});

test('접힘점으로 분리한다 (1..N 단일 번호)', () => {
  // 20개를 올라갔다가 같은 길을 되돌아오는 왕복 노선. order는 1..40 연속.
  const outbound = makeLine(20, { prefix: 'A', lng: 129.3 });
  const inbound = [...outbound]
    .reverse()
    .map((s, i) => ({
      ...s,
      stopId: `B${i}`,
      lng: 129.3 + 0.0005, // 맞은편 정류장 (약 45m)
      order: 21 + i,
    }));
  const stops = [...outbound, ...inbound].map((s) => ({ ...s, direction: null }));

  const patterns = splitPatterns(stops);
  assert.equal(patterns.length, 2, `패턴이 ${patterns.length}개`);
  assert.ok(patterns.every((p) => p.routable));
  assert.ok(patterns[0].stops.length >= 15, `상행 ${patterns[0].stops.length}개`);
  assert.ok(patterns[1].stops.length >= 15, `하행 ${patterns[1].stops.length}개`);
});

test('분리 불가능하면 routable false로 제외한다', () => {
  // 방향 정보도 없고 중복도 없고 되돌아오지도 않는 짧은 열.
  const stops = makeLine(4).map((s) => ({ ...s, direction: null }));
  const patterns = splitPatterns(stops);
  assert.equal(patterns.length, 1);
  assert.equal(patterns[0].confidence, 'low');
  assert.equal(patterns[0].routable, false, '분리 실패 패턴은 라우팅에서 제외되어야 한다');
});

test('수동 보정(splitAtOrder)이 자동 판정보다 우선한다', () => {
  const stops = makeLine(20).map((s) => ({ ...s, direction: 0 }));
  const patterns = splitPatterns(stops, { splitAtOrder: 11 });
  assert.equal(patterns.length, 2);
  assert.ok(patterns.every((p) => p.confidence === 'high'));
  assert.equal(patterns[0].stops.length, 11);
  assert.equal(patterns[1].stops.length, 10);
});

test('정류장이 2개 미만이면 빈 배열', () => {
  assert.deepEqual(splitPatterns([]), []);
  assert.deepEqual(splitPatterns([{ stopId: 'A', order: 1, lat: 36, lng: 129 }]), []);
});

test('order가 없는 정류장은 무시한다', () => {
  const stops = [
    ...makeLine(6).map((s) => ({ ...s, direction: 0 })),
    { stopId: 'X', name: '깨진 정류장', lat: 36, lng: 129, order: null },
  ];
  const patterns = splitPatterns(stops);
  const total = patterns.reduce((sum, p) => sum + p.stops.length, 0);
  assert.equal(total, 6);
});

test('모든 패턴의 정류장은 order 오름차순', () => {
  const up = makeLine(10, { prefix: 'U' }).map((s) => ({ ...s, direction: 0 }));
  const down = makeLine(10, { prefix: 'D', lng: 129.3005 }).map((s) => ({ ...s, direction: 1 }));
  const shuffled = [...up, ...down].sort(() => Math.random() - 0.5);

  splitPatterns(shuffled).forEach((pattern) => {
    for (let i = 1; i < pattern.stops.length; i += 1) {
      assert.ok(
        pattern.stops[i].order >= pattern.stops[i - 1].order,
        `order 역전: ${pattern.stops[i - 1].order} → ${pattern.stops[i].order}`,
      );
    }
  });
});

// ---------------------------------------------------------------------------

section('fare.js — 요금');

test('택시: 기본거리 이내는 기본요금', () => {
  assert.equal(taxiFare(TAXI_FARE.baseMeters, { at: NOON }), TAXI_FARE.baseKrw);
  assert.equal(taxiFare(500, { at: NOON }), TAXI_FARE.baseKrw);
});

test('택시: 포항 최신 요율 상수가 적용된다', () => {
  assert.equal(TAXI_FARE.baseKrw, 4500);
  assert.equal(TAXI_FARE.baseMeters, 1700);
  assert.equal(TAXI_FARE.perMeters, 128);
  assert.equal(TAXI_FARE.idleSecondsPerStep, 30);
});

test('택시: 거리요금이 계단식으로 붙는다', () => {
  const base = TAXI_FARE.baseMeters;
  const step = TAXI_FARE.perMeters;
  // 한 계단 직전까지는 기본요금
  assert.equal(taxiFare(base + step - 1, { at: NOON }), TAXI_FARE.baseKrw);
  // 한 계단 넘으면 추가
  assert.equal(taxiFare(base + step, { at: NOON }), TAXI_FARE.baseKrw + TAXI_FARE.perStepKrw);
});

test('택시: 거리에 대해 단조증가', () => {
  let previous = 0;
  for (let meters = 0; meters <= 20000; meters += 500) {
    const fare = taxiFare(meters, { at: NOON });
    assert.ok(fare >= previous, `${meters}m에서 역전`);
    previous = fare;
  }
});

test('택시: 심야에는 할증이 붙는다', () => {
  const day = taxiFare(5000, { at: NOON });
  const night = taxiFare(5000, { at: MIDNIGHT });
  assert.ok(night > day, `주간 ${day} vs 심야 ${night}`);
});

test('버스: 무료환승 창 안이면 한 번만 낸다', () => {
  const withinWindow = (BUS_FARE.freeTransferWindowMinutes - 5) * 60;
  assert.equal(busFare(1), BUS_FARE.adultCardKrw);
  assert.equal(busFare(2, [withinWindow]), BUS_FARE.adultCardKrw);
});

test('버스: 무료환승 창을 넘기면 두 번 낸다', () => {
  const beyondWindow = (BUS_FARE.freeTransferWindowMinutes + 5) * 60;
  assert.equal(busFare(2, [beyondWindow]), BUS_FARE.adultCardKrw * 2);
});

test('버스: 연장 환승 노선은 90분 경계를 적용한다', () => {
  assert.equal(busFare(2, [89 * 60], { transferRouteNumbers: ['700'] }), BUS_FARE.adultCardKrw);
  assert.equal(busFare(2, [91 * 60], { transferRouteNumbers: ['700'] }), BUS_FARE.adultCardKrw * 2);
});

test('버스: 마을버스는 2시간 경계를 적용한다', () => {
  assert.equal(busFare(2, [119 * 60], { transferRouteTypes: ['마을버스'] }), BUS_FARE.adultCardKrw);
  assert.equal(busFare(2, [121 * 60], { transferRouteTypes: ['마을버스'] }), BUS_FARE.adultCardKrw * 2);
});

test('버스: 무료환승 횟수를 초과하면 추가 요금', () => {
  const within = (BUS_FARE.freeTransferWindowMinutes - 5) * 60;
  const fare = busFare(3, [within, within]);
  const expected = (3 - BUS_FARE.freeTransferCount) * BUS_FARE.adultCardKrw;
  assert.equal(fare, expected);
});

// ---------------------------------------------------------------------------

section('busTiming.js — ★ 실패사례 1: 못 타는 버스');

test('실시간 승차 표시는 버스 남은시간과 도보 후 대기를 분리한다', () => {
  const timing = firstBoardingTiming([
    { mode: 'walk', seconds: 5 * 60 },
    { mode: 'wait', seconds: 16 * 60, source: 'realtime' },
    { mode: 'bus', seconds: 20 * 60 },
  ]);
  assert.equal(timing.busArrivalSeconds, 21 * 60);
  assert.equal(timing.accessWalkSeconds, 5 * 60);
  assert.equal(timing.stationWaitSeconds, 16 * 60);
});

test('API 재호출 없이 경과시간만큼 첫 버스 남은시간을 줄인다', () => {
  const timing = firstBoardingTiming([
    { mode: 'walk', seconds: 5 * 60 },
    { mode: 'wait', seconds: 16 * 60, source: 'realtime' },
  ], 2 * 60);
  assert.equal(timing.busArrivalSeconds, 19 * 60);
  assert.equal(timing.stationWaitSeconds, 16 * 60);
});

test('parseServiceTime: "0530" → 5시간 30분', () => {
  assert.equal(parseServiceTime('0530'), 5 * 3600 + 30 * 60);
  assert.equal(parseServiceTime('2230'), 22 * 3600 + 30 * 60);
  assert.equal(parseServiceTime(''), null);
  assert.equal(parseServiceTime('9999'), null);
});

test('★ 20분 걸어가는데 3분 뒤 오는 버스는 놓친 것으로 처리한다', () => {
  // 사용자가 지적한 바로 그 상황.
  const now = 10 * 3600;
  const walkSecondsToStop = 20 * 60;
  const headwaySeconds = 20 * 60;

  const result = evaluateBoarding({
    arriveAtStopSeconds: now + walkSecondsToStop,
    departures: [
      { etaSeconds: now + 3 * 60, source: 'realtime', confidence: 'high' },
      { etaSeconds: now + 23 * 60, source: 'headway-after-realtime', confidence: 'medium' },
    ],
    bufferSeconds: 60,
  });

  assert.equal(result.missedCount, 1, '3분 뒤 차는 놓친 것으로 세어야 한다');
  assert.equal(result.boardSeconds, now + 23 * 60, '다음 차를 타야 한다');
  assert.ok(result.feasible);
  void headwaySeconds;
});

test('★ 도보 시간이 충분하면 그 버스를 탄다', () => {
  const now = 10 * 3600;
  const result = evaluateBoarding({
    arriveAtStopSeconds: now + 60, // 1분이면 도착
    departures: [{ etaSeconds: now + 5 * 60, source: 'realtime', confidence: 'high' }],
    bufferSeconds: 60,
  });
  assert.equal(result.missedCount, 0);
  assert.equal(result.boardSeconds, now + 5 * 60);
  assert.equal(result.waitSeconds, 4 * 60);
});

test('★ 버퍼가 승차 가능성을 가른다 (딱 맞춰 도착 = 놓침)', () => {
  const now = 10 * 3600;
  // 버스가 오는 바로 그 순간 정류장 도착 → 버퍼 때문에 못 탄다.
  const result = evaluateBoarding({
    arriveAtStopSeconds: now + 5 * 60,
    departures: [
      { etaSeconds: now + 5 * 60, source: 'realtime', confidence: 'high' },
      { etaSeconds: now + 25 * 60, source: 'headway', confidence: 'medium' },
    ],
    bufferSeconds: 60,
  });
  assert.equal(result.missedCount, 1, '딱 맞춰 도착하는 계획은 실제로는 놓치는 계획이다');
});

test('탈 수 있는 차가 하나도 없으면 feasible=false', () => {
  const result = evaluateBoarding({
    arriveAtStopSeconds: 10 * 3600 + 3600,
    departures: [{ etaSeconds: 10 * 3600, source: 'realtime', confidence: 'high' }],
  });
  assert.equal(result.feasible, false);
  assert.equal(result.boardSeconds, null);
});

test('nextDepartures: 실시간이 없으면 배차간격으로 투영한다', () => {
  const now = 10 * 3600;
  const { departures, closed } = nextDepartures(now, {
    arrivals: null,
    intervalMinutes: 20,
    firstBusTime: '0530',
    lastBusTime: '2230',
  }, 3);

  assert.equal(closed, false);
  assert.equal(departures.length, 3);
  assert.equal(departures[0].source, 'headway');
  assert.equal(departures[0].etaSeconds, now + 10 * 60);
  assert.equal(departures[1].etaSeconds, now + 30 * 60);
});

test('nextDepartures: 저빈도 노선의 정적 기대 대기는 20분을 넘기지 않는다', () => {
  const now = 10 * 3600;
  const { departures } = nextDepartures(now, {
    intervalMinutes: 60,
    firstBusTime: '0530',
    lastBusTime: '2230',
  }, 2);
  assert.equal(departures[0].etaSeconds, now + 20 * 60);
  assert.equal(departures[1].etaSeconds, now + 80 * 60);
});

test('nextDepartures: 배차간격을 모르면 신뢰도가 low', () => {
  const { departures } = nextDepartures(10 * 3600, {
    intervalMinutes: null,
    firstBusTime: '0530',
    lastBusTime: '2230',
  }, 2);
  assert.ok(departures.every((d) => d.confidence === 'low'));
});

test('nextDepartures: 실시간 뒤를 배차간격으로 이어붙인다', () => {
  const now = 10 * 3600;
  const { departures } = nextDepartures(now, {
    arrivals: [{ arrivalSeconds: 180 }],
    intervalMinutes: 20,
    firstBusTime: '0530',
    lastBusTime: '2230',
  }, 3);

  assert.equal(departures[0].source, 'realtime');
  assert.equal(departures[0].etaSeconds, now + 180);
  assert.equal(departures[1].source, 'headway-after-realtime');
  assert.equal(departures[1].etaSeconds, now + 180 + 20 * 60);
});

test('nextDepartures: 실시간 도착은 정류장 도착시각이 아니라 API 조회시각을 기준으로 한다', () => {
  const queryTime = 10 * 3600;
  const arriveAtStop = queryTime + 10 * 60;
  const { departures } = nextDepartures(arriveAtStop, {
    arrivals: [{ arrivalSeconds: 180 }],
    realtimeBaseSeconds: queryTime,
    intervalMinutes: 20,
    firstBusTime: '0530',
    lastBusTime: '2230',
  }, 1);
  assert.equal(departures[0].etaSeconds, queryTime + 180);
  assert.equal(evaluateBoarding({
    arriveAtStopSeconds: arriveAtStop,
    departures,
  }).feasible, false);
});

test('nextDepartures: 운행 시간대 밖이면 closed', () => {
  const { closed } = nextDepartures(3 * 3600, { // 새벽 3시
    intervalMinutes: 20,
    firstBusTime: '0530',
    lastBusTime: '2230',
  });
  assert.equal(closed, true);
});

test('estimateRideSeconds: 거리와 정류장 수에 대해 단조증가', () => {
  const base = estimateRideSeconds({ meters: 5000, stopCount: 10 }).seconds;
  assert.ok(estimateRideSeconds({ meters: 8000, stopCount: 10 }).seconds > base);
  assert.ok(estimateRideSeconds({ meters: 5000, stopCount: 20 }).seconds > base);
});

test('estimateRideSeconds: 정류장 간격이 넓으면 시외 속도를 쓴다', () => {
  const urban = estimateRideSeconds({ meters: 10000, stopCount: 20, meanSpacingMeters: 500 });
  const rural = estimateRideSeconds({ meters: 10000, stopCount: 5, meanSpacingMeters: 2000 });
  assert.ok(rural.speedKmh > urban.speedKmh);
});

test('estimateRideSeconds: 보정값이 있으면 그걸 쓴다', () => {
  const result = estimateRideSeconds({
    meters: 10000,
    stopCount: 10,
    routeType: '일반버스',
    calibration: { 일반버스: { speedKmh: 30, sampleCount: 10 } },
  });
  assert.equal(result.source, 'calibrated');
  assert.equal(result.speedKmh, 30);
});

test('estimateRideSeconds: 표본이 부족한 보정값은 무시한다', () => {
  const result = estimateRideSeconds({
    meters: 10000,
    stopCount: 10,
    routeType: '일반버스',
    calibration: { 일반버스: { speedKmh: 30, sampleCount: 2 } },
  });
  assert.equal(result.source, 'default');
});

test('estimateRideSeconds: 같은 구간이면 급행이 간선보다 빠르다', () => {
  const express = estimateRideSeconds({
    meters: 10000, stopCount: 20, meanSpacingMeters: 500, routeType: '급행버스',
  });
  const trunk = estimateRideSeconds({
    meters: 10000, stopCount: 20, meanSpacingMeters: 500, routeType: '간선버스',
  });
  assert.ok(express.seconds < trunk.seconds);
});

section('vehicleDirection.js — 선택 경로 방향 차량 필터');

test('승차 정류장으로 접근 중인 차량만 남기고 반대 방향·통과 차량은 제외한다', () => {
  const graph = {
    stops: [
      { stopId: 'OUT-1' }, { stopId: 'OUT-2' }, { stopId: 'OUT-3' }, { stopId: 'OUT-4' },
      { stopId: 'IN-1' }, { stopId: 'IN-2' }, { stopId: 'IN-3' }, { stopId: 'IN-4' },
    ],
    routes: [{
      routeId: 'R302',
      patterns: [
        { stopIdx: [0, 1, 2, 3] },
        { stopIdx: [4, 5, 6, 7] },
      ],
    }],
  };
  const plan = {
    legs: [{
      mode: 'bus',
      routeId: 'R302',
      routeIndex: 0,
      patternIndex: 0,
      boardSeq: 2,
    }],
  };
  const vehicles = [
    { vehicleNumber: 'approaching', routeId: 'R302', stopId: 'OUT-2' },
    { vehicleNumber: 'at-stop', routeId: 'R302', stopId: 'OUT-3' },
    { vehicleNumber: 'passed', routeId: 'R302', stopId: 'OUT-4' },
    { vehicleNumber: 'opposite', routeId: 'R302', stopId: 'IN-2' },
    { vehicleNumber: 'other-route', routeId: 'R900', stopId: 'OUT-2' },
  ];

  assert.deepEqual(
    filterApproachingVehicles(vehicles, plan, graph).map((vehicle) => vehicle.vehicleNumber),
    ['approaching', 'at-stop'],
  );
});

// ---------------------------------------------------------------------------

section('cost.js — ★ 실패사례 2·3·4: 가중 모델');

/** 비용 계산만 검증하기 위한 최소 경로 객체. */
function fakePlan({
  inVehicleMin = 0, waitMin = 0, walkMin = 0, scenic = 0,
  transfers = 0, busKrw = 0, taxiKrw = 0,
}) {
  return {
    legs: walkMin > 0 ? [{ mode: 'walk', seconds: walkMin * 60, scenicScore: scenic }] : [],
    inVehicleSeconds: inVehicleMin * 60,
    waitSeconds: waitMin * 60,
    walkSeconds: walkMin * 60,
    transfers,
    busFareKrw: busKrw,
    taxiFareKrw: taxiKrw,
  };
}

const MODERATE = buildWeights({ walkingPreference: 'moderate', budget: 'low', taxiAllowed: false });

test('택시 설정은 비허용·억제·허용을 구분하고 이전 boolean 설정도 이관한다', () => {
  assert.equal(buildWeights({ taxiMode: 'blocked' }).taxiMode, 'blocked');
  assert.equal(buildWeights({ taxiMode: 'discouraged' }).taxiMode, 'discouraged');
  assert.equal(buildWeights({ taxiMode: 'allowed' }).taxiMode, 'allowed');
  assert.equal(buildWeights({ taxiAllowed: false }).taxiMode, 'discouraged');
  assert.equal(buildWeights({ taxiAllowed: true }).taxiMode, 'allowed');
});

test('★ 실패사례 2: 택시 15분/6천원이 2시간 버스를 이긴다', () => {
  // 택시를 허용하지 않은(억제 ×3.0) 상태에서도 이겨야 한다.
  const taxi = fakePlan({ inVehicleMin: 15, taxiKrw: 6000 });
  const bus = fakePlan({ inVehicleMin: 95, waitMin: 15, walkMin: 10, busKrw: BUS_FARE.adultCardKrw });

  const taxiCost = generalizedCost(taxi, MODERATE);
  const busCost = generalizedCost(bus, MODERATE);
  assert.ok(taxiCost < busCost, `택시 ${Math.round(taxiCost)} vs 버스 ${Math.round(busCost)}`);
});

test('★ 실패사례 2: 택시를 허용하면 차이가 더 벌어진다', () => {
  const allowed = buildWeights({ walkingPreference: 'moderate', budget: 'low', taxiAllowed: true });
  const taxi = fakePlan({ inVehicleMin: 15, taxiKrw: 6000 });
  const bus = fakePlan({ inVehicleMin: 95, waitMin: 15, walkMin: 10, busKrw: BUS_FARE.adultCardKrw });

  const ratio = generalizedCost(bus, allowed) / generalizedCost(taxi, allowed);
  assert.ok(ratio > 2, `허용 시 격차가 2배 이상이어야 하는데 ${ratio.toFixed(1)}배`);
});

test('★ 실패사례 3: 중간 하차 + 도보가 통승을 이긴다', () => {
  const fullRide = fakePlan({ inVehicleMin: 60, busKrw: BUS_FARE.adultCardKrw });
  const earlyAlight = fakePlan({ inVehicleMin: 20, walkMin: 10, busKrw: BUS_FARE.adultCardKrw });

  const fullCost = generalizedCost(fullRide, MODERATE);
  const earlyCost = generalizedCost(earlyAlight, MODERATE);
  assert.ok(earlyCost < fullCost, `조기하차 ${Math.round(earlyCost)} vs 통승 ${Math.round(fullCost)}`);
});

test('★ 실패사례 4: 예쁜 길 30분 도보가 대기 25분 버스를 이긴다', () => {
  const scenicWalk = fakePlan({ walkMin: 30, scenic: 0.85 });
  const bus = fakePlan({ inVehicleMin: 8, waitMin: 25, walkMin: 5, busKrw: BUS_FARE.adultCardKrw });

  const walkCost = generalizedCost(scenicWalk, MODERATE);
  const busCost = generalizedCost(bus, MODERATE);
  assert.ok(walkCost < busCost, `도보 ${Math.round(walkCost)} vs 버스 ${Math.round(busCost)}`);
});

test('경관 점수가 도보 저항을 낮추되 하한 아래로는 안 간다', () => {
  const plain = effectiveWalkAversion(1.3, 0.6, 0);
  const pretty = effectiveWalkAversion(1.3, 0.6, 0.85);
  const perfect = effectiveWalkAversion(1.3, 0.6, 1);

  assert.equal(plain, 1.3);
  assert.ok(pretty < plain, '예쁜 길은 덜 힘들어야 한다');
  assert.ok(perfect >= 0.4, '아무리 예뻐도 걷기가 공짜가 되면 안 된다');
});

section('cost.js — 퇴화 방지 (모델이 "무조건 걸어라"가 되면 안 된다)');

test('밋밋한 30분 도보는 대기 5분 버스에 진다', () => {
  const uglyWalk = fakePlan({ walkMin: 30, scenic: 0.1 });
  const bus = fakePlan({ inVehicleMin: 8, waitMin: 5, walkMin: 5, busKrw: BUS_FARE.adultCardKrw });

  const walkCost = generalizedCost(uglyWalk, MODERATE);
  const busCost = generalizedCost(bus, MODERATE);
  assert.ok(busCost < walkCost, `버스 ${Math.round(busCost)} vs 도보 ${Math.round(walkCost)}`);
});

test('"최소 걷기"는 30분 도보를 상한 위반으로 걸러낸다', () => {
  const minimal = buildWeights({ walkingPreference: 'low', budget: 'low' });
  const longWalk = fakePlan({ walkMin: 30, scenic: 0.9 });
  assert.equal(violatesWalkLimits(longWalk, minimal), true);

  const generous = buildWeights({ walkingPreference: 'high', budget: 'low' });
  assert.equal(violatesWalkLimits(longWalk, generous), false);
});

test('"최대한 절약"은 6천원 택시보다 2시간 버스를 고른다', () => {
  // 빠듯한 예산을 존중해야 한다. 이게 뒤집히면 절약 옵션이 무의미해진다.
  const frugal = buildWeights({ walkingPreference: 'moderate', budget: 'free', taxiAllowed: false });
  const taxi = fakePlan({ inVehicleMin: 15, taxiKrw: 6000 });
  const bus = fakePlan({ inVehicleMin: 95, waitMin: 15, walkMin: 10, busKrw: BUS_FARE.adultCardKrw });

  assert.ok(
    generalizedCost(bus, frugal) < generalizedCost(taxi, frugal),
    '절약 예산에서는 버스가 이겨야 한다',
  );
});

test('대기 시간은 이동 시간보다 비싸다', () => {
  const waiting = fakePlan({ waitMin: 20 });
  const riding = fakePlan({ inVehicleMin: 20 });
  assert.ok(generalizedCost(waiting, MODERATE) > generalizedCost(riding, MODERATE));
});

test('환승은 페널티를 받는다', () => {
  const direct = fakePlan({ inVehicleMin: 30, busKrw: BUS_FARE.adultCardKrw });
  const oneTransfer = { ...fakePlan({ inVehicleMin: 30, busKrw: BUS_FARE.adultCardKrw }), transfers: 1 };
  assert.ok(generalizedCost(oneTransfer, MODERATE) > generalizedCost(direct, MODERATE));
});

// ---------------------------------------------------------------------------

section('labels.js — ★ 실패사례 5: 다양한 선택지');

test('택시 지배 규칙: 시간이 절반 이하면 카드를 발행한다', () => {
  const taxi = { totalSeconds: 15 * 60, fareKrw: 6400 };
  const transit = { totalSeconds: 120 * 60, fareKrw: 1500 };
  const advantage = taxiAdvantage(taxi, transit);

  assert.ok(advantage, '택시 우위가 감지되어야 한다');
  assert.equal(advantage.savedMinutes, 105);
  assert.equal(advantage.extraKrw, 4900);
});

test('택시 지배 규칙: 시간 이득이 적으면 발행하지 않는다', () => {
  const taxi = { totalSeconds: 25 * 60, fareKrw: 9000 };
  const transit = { totalSeconds: 30 * 60, fareKrw: 1500 };
  assert.equal(taxiAdvantage(taxi, transit), null);
});

test('택시 지배 규칙: 추가 비용이 너무 크면 발행하지 않는다', () => {
  const taxi = { totalSeconds: 20 * 60, fareKrw: 45000 };
  const transit = { totalSeconds: 90 * 60, fareKrw: 1500 };
  assert.equal(taxiAdvantage(taxi, transit), null);
});

test('시간 차이가 작은 서로 다른 버스는 대안으로 함께 남긴다', () => {
  const transitPlan = ({ routeId, minutes, walkMeters, alight = 'END' }) => ({
    ...fakePlan({ inVehicleMin: minutes - 10, waitMin: 5, walkMin: 5, busKrw: 1500 }),
    kind: 'transit',
    arriveAt: minutes * 60,
    totalSeconds: minutes * 60,
    fareKrw: 1500,
    walkMeters,
    scenicScore: 0,
    confidence: 'medium',
    legs: [
      { mode: 'walk', seconds: 5 * 60, meters: walkMeters, scenicScore: 0 },
      { mode: 'bus', seconds: (minutes - 10) * 60, routeId, routeNumber: routeId, boardStop: { stopId: 'START' }, alightStop: { stopId: alight } },
      { mode: 'wait', seconds: 5 * 60, source: 'headway', confidence: 'medium' },
    ],
  });
  const fastest = transitPlan({ routeId: '302', minutes: 40, walkMeters: 400 });
  const otherRoute = transitPlan({ routeId: '209', minutes: 48, walkMeters: 700 });
  const sameRouteOtherStop = transitPlan({ routeId: '302', minutes: 42, walkMeters: 450, alight: 'OTHER' });
  const sameNumberOtherId = {
    ...transitPlan({ routeId: '302-variant', minutes: 43, walkMeters: 430 }),
    legs: transitPlan({ routeId: '302-variant', minutes: 43, walkMeters: 430 }).legs.map((leg) => (
      leg.mode === 'bus' ? { ...leg, routeNumber: '302(기본)' } : leg
    )),
  };
  const tooMuchWalking = transitPlan({ routeId: '216', minutes: 45, walkMeters: 1500 });
  const tooLate = transitPlan({ routeId: '207', minutes: 58, walkMeters: 500 });

  const alternatives = selectNearbyTransitAlternatives([
    fastest, otherRoute, sameRouteOtherStop, sameNumberOtherId, tooMuchWalking, tooLate,
  ]);
  assert.deepEqual(alternatives.map((plan) => plan.legs.find((leg) => leg.mode === 'bus').routeId), ['302', '209']);

  const { cards } = rankAndLabel(alternatives, MODERATE);
  assert.ok(cards.some((plan) => (
    plan.legs.some((leg) => leg.routeId === '209')
      && plan.labels.includes(LABELS.ALTERNATIVE_BUS)
  )));

  const minimumWalking = buildWeights({ walkingPreference: 'low', taxiMode: 'blocked' });
  const lowWalkingAlternatives = selectNearbyTransitAlternatives(
    [fastest, otherRoute, sameRouteOtherStop],
    { weights: minimumWalking },
  );
  assert.deepEqual(
    lowWalkingAlternatives.map((plan) => plan.legs.find((leg) => leg.mode === 'bus').routeId),
    ['302'],
  );
});

test('최소 걷기에서 모두 상한 초과면 장거리 전구간 도보 대신 가장 덜 걷는 버스를 추천한다', () => {
  const longWalk = {
    ...fakePlan({ walkMin: 180 }), kind: 'walk', arriveAt: 180 * 60,
    totalSeconds: 180 * 60, fareKrw: 0, walkMeters: 12000, scenicScore: 0, confidence: 'high',
  };
  const transit = {
    ...fakePlan({ inVehicleMin: 70, waitMin: 20, walkMin: 30, busKrw: 1500 }),
    kind: 'transit', arriveAt: 120 * 60, totalSeconds: 120 * 60, fareKrw: 1500,
    walkMeters: 2000, scenicScore: 0, confidence: 'medium',
    legs: [
      { mode: 'walk', seconds: 30 * 60, meters: 2000, scenicScore: 0 },
      { mode: 'bus', seconds: 70 * 60, routeId: 'R1', routeNumber: '1' },
      { mode: 'wait', seconds: 20 * 60, source: 'headway' },
    ],
  };
  const weights = buildWeights({ walkingPreference: 'low', taxiMode: 'blocked' });
  const { cards } = rankAndLabel([longWalk, transit], weights);
  assert.equal(cards[0].kind, 'transit');
  assert.equal(cards.length, 1);
  assert.equal(cards[0].walkLimitFallback, true);
});

test('최소 걷기는 허용된 교통수단 중 실제 도보가 가장 짧은 경로를 추천한다', () => {
  const transitPlan = ({ routeId, minutes, walkMin }) => ({
    ...fakePlan({ inVehicleMin: minutes - walkMin - 5, waitMin: 5, walkMin, busKrw: 1500 }),
    kind: 'transit',
    arriveAt: minutes * 60,
    totalSeconds: minutes * 60,
    fareKrw: 1500,
    walkMeters: walkMin * 70,
    scenicScore: 0,
    confidence: 'medium',
    legs: [
      { mode: 'walk', seconds: walkMin * 60, meters: walkMin * 70, scenicScore: 0 },
      { mode: 'wait', seconds: 5 * 60, source: 'headway' },
      { mode: 'bus', seconds: (minutes - walkMin - 5) * 60, routeId, routeNumber: routeId },
    ],
  });
  const fasterButMoreWalking = transitPlan({ routeId: 'R1', minutes: 40, walkMin: 12 });
  const slowerButLessWalking = transitPlan({ routeId: 'R2', minutes: 68, walkMin: 4 });
  const weights = buildWeights({ walkingPreference: 'low', taxiMode: 'blocked' });

  const { cards } = rankAndLabel([fasterButMoreWalking, slowerButLessWalking], weights);

  assert.equal(cards[0].legs.find((leg) => leg.mode === 'bus').routeId, 'R2');
  assert.ok(cards[0].labels.includes(LABELS.RECOMMENDED));
});

test('걷기 상한을 모두 넘으면 장거리 전구간 도보를 대안으로 노출하지 않는다', () => {
  const walk = {
    ...fakePlan({ walkMin: 38 }), kind: 'walk', arriveAt: 38 * 60,
    totalSeconds: 38 * 60, fareKrw: 0, walkMeters: 2533, scenicScore: 0, confidence: 'high',
  };
  const transit = {
    ...fakePlan({ inVehicleMin: 4, waitMin: 5, walkMin: 42, busKrw: 1500 }),
    kind: 'transit', arriveAt: 51 * 60, totalSeconds: 51 * 60, fareKrw: 1500,
    walkMeters: 2813, scenicScore: 0, confidence: 'medium',
    legs: [
      { mode: 'walk', seconds: 42 * 60, meters: 2813, scenicScore: 0 },
      { mode: 'wait', seconds: 5 * 60, source: 'headway' },
      { mode: 'bus', seconds: 4 * 60, routeId: 'R1', routeNumber: '1' },
    ],
  };
  const weights = buildWeights({ walkingPreference: 'low', taxiMode: 'blocked' });

  const { cards } = rankAndLabel([walk, transit], weights);

  assert.equal(cards.length, 1);
  assert.equal(cards[0].kind, 'transit');
  assert.equal(cards[0].walkLimitFallback, true);
});

test('예쁜 길 산책 라벨은 많이 걷기에서만 표시한다', () => {
  const scenicWalk = {
    ...fakePlan({ walkMin: 10 }), kind: 'walk', arriveAt: 10 * 60,
    totalSeconds: 10 * 60, fareKrw: 0, walkMeters: 670, scenicScore: 0.9, confidence: 'high',
    legs: [{ mode: 'walk', seconds: 10 * 60, meters: 670, scenicScore: 0.9 }],
  };
  const moderate = rankAndLabel(
    [scenicWalk],
    buildWeights({ walkingPreference: 'moderate', taxiMode: 'blocked' }),
  );
  const high = rankAndLabel(
    [scenicWalk],
    buildWeights({ walkingPreference: 'high', taxiMode: 'blocked' }),
  );

  assert.equal(moderate.cards[0].labels.includes(LABELS.SCENIC), false);
  assert.equal(high.cards[0].labels.includes(LABELS.SCENIC), true);
});

test('같은 버스 번호 조합의 승하차 변형은 카드 하나만 표시한다', () => {
  const routeVariant = ({ minutes, walkMeters, boardStopId }) => ({
    ...fakePlan({ inVehicleMin: minutes - 10, waitMin: 5, walkMin: 5, busKrw: 1500 }),
    kind: 'transit', arriveAt: minutes * 60, totalSeconds: minutes * 60,
    fareKrw: 1500, walkMeters, scenicScore: 0, confidence: 'medium',
    legs: [
      { mode: 'walk', seconds: 5 * 60, meters: walkMeters, scenicScore: 0 },
      { mode: 'wait', seconds: 5 * 60, source: 'headway' },
      {
        mode: 'bus', seconds: (minutes - 10) * 60,
        routeId: 'R1', routeNumber: '800(기본)',
        boardStop: { stopId: boardStopId }, alightStop: { stopId: 'END' },
      },
    ],
  });
  const lessWalking = routeVariant({ minutes: 50, walkMeters: 500, boardStopId: 'A' });
  const faster = routeVariant({ minutes: 48, walkMeters: 900, boardStopId: 'B' });

  const { cards } = rankAndLabel([lessWalking, faster], MODERATE);

  assert.equal(cards.filter((plan) => (
    plan.legs.some((leg) => leg.mode === 'bus' && leg.routeNumber === '800(기본)')
  )).length, 1);
});

test('택시 억제 시 걷기 상한을 넘더라도 대중교통을 택시 혼합보다 우선한다', () => {
  const transit = {
    ...fakePlan({ inVehicleMin: 35, waitMin: 5, walkMin: 20, busKrw: 1500 }),
    kind: 'transit',
    arriveAt: 60 * 60,
    totalSeconds: 60 * 60,
    fareKrw: 1500,
    scenicScore: 0,
    confidence: 'medium',
    legs: [
      { mode: 'walk', seconds: 20 * 60, scenicScore: 0 },
      { mode: 'bus', seconds: 35 * 60 },
    ],
  };
  const hybrid = {
    ...fakePlan({ inVehicleMin: 27, waitMin: 3, walkMin: 5, busKrw: 1500, taxiKrw: 4800 }),
    kind: 'transit+taxi',
    arriveAt: 35 * 60,
    totalSeconds: 35 * 60,
    fareKrw: 6300,
    scenicScore: 0,
    confidence: 'high',
    legs: [
      { mode: 'walk', seconds: 5 * 60, scenicScore: 0 },
      { mode: 'bus', seconds: 20 * 60 },
      { mode: 'taxi', seconds: 7 * 60 },
    ],
  };
  const weights = buildWeights({ walkingPreference: 'low', budget: 'free', taxiMode: 'discouraged' });
  const { cards } = rankAndLabel([transit, hybrid], weights);

  assert.equal(cards[0].kind, 'transit');
  assert.ok(cards[0].labels.includes(LABELS.RECOMMENDED));
});

test('라벨은 중복 배정되지 않는다', () => {
  const plans = [
    { ...fakePlan({ inVehicleMin: 20, busKrw: 1500 }), kind: 'transit', arriveAt: 100, totalSeconds: 1200, fareKrw: 1500, scenicScore: 0, confidence: 'high', legs: [{ mode: 'bus', seconds: 1200 }] },
    { ...fakePlan({ inVehicleMin: 40, busKrw: 1500 }), kind: 'transit', arriveAt: 200, totalSeconds: 2400, fareKrw: 1500, scenicScore: 0, confidence: 'high', legs: [{ mode: 'bus', seconds: 2400 }] },
  ];
  const { cards } = rankAndLabel(plans, MODERATE);
  const allLabels = cards.flatMap((card) => card.labels);
  assert.equal(new Set(allLabels).size, allLabels.length, '같은 라벨이 두 번 나왔다');
});

test('추천 카드가 항상 첫 번째다', () => {
  const plans = [
    { ...fakePlan({ inVehicleMin: 40, busKrw: 1500 }), kind: 'transit', arriveAt: 300, totalSeconds: 2400, fareKrw: 1500, scenicScore: 0, confidence: 'high', legs: [{ mode: 'bus', seconds: 2400 }] },
    { ...fakePlan({ inVehicleMin: 20, busKrw: 3000 }), kind: 'transit', arriveAt: 100, totalSeconds: 1200, fareKrw: 3000, scenicScore: 0, confidence: 'high', legs: [{ mode: 'bus', seconds: 1200 }] },
  ];
  const { cards } = rankAndLabel(plans, MODERATE);
  assert.ok(cards[0].labels.includes(LABELS.RECOMMENDED));
});

section('pareto.js — 근사 중복 제거');

function paretoPlan(arriveAt, fareKrw, walkSeconds_, transfers = 0) {
  return { arriveAt, fareKrw, walkSeconds: walkSeconds_, transfers };
}

test('모든 면에서 나쁜 경로는 제거된다', () => {
  const good = paretoPlan(1000, 1500, 300);
  const bad = paretoPlan(3000, 5000, 1800); // 전부 나쁨
  const front = paretoFront([good, bad]);
  assert.ok(front.includes(good));
  assert.ok(!front.includes(bad));
});

test('트레이드오프가 있는 경로는 둘 다 남는다', () => {
  const fast = paretoPlan(1000, 8000, 300); // 빠르지만 비쌈
  const cheap = paretoPlan(4000, 1500, 300); // 느리지만 쌈
  const front = paretoFront([fast, cheap]);
  assert.equal(front.length, 2, '서로 다른 장점이 있으면 둘 다 남아야 한다');
});

test('사실상 같은 경로는 하나로 접힌다', () => {
  const a = paretoPlan(1000, 1500, 300);
  const b = paretoPlan(1060, 1600, 320); // 1분 느리고 100원 비쌈 = 사실상 같음
  const front = paretoFront([a, b]);
  assert.equal(front.length, 1, 'epsilon 안의 차이는 다른 선택지가 아니다');
  assert.ok(front.includes(a), '더 나은 쪽이 남아야 한다');
});

test('서로 조금씩 나은 근사 중복에서 한쪽만 남는다 (양쪽 소멸 금지)', () => {
  // a가 빠르고 b가 싸지만 차이가 전부 epsilon 안이다.
  // 지배 판정이 대칭이면 서로 지배해서 둘 다 사라진다 — 실제 경로를 통째로 잃는다.
  const a = paretoPlan(1000, 1600, 300);
  const b = paretoPlan(1060, 1500, 300);
  const front = paretoFront([a, b]);
  assert.equal(front.length, 1, `${front.length}개 남음 — 0개면 양쪽 소멸 버그다`);
});

test('alwaysKeep은 지배당해도 남는다', () => {
  const good = paretoPlan(1000, 1500, 300);
  const baseline = paretoPlan(5000, 9000, 3600);
  const front = paretoFront([good, baseline], { alwaysKeep: [baseline] });
  assert.ok(front.includes(baseline), '기준선 경로는 비교용으로 항상 남아야 한다');
});

test('paretoFront는 입력 순서를 보존한다', () => {
  const a = paretoPlan(1000, 8000, 300);
  const b = paretoPlan(4000, 1500, 300);
  const front = paretoFront([a, b]);
  assert.equal(front[0], a);
  assert.equal(front[1], b);
});

// ---------------------------------------------------------------------------

section('search.js — ★ 실패사례 3 통합: 중간 하차를 실제로 찾아내는가');

/**
 * 합성 노선망을 만든다.
 *
 * 노선이 동쪽으로 가다가 남쪽으로 크게 우회한 뒤 다시 동쪽으로 돌아온다.
 * 목적지는 우회 구간을 건너뛴 지점 근처다.
 *
 *   정류장 0~5:  서→동 (lat 36.000)
 *   정류장 6~15: 남쪽으로 우회했다가 복귀
 *   정류장 16~20: 다시 서→동 (lat 36.000)
 *
 * 목적지에 "가장 가까운" 정류장은 16번이지만, 5번에서 내려 걷는 게 훨씬 빠르다.
 * 최근접 정류장만 보는 라우터는 이 경로를 절대 못 찾는다.
 */
function buildDetourGraph() {
  const stops = [];
  const push = (lat, lng) => {
    stops.push([`S${stops.length}`, `정류장${stops.length}`, `${stops.length}`, lat, lng]);
  };

  for (let i = 0; i <= 5; i += 1) push(36.0, 129.3 + i * 0.006); // 0~5 동진
  for (let i = 1; i <= 5; i += 1) push(36.0 - i * 0.004, 129.33); // 6~10 남하
  for (let i = 1; i <= 5; i += 1) push(36.0 - 0.02 + i * 0.004, 129.334); // 11~15 북상 복귀
  for (let i = 0; i <= 4; i += 1) push(36.0, 129.336 + i * 0.006); // 16~20 동진

  const stopIdx = stops.map((_, i) => i);
  const cumMeters = [0];
  for (let i = 1; i < stops.length; i += 1) {
    const a = { lat: stops[i - 1][3], lng: stops[i - 1][4] };
    const b = { lat: stops[i][3], lng: stops[i][4] };
    cumMeters.push(Math.round(cumMeters[i - 1] + haversineMeters(a, b)));
  }

  const stopRoutes = {};
  stopIdx.forEach((index, seq) => {
    stopRoutes[index] = [[0, 0, seq]];
  });

  return hydrateGraph({
    generatedAt: '2026-01-01T00:00:00.000Z',
    cityCode: '37010',
    stats: {},
    stops,
    routes: [{
      routeId: 'R1',
      routeNumber: '100',
      routeType: '일반버스',
      firstBusTime: '0530',
      lastBusTime: '2230',
      intervalMinutes: 15,
      patterns: [{ direction: 0, stopIdx, cumMeters, confidence: 'high', routable: true }],
    }],
    stopRoutes,
    spotStops: {},
  });
}

const detourGraph = buildDetourGraph();

test('그래프 하이드레이션: 정류장과 역인덱스가 만들어진다', () => {
  assert.equal(detourGraph.stops.length, 21);
  assert.equal(detourGraph.stops[0].stopId, 'S0');
  assert.ok(detourGraph.stopRoutes.has(0));
});

test('routable=false 패턴은 역인덱스에서 제외된다', () => {
  const graph = hydrateGraph({
    stops: [['A', 'a', '1', 36.0, 129.3], ['B', 'b', '2', 36.01, 129.3]],
    routes: [{
      routeId: 'X', routeNumber: '1', patterns: [
        { direction: 0, stopIdx: [0, 1], cumMeters: [0, 1000], confidence: 'low', routable: false },
      ],
    }],
    stopRoutes: { 0: [[0, 0, 0]], 1: [[0, 0, 1]] },
    spotStops: {},
  });
  assert.equal(graph.stopRoutes.size, 0, '분리 실패 패턴으로는 경로를 만들면 안 된다');
});

test('★ 우회 노선에서 중간 하차 경로를 찾아낸다', () => {
  const origin = { lat: 36.0, lng: 129.2995, name: '출발지' };
  // 정류장 16(36.000, 129.336) 바로 위. 정류장 5는 129.330에 있다.
  const destination = { lat: 36.0015, lng: 129.3345, name: '목적지' };

  const { plans } = planCandidates({
    origin,
    destination,
    departAtSeconds: 10 * 3600,
    graph: detourGraph,
    weights: MODERATE,
    walkSpeed: WALK_PROFILES.normal,
    at: NOON,
  });

  const transit = plans.filter((plan) => plan.legs.some((leg) => leg.mode === 'bus'));
  assert.ok(transit.length > 0, '버스 경로가 하나도 없다');

  // 하차 정류장이 여러 개 후보로 나와야 한다 — 전수 스캔이 동작한다는 증거.
  const alightSeqs = new Set(
    transit.map((plan) => plan.legs.find((leg) => leg.mode === 'bus')?.alightSeq),
  );
  assert.ok(alightSeqs.size > 1, `하차 후보가 ${alightSeqs.size}개뿐 — 전수 스캔이 동작하지 않는다`);

  // 가장 좋은 버스 경로는 우회를 타지 않고 5번 근처에서 내려야 한다.
  const best = transit.reduce((a, b) => (a.arriveAt <= b.arriveAt ? a : b));
  const bestBus = best.legs.find((leg) => leg.mode === 'bus');
  assert.ok(
    bestBus.alightSeq <= 6,
    `우회 구간(6~15)을 타고 seq ${bestBus.alightSeq}까지 갔다. 조기 하차를 못 찾았다.`,
  );
});

test('★ 우회 구간 너머의 정류장도 하차 후보로 본다 (조기 종료 금지)', () => {
  // 회귀 테스트. "목적지에서 멀어지면 스캔을 끊는다"는 최적화를 넣으면 여기서 걸린다.
  //
  // 이 그래프의 노선은 seq 6~15에서 남쪽으로 우회했다가 seq 16에서 목적지 옆으로 돌아온다.
  // 멀어지는 구간에서 스캔을 끊으면 seq 16을 영영 못 본다. 실제로 이 버그가 있었고,
  // 배차 12분 노선 대신 45분 노선을 추천하는 결과로 나타났다.
  const origin = { lat: 36.0, lng: 129.2995 };
  // 정류장 16(36.000, 129.336) 바로 옆. 우회 구간 너머에 있다.
  const destination = { lat: 36.0004, lng: 129.3362 };

  const { plans } = planCandidates({
    origin,
    destination,
    departAtSeconds: 10 * 3600,
    graph: detourGraph,
    weights: MODERATE,
    walkSpeed: WALK_PROFILES.normal,
    at: NOON,
  });

  const alightSeqs = plans
    .map((plan) => plan.legs.find((leg) => leg.mode === 'bus')?.alightSeq)
    .filter((seq) => seq !== undefined);

  assert.ok(
    alightSeqs.some((seq) => seq >= 16),
    `하차 후보가 ${JSON.stringify([...new Set(alightSeqs)].sort((a, b) => a - b))} — 우회 구간 너머(seq 16+)를 못 봤다`,
  );
});

test('도보·택시 기준선은 항상 만들어진다', () => {
  const { plans } = planCandidates({
    origin: { lat: 36.0, lng: 129.2995 },
    destination: { lat: 36.0015, lng: 129.3345 },
    departAtSeconds: 10 * 3600,
    graph: detourGraph,
    weights: MODERATE,
    walkSpeed: WALK_PROFILES.normal,
    at: NOON,
  });

  assert.ok(plans.some((plan) => plan.kind === 'walk'), '도보 경로가 없다');
  assert.ok(plans.some((plan) => plan.kind === 'taxi'), '택시 경로가 없다');
});

test('택시 비허용은 택시와 버스+택시 후보를 만들지 않는다', () => {
  const blocked = buildWeights({ walkingPreference: 'moderate', budget: 'low', taxiMode: 'blocked' });
  const { plans } = planCandidates({
    origin: { lat: 36.0, lng: 129.2995 },
    destination: { lat: 36.0015, lng: 129.3345 },
    departAtSeconds: 10 * 3600,
    graph: detourGraph,
    weights: blocked,
    walkSpeed: WALK_PROFILES.normal,
    at: NOON,
  });

  assert.ok(plans.some((plan) => plan.kind === 'transit'), '버스 경로가 없다');
  assert.ok(!plans.some((plan) => plan.legs.some((leg) => leg.mode === 'taxi')), '택시 구간이 남았다');
});

test('경로의 시간 축이 일관된다 (구간이 겹치거나 역행하지 않음)', () => {
  const { plans } = planCandidates({
    origin: { lat: 36.0, lng: 129.2995 },
    destination: { lat: 36.0015, lng: 129.3345 },
    departAtSeconds: 10 * 3600,
    graph: detourGraph,
    weights: MODERATE,
    walkSpeed: WALK_PROFILES.normal,
    at: NOON,
  });

  plans.forEach((plan) => {
    let cursor = plan.departAt;
    plan.legs.forEach((leg) => {
      assert.ok(leg.startAt >= cursor - 1, `${plan.kind}: 구간이 역행한다`);
      assert.ok(leg.endAt >= leg.startAt, `${plan.kind}: 구간 종료가 시작보다 이르다`);
      cursor = leg.endAt;
    });
    assert.ok(Math.abs(plan.arriveAt - cursor) < 2, `${plan.kind}: 도착 시각이 구간 합과 다르다`);
    assert.equal(plan.totalSeconds, plan.arriveAt - plan.departAt);
  });
});

test('운행 종료 시간대에는 버스 경로가 만들어지지 않는다', () => {
  const { plans } = planCandidates({
    origin: { lat: 36.0, lng: 129.2995 },
    destination: { lat: 36.0015, lng: 129.3345 },
    departAtSeconds: 3 * 3600, // 새벽 3시
    graph: detourGraph,
    weights: MODERATE,
    walkSpeed: WALK_PROFILES.normal,
    at: MIDNIGHT,
  });

  assert.ok(!plans.some((plan) => plan.legs.some((leg) => leg.mode === 'bus')), '막차 이후에 버스를 태웠다');
  assert.ok(plans.some((plan) => plan.kind === 'taxi'), '심야에는 택시라도 제안해야 한다');
});

test('dedupePlans: 같은 승하차 조합은 하나만 남는다', () => {
  const { plans } = planCandidates({
    origin: { lat: 36.0, lng: 129.2995 },
    destination: { lat: 36.0015, lng: 129.3345 },
    departAtSeconds: 10 * 3600,
    graph: detourGraph,
    weights: MODERATE,
    walkSpeed: WALK_PROFILES.normal,
    at: NOON,
  });
  const deduped = dedupePlans(plans);
  assert.ok(deduped.length <= plans.length);
  // kind를 포함해야 한다. 도보 경로와 택시 경로는 둘 다 버스 구간이 없어서
  // 버스 구간만으로 서명을 만들면 서로 중복으로 보인다.
  const signatures = deduped.map((plan) => [
    plan.kind,
    ...plan.legs
      .filter((leg) => leg.mode === 'bus')
      .map((leg) => `${leg.routeId}:${leg.boardSeq}:${leg.alightSeq}`),
  ].join('|'));
  assert.equal(new Set(signatures).size, signatures.length);
});

test('출발지 주변에 정류장이 없으면 도보·택시만 반환한다', () => {
  const { plans, diagnostics } = planCandidates({
    origin: { lat: 37.5, lng: 127.0 }, // 서울. 이 그래프에 정류장이 없다.
    destination: { lat: 36.0015, lng: 129.3345 },
    departAtSeconds: 10 * 3600,
    graph: detourGraph,
    weights: MODERATE,
    walkSpeed: WALK_PROFILES.normal,
    at: NOON,
  });

  assert.equal(diagnostics.noOriginStops, true);
  assert.ok(plans.every((plan) => !plan.legs.some((leg) => leg.mode === 'bus')));
});

test('실시간 조회가 필요한 정류장 수가 예산 안에 있다', () => {
  const { realtimeStopIds } = planCandidates({
    origin: { lat: 36.0, lng: 129.2995 },
    destination: { lat: 36.0015, lng: 129.3345 },
    departAtSeconds: 10 * 3600,
    graph: detourGraph,
    weights: MODERATE,
    walkSpeed: WALK_PROFILES.normal,
    at: NOON,
  });
  assert.ok(realtimeStopIds.length <= 8, `실시간 호출이 ${realtimeStopIds.length}개 필요하다 — 너무 많다`);
});

// ---------------------------------------------------------------------------

section('accessibility.js — 뚜벅이 접근성 등급 (plan.md Phase 6 표)');

section('scenery.js — 공식 관광 데이터 기반 보행 특징');

test('공식 자연관광 스팟과 보행선이 가까우면 특징 점수가 생긴다', () => {
  const resolver = createScenicScoreResolver([
    { lat: 36.01, lng: 129.31, categoryLabel: '자연관광' },
  ]);
  const score = resolver(
    { lat: 36.01, lng: 129.30 },
    { lat: 36.01, lng: 129.32 },
    [[36.01, 129.30], [36.01, 129.32]],
  );
  assert.ok(score > 0 && score <= 1);
});

test('관광 데이터가 없거나 음식점만 있으면 경관 특징을 만들지 않는다', () => {
  const resolver = createScenicScoreResolver([
    { lat: 36.01, lng: 129.31, categoryLabel: '음식점' },
  ]);
  assert.equal(resolver(
    { lat: 36.01, lng: 129.30 },
    { lat: 36.01, lng: 129.32 },
  ), 0);
});

section('haeparang.js — 두루누비 GPX 겹침 특징');

test('GPX track/route 좌표와 속성 순서를 안전하게 읽는다', () => {
  const coordinates = parseGpxCoordinates(`
    <gpx><trk><trkseg>
      <trkpt lon="129.3000" lat="36.0000"></trkpt>
      <trkpt lat='36.0010' lon='129.3010'></trkpt>
    </trkseg></trk><rte><rtept lat="36.0020" lon="129.3020" /></rte></gpx>
  `);
  assert.deepEqual(coordinates, [
    [36, 129.3],
    [36.001, 129.301],
    [36.002, 129.302],
  ]);
});

test('해파랑길과 같은 보행선은 높은 겹침 비율을 만든다', () => {
  const trail = [[36, 129.3], [36, 129.31]];
  const ratio = calculateHaeparangOverlapRatio(trail, trail);
  assert.ok(ratio > 0.95 && ratio <= 1);
});

test('해파랑길에서 충분히 떨어진 보행선은 겹침이 0이다', () => {
  const trail = [[36, 129.3], [36, 129.31]];
  const walking = [[36.01, 129.3], [36.01, 129.31]];
  assert.equal(calculateHaeparangOverlapRatio(walking, trail), 0);
});

test('결합 점수는 임의 가중합 없이 공식 특징 중 큰 측정값을 유지한다', () => {
  const from = { lat: 36, lng: 129.3 };
  const to = { lat: 36, lng: 129.31 };
  const coordinates = [[36, 129.3], [36, 129.31]];
  const key = walkingGeometryKey(from, to, coordinates);
  const resolver = createCombinedScenicScoreResolver(() => 0.25, { [key]: 0.8 });
  assert.equal(resolver(from, to, coordinates), 0.8);
});

function buildSingleStopGraph(stopLat, stopLng, intervalMinutes) {
  return hydrateGraph({
    generatedAt: '2026-01-01T00:00:00.000Z',
    cityCode: '37010',
    stats: {},
    stops: [['S0', '정류장0', '1', stopLat, stopLng]],
    routes: [{
      routeId: 'R1',
      routeNumber: '1',
      routeType: '일반버스',
      firstBusTime: '0530',
      lastBusTime: '2230',
      intervalMinutes,
      patterns: [{ direction: 0, stopIdx: [0], cumMeters: [0], confidence: 'high', routable: true }],
    }],
    stopRoutes: { 0: [[0, 0, 0]] },
    spotStops: {},
  });
}

const tightStopGraph = buildSingleStopGraph(36.0, 129.3, 15); // 배차 15분 — "추천" 조건 충족
const looseStopGraph = buildSingleStopGraph(36.1, 129.3, 45); // 배차 45분 — "추천" 조건 미충족

test('정류장 100m · 배차 15분 → 뚜벅이 추천(3)', () => {
  const result = computeAccessibility(tightStopGraph, { lat: 36.0 + 0.0009, lng: 129.3 });
  assert.equal(result.rating, 3);
});

test('1200m 내 정류장 없음 → 비추천(0)', () => {
  const result = computeAccessibility(tightStopGraph, { lat: 36.0 + 0.0135, lng: 129.3 });
  assert.equal(result.rating, 0);
  assert.equal(result.nearestStopMeters, null);
});

test('정류장 100m · 배차 45분 → 거리로 조건부 추천(2)', () => {
  const result = computeAccessibility(looseStopGraph, { lat: 36.1 + 0.0009, lng: 129.3 });
  assert.equal(result.rating, 2);
});

test('직선 700m(도보 환산 ~950m) · 배차 45분 → 택시 필요(1)', () => {
  // walkMeters는 DETOUR_FACTOR(1.35)를 곱하므로, 직선 700m가 도보 환산으로 600~1200m 구간에 들어간다.
  const result = computeAccessibility(looseStopGraph, { lat: 36.1 + 0.0063, lng: 129.3 });
  assert.equal(result.rating, 1);
});

// ---------------------------------------------------------------------------

console.log(`\n통과 ${passed} · 실패 ${failed}`);
if (failed > 0) {
  console.error('\n실패 상세:');
  failures.forEach(({ name, error }) => {
    console.error(`\n[${name}]`);
    console.error(error.stack ?? error.message);
  });
  process.exit(1);
}
