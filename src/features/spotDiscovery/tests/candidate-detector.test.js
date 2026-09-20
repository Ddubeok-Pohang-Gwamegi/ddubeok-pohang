import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  DETECTION_TYPES,
  detectVisitCandidates,
} from '../domain/candidate-detector.js';
import { upsertVisitCandidates } from '../domain/candidate-deduplicator.js';

const spots = JSON.parse(
  fs.readFileSync(new URL('../fixtures/spots.json', import.meta.url), 'utf8'),
);
const tracks = JSON.parse(
  fs.readFileSync(new URL('../fixtures/tracks.json', import.meta.url), 'utf8'),
);

test('a direct proximity sample creates only eligible active candidates', () => {
  const candidates = detectVisitCandidates({
    spots,
    currentSample: tracks.direct[0],
  });
  assert.deepEqual(
    candidates.map((candidate) => candidate.spotId).sort(),
    ['nearby-market', 'seaside-center'],
  );
  assert.ok(candidates.every(
    (candidate) => candidate.detectionType === DETECTION_TYPES.DIRECT_PROXIMITY,
  ));
});

test('a vehicle pass between samples creates a path proximity candidate', () => {
  const candidates = detectVisitCandidates({
    spots: [spots[0]],
    previousSample: tracks.vehiclePass[0],
    currentSample: tracks.vehiclePass[1],
  });
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].spotId, 'seaside-center');
  assert.equal(candidates[0].detectionType, DETECTION_TYPES.PATH_PROXIMITY);
  assert.ok(candidates[0].nearestDistanceM < 0.1);
});

test('a long sampling gap is not interpolated across a spot', () => {
  const candidates = detectVisitCandidates({
    spots: [spots[0]],
    previousSample: tracks.longGap[0],
    currentSample: tracks.longGap[1],
  });
  assert.deepEqual(candidates, []);
});

test('visited and already pending spots are not proposed again', () => {
  const visited = detectVisitCandidates({
    spots,
    currentSample: tracks.direct[0],
    visitedSpotIds: ['seaside-center'],
    candidateSpotIds: ['nearby-market'],
  });
  assert.deepEqual(visited, []);
});

test('deduplication keeps one candidate with the strongest evidence', () => {
  const path = {
    spotId: 'seaside-center',
    detectionType: 'PATH_PROXIMITY',
    nearestDistanceM: 5,
    bestAccuracyM: 20,
    worstAccuracyM: 30,
    observedFromMs: 1_000,
    observedToMs: 2_000,
    confidence: 'STANDARD',
  };
  const direct = {
    spotId: 'seaside-center',
    detectionType: 'DIRECT_PROXIMITY',
    nearestDistanceM: 8,
    bestAccuracyM: 10,
    worstAccuracyM: 10,
    observedFromMs: 2_500,
    observedToMs: 2_500,
    confidence: 'HIGH',
  };

  const merged = upsertVisitCandidates(
    upsertVisitCandidates({}, [path]),
    [direct],
  );
  assert.deepEqual(Object.keys(merged), ['seaside-center']);
  assert.equal(merged['seaside-center'].detectionType, 'DIRECT_PROXIMITY');
  assert.equal(merged['seaside-center'].nearestDistanceM, 5);
  assert.equal(merged['seaside-center'].bestAccuracyM, 10);
  assert.equal(merged['seaside-center'].confidence, 'HIGH');
  assert.equal(merged['seaside-center'].observedFromMs, 1_000);
  assert.equal(merged['seaside-center'].observedToMs, 2_500);
});
