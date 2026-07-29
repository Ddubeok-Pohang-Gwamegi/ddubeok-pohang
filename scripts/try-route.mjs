/**
 * 길찾기 엔진을 터미널에서 돌려본다. UI 없이 결과를 눈으로 확인하는 용도.
 *
 * 실행:
 *   npm run try:route                       데모 노선망으로 실행
 *   npm run try:route -- --walk=slow        걷는 속도 바꾸기 (slow|normal|fast)
 *   npm run try:route -- --budget=free      예산 성향 (free|low|any)
 *   npm run try:route -- --walk-pref=low    걷기 선호 (low|moderate|high)
 *   npm run try:route -- --taxi             택시 허용
 *   npm run try:route -- --at=14:30         출발 시각
 *
 * public/data/pohang-transit-graph.json이 있으면 실제 노선망을 쓰고,
 * 없으면 사용자가 지적한 문제 상황을 재현한 데모 노선망을 쓴다.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { WALK_PROFILES, haversineMeters } from '../src/lib/routing/geo.js';
import { buildWeights, costBreakdown } from '../src/lib/routing/cost.js';
import { hydrateGraph } from '../src/lib/routing/graph.js';
import { dedupePlans, planCandidates } from '../src/lib/routing/search.js';
import { paretoFront } from '../src/lib/routing/pareto.js';
import { rankAndLabel } from '../src/lib/routing/labels.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const graphPath = path.resolve(scriptDirectory, '../public/data/pohang-transit-graph.json');

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const found = args.find((arg) => arg.startsWith(`--${name}=`));
  return found ? found.split('=')[1] : fallback;
};

const walkProfileKey = flag('walk', 'normal');
const budget = flag('budget', 'low');
const walkingPreference = flag('walk-pref', 'moderate');
const taxiAllowed = args.includes('--taxi');
const departTime = flag('at', '10:00');
const showDebug = args.includes('--debug');

const [hours, minutes] = departTime.split(':').map(Number);
const departAtSeconds = hours * 3600 + (minutes ?? 0) * 60;

// ---------------------------------------------------------------------------
// 데모 노선망: 사용자가 지적한 문제 상황을 그대로 재현한다.
//
//   R1 "시내순환" — 출발지 근처를 지나지만 크게 우회한다. 배차 12분.
//   R2 "외곽선"   — 목적지 방면으로 곧장 가지만 배차가 45분이다.
//
// 목적지는 R1이 우회를 시작하기 직전 정류장에서 걸어갈 수 있는 곳에 둔다.
// 그래야 "중간에 내려서 걷기"가 통승을 이긴다.
// ---------------------------------------------------------------------------
function buildDemoGraph() {
  const stops = [];
  const add = (name, lat, lng) => {
    stops.push([`D${stops.length}`, name, `${stops.length}`, lat, lng]);
    return stops.length - 1;
  };

  // R1: 포항역 → 동쪽으로 → 남쪽 우회 → 다시 동쪽
  const r1 = [];
  r1.push(add('포항역', 36.0179, 129.3435));
  r1.push(add('대잠사거리', 36.0175, 129.3495));
  r1.push(add('시청앞', 36.0172, 129.3555));
  r1.push(add('상대동', 36.0168, 129.3615));
  r1.push(add('연일방면입구', 36.0165, 129.3665));
  // 남쪽 우회 구간 (여기가 함정이다)
  r1.push(add('형산강남단', 36.0025, 129.3672));
  r1.push(add('연일읍사무소', 35.9955, 129.3628));
  r1.push(add('유강리', 35.9948, 129.3705));
  r1.push(add('오천방면', 36.0015, 129.3768));
  r1.push(add('형산강북단', 36.0125, 129.3775));
  // 복귀 후 동진
  r1.push(add('죽도시장', 36.0333, 129.365));
  r1.push(add('영일대입구', 36.0525, 129.3785));

  // R2: 포항역 → 곧장 북동쪽 (배차가 길다)
  const r2 = [];
  r2.push(r1[0]); // 포항역 공유
  r2.push(add('중앙동', 36.0265, 129.3555));
  r2.push(r1[10]); // 죽도시장 공유
  r2.push(add('환호공원', 36.0625, 129.3835));

  const cumOf = (indices) => {
    const cum = [0];
    for (let i = 1; i < indices.length; i += 1) {
      const a = { lat: stops[indices[i - 1]][3], lng: stops[indices[i - 1]][4] };
      const b = { lat: stops[indices[i]][3], lng: stops[indices[i]][4] };
      cum.push(Math.round(cum[i - 1] + haversineMeters(a, b)));
    }
    return cum;
  };

  const routes = [
    {
      routeId: 'R1',
      routeNumber: '105',
      routeType: '일반버스',
      startStopName: '포항역',
      endStopName: '영일대입구',
      firstBusTime: '0530',
      lastBusTime: '2230',
      intervalMinutes: 12,
      patterns: [{ direction: 0, stopIdx: r1, cumMeters: cumOf(r1), confidence: 'high', routable: true }],
    },
    {
      routeId: 'R2',
      routeNumber: '900',
      routeType: '일반버스',
      startStopName: '포항역',
      endStopName: '환호공원',
      firstBusTime: '0600',
      lastBusTime: '2200',
      intervalMinutes: 45,
      patterns: [{ direction: 0, stopIdx: r2, cumMeters: cumOf(r2), confidence: 'high', routable: true }],
    },
  ];

  const stopRoutes = {};
  routes.forEach((route, routeIndex) => {
    route.patterns[0].stopIdx.forEach((stopIndex, seq) => {
      if (!stopRoutes[stopIndex]) stopRoutes[stopIndex] = [];
      stopRoutes[stopIndex].push([routeIndex, 0, seq]);
    });
  });

  return {
    raw: hydrateGraph({
      generatedAt: new Date().toISOString(),
      cityCode: '37010',
      stats: {},
      stops,
      routes,
      stopRoutes,
      spotStops: {},
    }),
    origin: { lat: 36.018, lng: 129.3425, name: '포항역' },
    // 죽도시장 근처지만 R1으로 가면 남쪽 우회를 통째로 타야 한다.
    destination: { lat: 36.0345, lng: 129.3625, name: '죽도시장 일대' },
  };
}

// ---------------------------------------------------------------------------

const formatClock = (seconds) => {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600) % 24;
  const m = Math.floor((total % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const formatDuration = (seconds) => {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}분`;
  return `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
};

const formatKrw = (value) => (value > 0 ? `${value.toLocaleString('ko-KR')}원` : '무료');

const CONFIDENCE_MARK = { high: '●', medium: '◐', low: '○' };

function describeLeg(leg) {
  if (leg.mode === 'walk') {
    const scenic = leg.scenicScore > 0.55 ? ' 🌿' : '';
    return `  🚶 도보 ${formatDuration(leg.seconds)} (${leg.meters}m)${scenic} ${leg.label ?? ''}`;
  }
  if (leg.mode === 'wait') {
    const missed = leg.missedCount > 0
      ? `  ⚠️  ${leg.missedCount}대 놓침 — 걸어서 도착하면 이미 떠난 뒤입니다`
      : '';
    const source = leg.source === 'realtime' ? '실시간' : '배차 기준';
    return `  ⏳ ${leg.stop.name}에서 ${formatDuration(leg.seconds)} 대기 (${source})${missed}`;
  }
  if (leg.mode === 'bus') {
    const estimate = leg.speedSource === 'calibrated' ? '' : ' ·예상';
    return `  🚌 ${leg.routeNumber}번 ${leg.boardStop.name} → ${leg.alightStop.name}`
      + ` (${leg.stopCount}정거장, ${formatDuration(leg.seconds)}${estimate})`;
  }
  if (leg.mode === 'taxi') {
    return `  🚕 택시 ${formatDuration(leg.seconds)} (${(leg.meters / 1000).toFixed(1)}km, ${formatKrw(leg.fareKrw)})`;
  }
  return '';
}

// ---------------------------------------------------------------------------

let graph;
let origin;
let destination;
let usingRealGraph = false;

try {
  const raw = JSON.parse(await readFile(graphPath, 'utf8'));
  graph = hydrateGraph(raw);
  usingRealGraph = true;
  origin = { lat: 36.0179, lng: 129.3435, name: '포항역' };
  destination = { lat: 36.0333, lng: 129.365, name: '죽도시장' };
} catch {
  const demo = buildDemoGraph();
  graph = demo.raw;
  origin = demo.origin;
  destination = demo.destination;
}

const weights = buildWeights({ walkingPreference, budget, taxiAllowed });
const walkSpeed = WALK_PROFILES[walkProfileKey] ?? WALK_PROFILES.normal;

console.log('='.repeat(68));
console.log(`  ${origin.name} → ${destination.name}`);
console.log(`  ${departTime} 출발 · 걷기 ${walkingPreference} · 예산 ${budget} · 택시 ${taxiAllowed ? '허용' : '억제'} · 걸음 ${walkProfileKey}`);
if (!usingRealGraph) {
  console.log('  ⚠️  실제 노선망이 없어 데모 데이터를 씁니다 (npm run build:transit-graph)');
}
console.log('='.repeat(68));

const started = Date.now();
const { plans, realtimeStopIds, diagnostics } = planCandidates({
  origin,
  destination,
  departAtSeconds,
  graph,
  weights,
  walkSpeed,
});

const baseline = plans.filter((plan) => plan.kind === 'walk' || plan.kind === 'taxi');
const front = paretoFront(dedupePlans(plans), { alwaysKeep: baseline });
const { cards } = rankAndLabel(front, weights);
const elapsed = Date.now() - started;

if (cards.length === 0) {
  console.log('\n경로를 찾지 못했습니다.');
} else {
  cards.forEach((card, index) => {
    const labels = card.labels.length > 0 ? `[${card.labels.join('] [')}]` : '';
    console.log(`\n${index + 1}. ${labels}`);
    console.log(
      `   ${formatDuration(card.totalSeconds)} · ${formatClock(card.arriveAt)} 도착`
      + ` · ${formatKrw(card.fareKrw)} · 도보 ${Math.round(card.walkMeters)}m`
      + ` · 확신도 ${CONFIDENCE_MARK[card.confidence]}`,
    );
    if (card.taxiAdvantage) {
      const { transitMinutes, taxiMinutes, savedMinutes, extraKrw } = card.taxiAdvantage;
      console.log(`   💡 버스 ${transitMinutes}분 vs 택시 ${taxiMinutes}분 — ${extraKrw.toLocaleString('ko-KR')}원 더 내고 ${savedMinutes}분 절약`);
    }
    if (card.exceedsWalkLimit) {
      console.log('   ⚠️  설정한 걷기 한도를 넘습니다');
    }
    card.legs.forEach((leg) => {
      const line = describeLeg(leg);
      if (line) console.log(line);
    });

    if (showDebug) {
      const breakdown = costBreakdown(card, weights);
      console.log(`   [debug] 비용 ${Math.round(breakdown.total).toLocaleString('ko-KR')}`
        + ` = 시간 ${Math.round(breakdown.timeKrw).toLocaleString('ko-KR')}`
        + ` + 버스 ${Math.round(breakdown.busKrw).toLocaleString('ko-KR')}`
        + ` + 택시 ${Math.round(breakdown.taxiKrw).toLocaleString('ko-KR')}`);
      console.log(`   [debug] 차내 ${breakdown.inVehicleMin.toFixed(1)}분`
        + ` · 대기환산 ${breakdown.waitPenaltyMin.toFixed(1)}분`
        + ` · 도보환산 ${breakdown.walkPenaltyMin.toFixed(1)}분`);
    }
  });
}

console.log(`\n${'-'.repeat(68)}`);
console.log(`후보 ${plans.length}개 → Pareto ${front.length}개 → 카드 ${cards.length}개 · ${elapsed}ms`);
console.log(`평가 ${diagnostics.evaluated ?? 0}회 · 실시간 조회 필요 ${realtimeStopIds.length}곳`);
if (diagnostics.budgetExhausted) console.log('⚠️  탐색 예산을 소진했습니다.');
