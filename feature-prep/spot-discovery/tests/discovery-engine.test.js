import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { createSpotDiscoveryEngine } from '../domain/discovery-engine.js';
import { createSpotSpatialIndex } from '../domain/spot-spatial-index.js';

const spots = JSON.parse(
  fs.readFileSync(new URL('../fixtures/spots.json', import.meta.url), 'utf8'),
);
const tracks = JSON.parse(
  fs.readFileSync(new URL('../fixtures/tracks.json', import.meta.url), 'utf8'),
);

test('the engine detects a pass between sequential vehicle samples once', () => {
  const engine = createSpotDiscoveryEngine({ spots: [spots[0]] });
  const first = engine.ingestSample(tracks.vehiclePass[0]);
  assert.equal(first.accepted, true);
  assert.equal(first.addedCandidates.length, 0);

  const second = engine.ingestSample(tracks.vehiclePass[1]);
  assert.equal(second.accepted, true);
  assert.equal(second.addedCandidates.length, 1);
  assert.equal(second.addedCandidates[0].spotId, 'seaside-center');

  const third = engine.ingestSample({
    ...tracks.vehiclePass[1],
    longitude: 129.4005,
    observedAtMs: 31_000,
  });
  assert.equal(third.addedCandidates.length, 0);
  assert.equal(Object.keys(third.candidatesBySpotId).length, 1);
});

test('marking a candidate visited removes it and prevents rediscovery', () => {
  const engine = createSpotDiscoveryEngine({ spots: [spots[0]] });
  engine.ingestSample(tracks.direct[0]);
  engine.markVisited(['seaside-center']);
  engine.resetTrack();

  const result = engine.ingestSample({
    ...tracks.direct[0],
    observedAtMs: 20_000,
  });
  assert.equal(result.addedCandidates.length, 0);
  assert.deepEqual(result.candidatesBySpotId, {});
  assert.deepEqual(engine.snapshot().visitedSpotIds, ['seaside-center']);
});

test('invalid and out-of-order samples do not replace the track anchor', () => {
  const engine = createSpotDiscoveryEngine({ spots: [spots[0]] });
  engine.ingestSample(tracks.vehiclePass[0]);

  const inaccurate = engine.ingestSample({
    ...tracks.vehiclePass[1],
    accuracyM: 500,
  });
  assert.equal(inaccurate.accepted, false);
  assert.ok(inaccurate.reasons.includes('LOW_ACCURACY'));
  assert.equal(engine.snapshot().previousSample.observedAtMs, 20_000);

  const old = engine.ingestSample({
    ...tracks.vehiclePass[0],
    observedAtMs: 19_000,
  });
  assert.equal(old.accepted, false);
  assert.deepEqual(old.reasons, ['NON_FORWARD_TIME']);
  assert.equal(engine.snapshot().previousSample.observedAtMs, 20_000);
});

test('the discovery engine can use a spatial index without changing results', () => {
  const fullEngine = createSpotDiscoveryEngine({ spots });
  const spatialEngine = createSpotDiscoveryEngine({
    spots,
    spatialIndex: createSpotSpatialIndex(spots, { cellSizeM: 100 }),
  });

  for (const sample of tracks.vehiclePass) {
    fullEngine.ingestSample(sample);
    spatialEngine.ingestSample(sample);
  }

  assert.deepEqual(
    Object.keys(spatialEngine.snapshot().candidatesBySpotId).sort(),
    Object.keys(fullEngine.snapshot().candidatesBySpotId).sort(),
  );
});
