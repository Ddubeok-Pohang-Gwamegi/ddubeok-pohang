/**
 * 길찾기 엔진을 터미널에서 돌려본다. UI 없이 결과를 눈으로 확인하는 용도.
 *
 * 실행:
 *   npm run try:route                       데모 노선망으로 실행
 *   npm run try:route -- --walk=slow        걷는 속도 바꾸기 (slow|normal|fast)
 *   npm run try:route -- --budget=free      예산 성향 (free|low|any)
 *   npm run try:route -- --walk-pref=low    걷기 선호 (low|moderate|high)
 *   npm run try:route -- --taxi-mode=blocked 택시 비허용 (blocked|discouraged|allowed)
 *   npm run try:route -- --at=14:30         출발 시각
 *
 * public/data/pohang-transit-graph.json이 있으면 실제 노선망을 쓰고,
 * 없으면 사용자가 지적한 문제 상황을 재현한 데모 노선망을 쓴다.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { WALK_PROFILES } from '../src/lib/routing/geo.js';
import { buildWeights, costBreakdown } from '../src/lib/routing/cost.js';
import { hydrateGraph } from '../src/lib/routing/graph.js';
import { dedupePlans, planCandidates } from '../src/lib/routing/search.js';
import { paretoFront } from '../src/lib/routing/pareto.js';
import { rankAndLabel } from '../src/lib/routing/labels.js';
import { buildDemoGraph } from '../src/lib/routing/demoGraph.js';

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
const taxiMode = flag('taxi-mode', args.includes('--taxi') ? 'allowed' : 'discouraged');
const departTime = flag('at', '10:00');
const showDebug = args.includes('--debug');

const [hours, minutes] = departTime.split(':').map(Number);
const departAtSeconds = hours * 3600 + (minutes ?? 0) * 60;

// 데모 노선망 빌더는 src/lib/routing/demoGraph.js로 옮겼다 (브라우저 RoutePlanner와 공유).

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

const weights = buildWeights({ walkingPreference, budget, taxiMode });
const walkSpeed = WALK_PROFILES[walkProfileKey] ?? WALK_PROFILES.normal;

console.log('='.repeat(68));
console.log(`  ${origin.name} → ${destination.name}`);
const taxiModeLabel = { blocked: '비허용', discouraged: '억제', allowed: '허용' };
console.log(`  ${departTime} 출발 · 걷기 ${walkingPreference} · 예산 ${budget} · 택시 ${taxiModeLabel[weights.taxiMode]} · 걸음 ${walkProfileKey}`);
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
