import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  compareSamplingIntervals,
  downsampleTrack,
  replayTrack,
} from '../domain/track-replay.js';

const spots = JSON.parse(
  fs.readFileSync(new URL('../fixtures/spots.json', import.meta.url), 'utf8'),
);
const tracks = JSON.parse(
  fs.readFileSync(new URL('../fixtures/tracks.json', import.meta.url), 'utf8'),
);

test('track replay reports candidate and detection statistics', () => {
  const result = replayTrack({ spots, samples: tracks.vehiclePass });
  assert.equal(result.inputSampleCount, 2);
  assert.equal(result.acceptedSampleCount, 2);
  assert.equal(result.rejectedSampleCount, 0);
  assert.equal(result.candidateCount, 2);
  assert.equal(result.detectionTypeCounts.PATH_PROXIMITY, 1);
  assert.equal(result.detectionTypeCounts.DIRECT_PROXIMITY, 1);
});

test('downsampling preserves endpoints and interval-selected samples', () => {
  assert.equal(downsampleTrack(tracks.curvedPass, 5_000).length, 3);
  const downsampled = downsampleTrack(tracks.curvedPass, 10_000);
  assert.equal(downsampled.length, 2);
  assert.equal(downsampled[0].observedAtMs, 200_000);
  assert.equal(downsampled[1].observedAtMs, 210_000);
});

test('sampling comparison exposes a spot missed by a coarse curved path', () => {
  const result = compareSamplingIntervals({
    spots: [spots[0]],
    samples: tracks.curvedPass,
    intervalsMs: [5_000, 10_000],
  });
  assert.deepEqual(result.baseline.candidateSpotIds, ['seaside-center']);
  assert.deepEqual(result.comparisons[0].missedSpotIds, []);
  assert.deepEqual(result.comparisons[1].missedSpotIds, ['seaside-center']);
  assert.equal(result.comparisons[1].retainedCandidateRate, 0);
});
