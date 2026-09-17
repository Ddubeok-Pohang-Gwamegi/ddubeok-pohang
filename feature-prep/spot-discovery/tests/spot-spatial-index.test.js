import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { detectVisitCandidates } from '../domain/candidate-detector.js';
import { createSpotSpatialIndex } from '../domain/spot-spatial-index.js';

const spots = JSON.parse(
  fs.readFileSync(new URL('../fixtures/spots.json', import.meta.url), 'utf8'),
);
const tracks = JSON.parse(
  fs.readFileSync(new URL('../fixtures/tracks.json', import.meta.url), 'utf8'),
);

test('the spatial index excludes inactive and ineligible spots', () => {
  const index = createSpotSpatialIndex(spots);
  assert.equal(index.stats().sourceSpotCount, 4);
  assert.equal(index.stats().indexedSpotCount, 2);
});

test('point and segment queries return nearby eligible spots', () => {
  const index = createSpotSpatialIndex(spots, { cellSizeM: 100 });
  const pointIds = index.queryPoint(tracks.direct[0]).map((spot) => spot.id).sort();
  assert.deepEqual(pointIds, ['nearby-market', 'seaside-center']);

  const segmentIds = index
    .querySegment(tracks.vehiclePass[0], tracks.vehiclePass[1])
    .map((spot) => spot.id)
    .sort();
  assert.deepEqual(segmentIds, ['nearby-market', 'seaside-center']);
});

test('indexed preselection produces the same candidates as a full scan', () => {
  const [previousSample, currentSample] = tracks.vehiclePass;
  const index = createSpotSpatialIndex(spots, { cellSizeM: 100 });
  const indexedSpots = index.queryForSamples(previousSample, currentSample);
  const fullCandidates = detectVisitCandidates({ spots, previousSample, currentSample });
  const indexedCandidates = detectVisitCandidates({
    spots: indexedSpots,
    previousSample,
    currentSample,
  });

  assert.deepEqual(
    indexedCandidates.map((candidate) => candidate.spotId).sort(),
    fullCandidates.map((candidate) => candidate.spotId).sort(),
  );
});
