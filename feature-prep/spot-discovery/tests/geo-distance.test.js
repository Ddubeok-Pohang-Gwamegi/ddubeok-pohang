import assert from 'node:assert/strict';
import test from 'node:test';

import {
  haversineDistanceMeters,
  minimumDistanceToSegmentMeters,
} from '../domain/geo-distance.js';

test('haversine distance returns a realistic short distance', () => {
  const distance = haversineDistanceMeters(
    { latitude: 36, longitude: 129.4 },
    { latitude: 36.001, longitude: 129.4 },
  );
  assert.ok(distance > 111 && distance < 112);
});

test('segment distance detects a spot crossed between samples', () => {
  const result = minimumDistanceToSegmentMeters(
    { latitude: 36, longitude: 129.4 },
    { latitude: 36, longitude: 129.399 },
    { latitude: 36, longitude: 129.401 },
  );
  assert.ok(result.distanceM < 0.1);
  assert.ok(result.fraction > 0.49 && result.fraction < 0.51);
});

test('segment distance clamps to the nearest endpoint', () => {
  const result = minimumDistanceToSegmentMeters(
    { latitude: 36, longitude: 129.398 },
    { latitude: 36, longitude: 129.399 },
    { latitude: 36, longitude: 129.401 },
  );
  assert.equal(result.fraction, 0);
  assert.ok(result.distanceM > 89 && result.distanceM < 91);
});
