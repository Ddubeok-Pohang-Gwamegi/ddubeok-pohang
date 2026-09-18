import { upsertVisitCandidates } from './candidate-deduplicator.js';
import { detectVisitCandidates } from './candidate-detector.js';
import {
  mergeTrackingPolicy,
  observedAtMs,
  validateLocationSample,
} from './sample-quality.js';

function stringIdSet(values) {
  return new Set(Array.from(values ?? [], (value) => String(value)));
}

export function createSpotDiscoveryEngine({
  spots = [],
  visitedSpotIds = [],
  policy: policyOverrides = {},
  spatialIndex = null,
} = {}) {
  const policy = mergeTrackingPolicy(policyOverrides);
  const visited = stringIdSet(visitedSpotIds);
  let previousSample = null;
  let candidatesBySpotId = {};

  const ingestSample = (sample, { referenceTimeMs = observedAtMs(sample) } = {}) => {
    const validation = validateLocationSample(sample, {
      maximumAccuracyM: policy.maximumPathAccuracyM,
      referenceTimeMs,
      maximumSampleAgeMs: policy.maximumSampleAgeMs,
    });
    if (!validation.valid) {
      return {
        accepted: false,
        reasons: validation.reasons,
        addedCandidates: [],
        candidatesBySpotId: { ...candidatesBySpotId },
      };
    }

    const previousObservedAtMs = observedAtMs(previousSample);
    if (
      previousObservedAtMs !== null
      && validation.observedAtMs <= previousObservedAtMs
    ) {
      return {
        accepted: false,
        reasons: ['NON_FORWARD_TIME'],
        addedCandidates: [],
        candidatesBySpotId: { ...candidatesBySpotId },
      };
    }

    const candidateSpots = spatialIndex
      ? spatialIndex.queryForSamples(previousSample, sample)
      : spots;
    const addedCandidates = detectVisitCandidates({
      spots: candidateSpots,
      previousSample,
      currentSample: sample,
      visitedSpotIds: visited,
      candidateSpotIds: Object.keys(candidatesBySpotId),
      policy,
      referenceTimeMs,
    });
    candidatesBySpotId = upsertVisitCandidates(candidatesBySpotId, addedCandidates);
    previousSample = sample;

    return {
      accepted: true,
      reasons: [],
      addedCandidates,
      candidatesBySpotId: { ...candidatesBySpotId },
    };
  };

  const markVisited = (spotIds) => {
    for (const value of spotIds ?? []) {
      const spotId = String(value);
      visited.add(spotId);
      delete candidatesBySpotId[spotId];
    }
  };

  const resetTrack = () => {
    previousSample = null;
  };

  const snapshot = () => ({
    previousSample,
    visitedSpotIds: [...visited],
    candidatesBySpotId: { ...candidatesBySpotId },
  });

  return {
    ingestSample,
    markVisited,
    resetTrack,
    snapshot,
  };
}
