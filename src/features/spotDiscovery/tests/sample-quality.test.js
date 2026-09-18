import assert from 'node:assert/strict';
import test from 'node:test';

import {
  evaluateInterpolation,
  validateLocationSample,
} from '../domain/sample-quality.js';

const sample = (longitude, observedAtMs, accuracyM = 10) => ({
  latitude: 36,
  longitude,
  accuracyM,
  observedAtMs,
});

test('a recent accurate location sample is valid', () => {
  const result = validateLocationSample(sample(129.4, 10_000), {
    referenceTimeMs: 12_000,
  });
  assert.equal(result.valid, true);
});

test('stale and inaccurate samples are rejected with explicit reasons', () => {
  const result = validateLocationSample(sample(129.4, 10_000, 90), {
    referenceTimeMs: 50_001,
  });
  assert.equal(result.valid, false);
  assert.ok(result.reasons.includes('LOW_ACCURACY'));
  assert.ok(result.reasons.includes('STALE_SAMPLE'));
});

test('normal vehicle speed remains eligible for interpolation', () => {
  const result = evaluateInterpolation(
    sample(129.399, 10_000),
    sample(129.401, 20_000),
  );
  assert.equal(result.valid, true);
  assert.ok(result.impliedSpeedMps > 15);
});

test('long gaps and impossible jumps are rejected', () => {
  const longGap = evaluateInterpolation(
    sample(129.399, 10_000),
    sample(129.401, 80_000),
  );
  assert.equal(longGap.valid, false);
  assert.ok(longGap.reasons.includes('GAP_TOO_LONG'));

  const jump = evaluateInterpolation(
    sample(129.4, 10_000),
    sample(130.4, 11_000),
  );
  assert.equal(jump.valid, false);
  assert.ok(jump.reasons.includes('IMPOSSIBLE_SPEED'));
});
