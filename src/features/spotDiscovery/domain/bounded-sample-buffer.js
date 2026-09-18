function requirePositiveInteger(value, fieldName) {
  if (!Number.isInteger(value) || value <= 0) {
    throw new TypeError(`${fieldName} must be a positive integer`);
  }
}

export function createBoundedSampleBuffer({ capacity = 500 } = {}) {
  requirePositiveInteger(capacity, 'capacity');
  let samples = [];
  let droppedCount = 0;

  const enqueue = (incoming) => {
    const additions = Array.isArray(incoming) ? incoming : [incoming];
    samples.push(...additions);
    const overflow = Math.max(0, samples.length - capacity);
    if (overflow > 0) {
      samples = samples.slice(overflow);
      droppedCount += overflow;
    }
    return { size: samples.length, dropped: overflow, droppedCount };
  };

  const take = (maximumCount = samples.length) => {
    requirePositiveInteger(maximumCount, 'maximumCount');
    const batch = samples.slice(0, maximumCount);
    samples = samples.slice(batch.length);
    return batch;
  };

  const restoreFront = (failedBatch) => {
    const restored = [...(failedBatch ?? []), ...samples];
    const overflow = Math.max(0, restored.length - capacity);
    samples = restored.slice(0, capacity);
    if (overflow > 0) droppedCount += overflow;
    return { size: samples.length, dropped: overflow, droppedCount };
  };

  return {
    enqueue,
    take,
    restoreFront,
    clear: () => { samples = []; },
    snapshot: () => ({ samples: [...samples], capacity, droppedCount }),
  };
}
