import { haversineDistanceMeters, isCoordinate } from './geo-distance.js';

export const DEFAULT_TRACKING_POLICY = Object.freeze({
  defaultVisitRadiusM: 50,
  maximumSampleAgeMs: 30_000,
  maximumDirectAccuracyM: 50,
  maximumPathAccuracyM: 60,
  maximumInterpolationGapMs: 30_000,
  maximumInterpolationDistanceM: 2_000,
  impossibleSpeedMps: 100,
  highConfidenceAccuracyM: 25,
  staleWatchThresholdMs: 15_000,
});

export function mergeTrackingPolicy(overrides = {}) {
  const policy = { ...DEFAULT_TRACKING_POLICY, ...overrides };
  for (const [key, value] of Object.entries(policy)) {
    if (!Number.isFinite(value) || value < 0) {
      throw new TypeError(`tracking policy ${key} must be a non-negative finite number`);
    }
  }
  return policy;
}

export function observedAtMs(sample) {
  if (Number.isFinite(sample?.observedAtMs)) return sample.observedAtMs;
  if (typeof sample?.observedAt === 'string') {
    const parsed = Date.parse(sample.observedAt);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function validateLocationSample(
  sample,
  {
    maximumAccuracyM = DEFAULT_TRACKING_POLICY.maximumDirectAccuracyM,
    referenceTimeMs = null,
    maximumSampleAgeMs = DEFAULT_TRACKING_POLICY.maximumSampleAgeMs,
  } = {},
) {
  const reasons = [];
  const timestamp = observedAtMs(sample);

  if (!isCoordinate(sample)) reasons.push('INVALID_COORDINATE');
  if (!Number.isFinite(sample?.accuracyM) || sample.accuracyM < 0) {
    reasons.push('INVALID_ACCURACY');
  } else if (sample.accuracyM > maximumAccuracyM) {
    reasons.push('LOW_ACCURACY');
  }
  if (timestamp === null) reasons.push('INVALID_TIMESTAMP');

  if (timestamp !== null && Number.isFinite(referenceTimeMs)) {
    if (timestamp > referenceTimeMs + 5_000) reasons.push('FUTURE_TIMESTAMP');
    if (referenceTimeMs - timestamp > maximumSampleAgeMs) reasons.push('STALE_SAMPLE');
  }

  return { valid: reasons.length === 0, reasons, observedAtMs: timestamp };
}

export function evaluateInterpolation(sampleA, sampleB, policyOverrides = {}) {
  const policy = mergeTrackingPolicy(policyOverrides);
  const first = validateLocationSample(sampleA, {
    maximumAccuracyM: policy.maximumPathAccuracyM,
  });
  const second = validateLocationSample(sampleB, {
    maximumAccuracyM: policy.maximumPathAccuracyM,
  });
  const reasons = [];

  if (!first.valid) reasons.push(...first.reasons.map((reason) => `START_${reason}`));
  if (!second.valid) reasons.push(...second.reasons.map((reason) => `END_${reason}`));

  if (first.observedAtMs !== null && second.observedAtMs !== null) {
    const gapMs = second.observedAtMs - first.observedAtMs;
    if (gapMs <= 0) reasons.push('NON_FORWARD_TIME');
    if (gapMs > policy.maximumInterpolationGapMs) reasons.push('GAP_TOO_LONG');

    if (isCoordinate(sampleA) && isCoordinate(sampleB) && gapMs > 0) {
      const distanceM = haversineDistanceMeters(sampleA, sampleB);
      const impliedSpeedMps = distanceM / (gapMs / 1_000);
      if (distanceM > policy.maximumInterpolationDistanceM) reasons.push('SEGMENT_TOO_LONG');
      if (impliedSpeedMps > policy.impossibleSpeedMps) reasons.push('IMPOSSIBLE_SPEED');

      return {
        valid: reasons.length === 0,
        reasons,
        gapMs,
        distanceM,
        impliedSpeedMps,
      };
    }
  }

  return {
    valid: reasons.length === 0,
    reasons,
    gapMs: null,
    distanceM: null,
    impliedSpeedMps: null,
  };
}
