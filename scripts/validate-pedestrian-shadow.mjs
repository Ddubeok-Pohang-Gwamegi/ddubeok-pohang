#!/usr/bin/env node
/** 기존 결과는 유지하고 OSM 후보 적용 시의 변화·회귀만 6,240조합에서 검사한다. */

import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

import {
  WALK_PROFILES,
  buildWeights,
  dedupePlans,
  haversineMeters,
  hydrateGraph,
  paretoFront,
  planCandidates,
  planSignature,
  rankAndLabel,
  selectNearbyTransitAlternatives,
  violatesWalkLimits,
} from '../src/lib/routing/index.js';

const LOOKUP_PATH = resolve('scripts/out/pedestrian-shadow-lookup.json');
const GRAPH_PATH = resolve('public/data/pohang-transit-graph.json');
const REPORT_PATH = resolve('scripts/out/pedestrian-shadow-regression.json');
const DEPARTURE_SECONDS = [6 * 3600 + 30 * 60, 10 * 3600, 17 * 3600, 21 * 3600 + 30 * 60];
const WALKING_PREFERENCES = ['low', 'moderate', 'high'];
// 27개 외부 비교 표본의 최대 detourRatio(2.943)보다 큰 경로는
// OSM 누락/단절 가능성이 커 shadow에서도 untrusted로 보류한다.
const MAX_TRUSTED_DETOUR_RATIO = 3;

function coordinateKey(point) {
  return `${Number(point.lat).toFixed(6)}:${Number(point.lng).toFixed(6)}`;
}

function createResolver(lookup) {
  const pairs = new Map(lookup.pairs.map(([from, to, meters]) => [`${from}>${to}`, meters]));
  return (from, to) => {
    const meters = pairs.get(`${coordinateKey(from)}>${coordinateKey(to)}`);
    if (!Number.isFinite(meters)) return { status: 'unknown', reason: 'osm-shadow-no-verified-path' };
    const direct = haversineMeters(from, to);
    if (direct > 0 && meters / direct > MAX_TRUSTED_DETOUR_RATIO) {
      return { status: 'unknown', reason: 'osm-shadow-untrusted-detour' };
    }
    return { status: 'allowed', meters, reason: 'osm-shadow-verified-path' };
  };
}

function cardsFor(plans, weights) {
  const deduped = dedupePlans(plans);
  const baseline = deduped.filter((plan) => plan.kind === 'walk' || plan.kind === 'taxi');
  const alternatives = selectNearbyTransitAlternatives(deduped, { weights });
  const front = paretoFront(deduped, { alwaysKeep: [...baseline, ...alternatives] });
  return rankAndLabel(front, weights).cards;
}

function recommended(origin, destination, departAtSeconds, graph, walkingPreference, pedestrianResolver) {
  const weights = buildWeights({ walkingPreference, budget: 'low', taxiMode: 'blocked' });
  const { plans } = planCandidates({
    origin,
    destination,
    departAtSeconds,
    graph,
    weights,
    walkSpeed: WALK_PROFILES.normal,
    pedestrianResolver,
    at: new Date(2026, 6, 15, 12, 0, 0),
  });
  const cards = cardsFor(plans, weights);
  return { recommended: cards[0] ?? null, cards };
}

function walkMeters(plan) {
  return plan?.legs?.filter((leg) => leg.mode === 'walk').reduce((sum, leg) => sum + leg.meters, 0) ?? 0;
}

function planIssue(plan) {
  if (!plan) return 'missing-recommendation';
  if (!Number.isFinite(plan.totalSeconds) || plan.totalSeconds < 0) return 'invalid-total-seconds';
  if (!Number.isFinite(plan.fareKrw) || plan.fareKrw < 0) return 'invalid-fare';
  if (plan.legs.some((leg) => leg.mode === 'taxi')) return 'taxi-blocked-violation';
  if (plan.legs.some((leg) => !Number.isFinite(leg.seconds) || leg.seconds < 0)) return 'invalid-leg-seconds';
  for (let index = 0; index < plan.legs.length; index += 1) {
    const leg = plan.legs[index];
    if (!Number.isFinite(leg.startAt) || !Number.isFinite(leg.endAt) || leg.endAt < leg.startAt) {
      return 'invalid-leg-timeline';
    }
    if (index > 0 && leg.startAt < plan.legs[index - 1].endAt - 1) return 'overlapping-leg-timeline';
  }
  return null;
}

function percentile(values, fraction) {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  return Number(sorted[Math.round((sorted.length - 1) * fraction)].toFixed(3));
}

const [rawGraph, lookup] = await Promise.all([
  readFile(GRAPH_PATH, 'utf8').then(JSON.parse),
  readFile(LOOKUP_PATH, 'utf8').then(JSON.parse),
]);
if (lookup?.places?.length !== 40 || !Array.isArray(lookup.pairs)) {
  throw new Error('먼저 build-pedestrian-shadow-lookup.py로 40개 표본 lookup을 생성해야 합니다.');
}

const graph = hydrateGraph(rawGraph);
const resolver = createResolver(lookup);
const issues = [];
const changedExamples = [];
let caseCount = 0;
let recommendationComparisons = 0;
let changedRecommendations = 0;
const changedByPreference = Object.fromEntries(WALKING_PREFERENCES.map((preference) => [preference, 0]));
const kindTransitions = {};
const absoluteWalkDeltas = [];
const absoluteTimeDeltas = [];
const osmDetourRatios = [];
const changedRecords = [];
const osmDetourExamples = [];
let osmChosenLegCount = 0;
let fallbackChosenLegCount = 0;

for (let fromIndex = 0; fromIndex < lookup.places.length; fromIndex += 1) {
  for (let toIndex = 0; toIndex < lookup.places.length; toIndex += 1) {
    if (fromIndex === toIndex) continue;
    const origin = lookup.places[fromIndex];
    const destination = lookup.places[toIndex];
    for (const departAtSeconds of DEPARTURE_SECONDS) {
      caseCount += 1;
      const shadowByPreference = {};
      const baselineByPreference = {};
      for (const walkingPreference of WALKING_PREFERENCES) {
        const baselineResult = recommended(origin, destination, departAtSeconds, graph, walkingPreference, null);
        const shadowResult = recommended(origin, destination, departAtSeconds, graph, walkingPreference, resolver);
        const baseline = baselineResult.recommended;
        const shadow = shadowResult.recommended;
        baselineByPreference[walkingPreference] = baseline;
        shadowByPreference[walkingPreference] = shadow;
        recommendationComparisons += 1;
        const baselineIssue = planIssue(baseline);
        const shadowIssue = planIssue(shadow);
        if (shadowIssue && !baselineIssue) {
          issues.push({ origin: origin.name, destination: destination.name, departAtSeconds, walkingPreference, issue: shadowIssue });
        }
        const shadowSignatures = shadowResult.cards.map(planSignature);
        if (new Set(shadowSignatures).size !== shadowSignatures.length) {
          issues.push({ origin: origin.name, destination: destination.name, departAtSeconds, walkingPreference, issue: 'duplicate-card-signature' });
        }
        for (const leg of shadow?.legs ?? []) {
          if (leg.mode !== 'walk') continue;
          if (leg.distanceSource === 'osm') {
            osmChosenLegCount += 1;
            const direct = haversineMeters(leg.from, leg.to);
            if (Number.isFinite(direct) && direct > 0) {
              const ratio = leg.meters / direct;
              osmDetourRatios.push(ratio);
              osmDetourExamples.push({
                origin: origin.name,
                destination: destination.name,
                walkingPreference,
                from: leg.from.name ?? coordinateKey(leg.from),
                to: leg.to.name ?? coordinateKey(leg.to),
                directMeters: Math.round(direct),
                osmMeters: leg.meters,
                ratio: Number(ratio.toFixed(3)),
              });
            }
          } else {
            fallbackChosenLegCount += 1;
          }
        }
        if (baseline && shadow && planSignature(baseline) !== planSignature(shadow)) {
          changedRecommendations += 1;
          changedByPreference[walkingPreference] += 1;
          const transition = `${baseline.kind}->${shadow.kind}`;
          kindTransitions[transition] = (kindTransitions[transition] ?? 0) + 1;
          absoluteWalkDeltas.push(Math.abs(walkMeters(shadow) - walkMeters(baseline)));
          absoluteTimeDeltas.push(Math.abs(shadow.totalSeconds - baseline.totalSeconds));
          changedRecords.push({
            origin: origin.name,
            destination: destination.name,
            departAtSeconds,
            walkingPreference,
            transition,
            absoluteWalkDeltaMeters: Math.abs(walkMeters(shadow) - walkMeters(baseline)),
            absoluteTimeDeltaSeconds: Math.abs(shadow.totalSeconds - baseline.totalSeconds),
          });
          if (changedExamples.length < 30) {
            changedExamples.push({
              origin: origin.name,
              destination: destination.name,
              departAtSeconds,
              walkingPreference,
              baseline: planSignature(baseline),
              shadow: planSignature(shadow),
              baselineWalkMeters: walkMeters(baseline),
              shadowWalkMeters: walkMeters(shadow),
            });
          }
        }
      }
      const lowWalk = walkMeters(shadowByPreference.low);
      const highWalk = walkMeters(shadowByPreference.high);
      const baselineLowWalk = walkMeters(baselineByPreference.low);
      const baselineHighWalk = walkMeters(baselineByPreference.high);
      const lowWeights = buildWeights({ walkingPreference: 'low', budget: 'low', taxiMode: 'blocked' });
      if (
        shadowByPreference.low && shadowByPreference.high
        && lowWalk > highWalk + 1
        && !violatesWalkLimits(shadowByPreference.high, lowWeights)
        && baselineLowWalk <= baselineHighWalk + 1
      ) {
        issues.push({
          origin: origin.name,
          destination: destination.name,
          departAtSeconds,
          issue: 'minimum-walking-inversion',
          lowWalkMeters: lowWalk,
          highWalkMeters: highWalk,
        });
      }
    }
  }
}

const report = {
  mode: 'shadow',
  caseCount,
  recommendationComparisons,
  changedRecommendations,
  changedRecommendationRate: Number((changedRecommendations / recommendationComparisons).toFixed(4)),
  changedByPreference,
  kindTransitions,
  changedAbsoluteWalkMeters: {
    p50: percentile(absoluteWalkDeltas, 0.5),
    p90: percentile(absoluteWalkDeltas, 0.9),
    max: absoluteWalkDeltas.length ? Math.max(...absoluteWalkDeltas) : null,
  },
  changedAbsoluteTimeSeconds: {
    p50: percentile(absoluteTimeDeltas, 0.5),
    p90: percentile(absoluteTimeDeltas, 0.9),
    max: absoluteTimeDeltas.length ? Math.max(...absoluteTimeDeltas) : null,
  },
  chosenWalkingLegs: { osm: osmChosenLegCount, fallback: fallbackChosenLegCount },
  osmChosenLegDetourRatio: {
    p50: percentile(osmDetourRatios, 0.5),
    p90: percentile(osmDetourRatios, 0.9),
    max: osmDetourRatios.length ? Number(Math.max(...osmDetourRatios).toFixed(3)) : null,
  },
  osmChosenLegsByDetourRatio: {
    over2: osmDetourRatios.filter((ratio) => ratio > 2).length,
    over3: osmDetourRatios.filter((ratio) => ratio > 3).length,
    over5: osmDetourRatios.filter((ratio) => ratio > 5).length,
  },
  largestChangedWalkDeltas: changedRecords
    .sort((left, right) => right.absoluteWalkDeltaMeters - left.absoluteWalkDeltaMeters)
    .slice(0, 30),
  largestOsmDetours: osmDetourExamples
    .sort((left, right) => right.ratio - left.ratio)
    .slice(0, 30),
  newIssueCount: issues.length,
  issues: issues.slice(0, 100),
  changedExamples,
  lookupStats: lookup.stats,
  maxTrustedDetourRatio: MAX_TRUSTED_DETOUR_RATIO,
  note: 'OSM 결과는 검증 비교에만 사용했으며 사용자에게 표시되는 기존 앱 결과는 변경하지 않았다.',
};
await writeFile(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ ...report, issues: undefined, changedExamples: undefined }, null, 2));
if (issues.length > 0) process.exitCode = 1;
