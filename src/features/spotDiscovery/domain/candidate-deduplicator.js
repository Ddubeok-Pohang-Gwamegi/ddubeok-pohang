const DETECTION_PRIORITY = Object.freeze({
  PATH_PROXIMITY: 1,
  DIRECT_PROXIMITY: 2,
});

function earlier(left, right) {
  if (!Number.isFinite(left)) return right;
  if (!Number.isFinite(right)) return left;
  return Math.min(left, right);
}

function later(left, right) {
  if (!Number.isFinite(left)) return right;
  if (!Number.isFinite(right)) return left;
  return Math.max(left, right);
}

export function mergeVisitCandidate(existing, incoming) {
  if (!existing) return { ...incoming };
  if (String(existing.spotId) !== String(incoming.spotId)) {
    throw new TypeError('only candidates for the same spot can be merged');
  }

  const preferredDetection = (
    (DETECTION_PRIORITY[incoming.detectionType] ?? 0)
      > (DETECTION_PRIORITY[existing.detectionType] ?? 0)
  ) ? incoming.detectionType : existing.detectionType;

  return {
    ...existing,
    ...incoming,
    spotId: String(existing.spotId),
    detectionType: preferredDetection,
    nearestDistanceM: Math.min(existing.nearestDistanceM, incoming.nearestDistanceM),
    bestAccuracyM: Math.min(existing.bestAccuracyM, incoming.bestAccuracyM),
    worstAccuracyM: Math.min(existing.worstAccuracyM, incoming.worstAccuracyM),
    observedFromMs: earlier(existing.observedFromMs, incoming.observedFromMs),
    observedToMs: later(existing.observedToMs, incoming.observedToMs),
    confidence: existing.confidence === 'HIGH' || incoming.confidence === 'HIGH'
      ? 'HIGH'
      : 'STANDARD',
  };
}

export function upsertVisitCandidates(candidateMap, incomingCandidates) {
  const next = { ...(candidateMap ?? {}) };
  for (const candidate of incomingCandidates ?? []) {
    const spotId = String(candidate.spotId);
    next[spotId] = mergeVisitCandidate(next[spotId], { ...candidate, spotId });
  }
  return next;
}
