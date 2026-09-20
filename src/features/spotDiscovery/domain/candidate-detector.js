import {
  haversineDistanceMeters,
  isCoordinate,
  minimumDistanceToSegmentMeters,
} from './geo-distance.js';
import {
  evaluateInterpolation,
  mergeTrackingPolicy,
  observedAtMs,
  validateLocationSample,
} from './sample-quality.js';

export const DETECTION_TYPES = Object.freeze({
  DIRECT_PROXIMITY: 'DIRECT_PROXIMITY',
  PATH_PROXIMITY: 'PATH_PROXIMITY',
});

export const CANDIDATE_CONFIDENCE = Object.freeze({
  HIGH: 'HIGH',
  STANDARD: 'STANDARD',
});

function stringIdSet(values) {
  return new Set(Array.from(values ?? [], (value) => String(value)));
}

export function normalizeSpotForDetection(spot, policyOverrides = {}) {
  const policy = mergeTrackingPolicy(policyOverrides);
  const normalized = {
    id: spot?.id == null ? '' : String(spot.id),
    latitude: Number(
      spot?.verificationLatitude
      ?? spot?.verification_latitude
      ?? spot?.latitude
      ?? spot?.lat,
    ),
    longitude: Number(
      spot?.verificationLongitude
      ?? spot?.verification_longitude
      ?? spot?.longitude
      ?? spot?.lng,
    ),
    visitRadiusM: Number(
      spot?.visitRadiusM
      ?? spot?.visit_radius_m
      ?? policy.defaultVisitRadiusM,
    ),
    visitEligible: spot?.visitEligible ?? spot?.visit_eligible ?? true,
    isActive: spot?.isActive ?? spot?.is_active ?? true,
  };

  if (!normalized.id || !isCoordinate(normalized)) return null;
  if (!Number.isFinite(normalized.visitRadiusM) || normalized.visitRadiusM <= 0) return null;
  return normalized;
}

function confidenceFor({ nearestDistanceM, radiusM, worstAccuracyM, policy }) {
  return (
    worstAccuracyM <= policy.highConfidenceAccuracyM
    && nearestDistanceM <= radiusM
  )
    ? CANDIDATE_CONFIDENCE.HIGH
    : CANDIDATE_CONFIDENCE.STANDARD;
}

function directCandidate(spot, sample, policy, referenceTimeMs) {
  const validation = validateLocationSample(sample, {
    maximumAccuracyM: policy.maximumDirectAccuracyM,
    referenceTimeMs,
    maximumSampleAgeMs: policy.maximumSampleAgeMs,
  });
  if (!validation.valid) return null;

  const nearestDistanceM = haversineDistanceMeters(spot, sample);
  if (nearestDistanceM > spot.visitRadiusM) return null;

  return {
    spotId: spot.id,
    detectionType: DETECTION_TYPES.DIRECT_PROXIMITY,
    nearestDistanceM,
    bestAccuracyM: sample.accuracyM,
    worstAccuracyM: sample.accuracyM,
    observedFromMs: validation.observedAtMs,
    observedToMs: validation.observedAtMs,
    confidence: confidenceFor({
      nearestDistanceM,
      radiusM: spot.visitRadiusM,
      worstAccuracyM: sample.accuracyM,
      policy,
    }),
  };
}

function pathCandidate(spot, previousSample, currentSample, policy) {
  if (!previousSample) return null;
  const interpolation = evaluateInterpolation(previousSample, currentSample, policy);
  if (!interpolation.valid) return null;

  const proximity = minimumDistanceToSegmentMeters(spot, previousSample, currentSample);
  if (proximity.distanceM > spot.visitRadiusM) return null;

  const worstAccuracyM = Math.max(previousSample.accuracyM, currentSample.accuracyM);
  return {
    spotId: spot.id,
    detectionType: DETECTION_TYPES.PATH_PROXIMITY,
    nearestDistanceM: proximity.distanceM,
    bestAccuracyM: Math.min(previousSample.accuracyM, currentSample.accuracyM),
    worstAccuracyM,
    observedFromMs: observedAtMs(previousSample),
    observedToMs: observedAtMs(currentSample),
    segmentFraction: proximity.fraction,
    confidence: confidenceFor({
      nearestDistanceM: proximity.distanceM,
      radiusM: spot.visitRadiusM,
      worstAccuracyM,
      policy,
    }),
  };
}

export function detectVisitCandidates({
  spots,
  previousSample = null,
  currentSample,
  visitedSpotIds = [],
  candidateSpotIds = [],
  policy: policyOverrides = {},
  referenceTimeMs = observedAtMs(currentSample),
}) {
  const policy = mergeTrackingPolicy(policyOverrides);
  const visited = stringIdSet(visitedSpotIds);
  const existingCandidates = stringIdSet(candidateSpotIds);
  const results = [];

  for (const rawSpot of spots ?? []) {
    const spot = normalizeSpotForDetection(rawSpot, policy);
    if (!spot || !spot.isActive || !spot.visitEligible) continue;
    if (visited.has(spot.id) || existingCandidates.has(spot.id)) continue;

    const direct = directCandidate(spot, currentSample, policy, referenceTimeMs);
    if (direct) {
      results.push(direct);
      continue;
    }

    const path = pathCandidate(spot, previousSample, currentSample, policy);
    if (path) results.push(path);
  }

  return results;
}
