import { createSpotDiscoveryEngine } from './discovery-engine.js';
import { observedAtMs } from './sample-quality.js';

function requirePositiveInteger(value, fieldName) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new TypeError(`${fieldName} must be a positive integer`);
  }
}

export function downsampleTrack(samples, intervalMs) {
  requirePositiveInteger(intervalMs, 'intervalMs');
  const rows = samples ?? [];
  if (rows.length <= 2) return [...rows];

  const selected = [rows[0]];
  let lastSelectedAtMs = observedAtMs(rows[0]);
  for (let index = 1; index < rows.length - 1; index += 1) {
    const timestamp = observedAtMs(rows[index]);
    if (
      timestamp !== null
      && lastSelectedAtMs !== null
      && timestamp - lastSelectedAtMs >= intervalMs
    ) {
      selected.push(rows[index]);
      lastSelectedAtMs = timestamp;
    }
  }

  const last = rows.at(-1);
  if (selected.at(-1) !== last) selected.push(last);
  return selected;
}

export function replayTrack({
  spots,
  samples,
  visitedSpotIds = [],
  policy = {},
  spatialIndex = null,
}) {
  const engine = createSpotDiscoveryEngine({
    spots,
    visitedSpotIds,
    policy,
    spatialIndex,
  });
  const rejectionReasons = {};
  const detectionTypeCounts = {};
  let acceptedSampleCount = 0;
  let rejectedSampleCount = 0;
  let maximumCandidatesAddedByOneSample = 0;

  for (const sample of samples ?? []) {
    const result = engine.ingestSample(sample);
    if (result.accepted) {
      acceptedSampleCount += 1;
      maximumCandidatesAddedByOneSample = Math.max(
        maximumCandidatesAddedByOneSample,
        result.addedCandidates.length,
      );
      for (const candidate of result.addedCandidates) {
        detectionTypeCounts[candidate.detectionType] = (
          detectionTypeCounts[candidate.detectionType] ?? 0
        ) + 1;
      }
    } else {
      rejectedSampleCount += 1;
      for (const reason of result.reasons) {
        rejectionReasons[reason] = (rejectionReasons[reason] ?? 0) + 1;
      }
    }
  }

  const candidates = Object.values(engine.snapshot().candidatesBySpotId)
    .sort((left, right) => String(left.spotId).localeCompare(String(right.spotId)));
  const timestamps = (samples ?? []).map(observedAtMs).filter(Number.isFinite);

  return {
    inputSampleCount: (samples ?? []).length,
    acceptedSampleCount,
    rejectedSampleCount,
    rejectionReasons,
    candidateCount: candidates.length,
    candidateSpotIds: candidates.map((candidate) => candidate.spotId),
    detectionTypeCounts,
    maximumCandidatesAddedByOneSample,
    durationMs: timestamps.length < 2
      ? 0
      : Math.max(...timestamps) - Math.min(...timestamps),
    candidates,
  };
}

export function compareSamplingIntervals({
  spots,
  samples,
  intervalsMs,
  visitedSpotIds = [],
  policy = {},
}) {
  const baseline = replayTrack({ spots, samples, visitedSpotIds, policy });
  const baselineIds = new Set(baseline.candidateSpotIds);
  const comparisons = [];

  for (const intervalMs of intervalsMs ?? []) {
    requirePositiveInteger(intervalMs, 'intervalMs');
    const sampledTrack = downsampleTrack(samples, intervalMs);
    const replay = replayTrack({
      spots,
      samples: sampledTrack,
      visitedSpotIds,
      policy,
    });
    const foundIds = new Set(replay.candidateSpotIds);
    const missedSpotIds = [...baselineIds].filter((id) => !foundIds.has(id));
    const additionalSpotIds = replay.candidateSpotIds.filter((id) => !baselineIds.has(id));

    comparisons.push({
      intervalMs,
      sampledPointCount: sampledTrack.length,
      candidateCount: replay.candidateCount,
      retainedCandidateRate: baseline.candidateCount === 0
        ? 1
        : (baseline.candidateCount - missedSpotIds.length) / baseline.candidateCount,
      missedSpotIds,
      additionalSpotIds,
      replay,
    });
  }

  return { baseline, comparisons };
}
