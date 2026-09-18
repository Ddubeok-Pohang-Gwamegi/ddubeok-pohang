// Publish only known fields. Do not propagate legacy placeholder transit/cost/difficulty.
export function buildSharedCoursePayload(course) {
  if (!Array.isArray(course.steps) || !course.steps.length) throw new Error('장소가 있는 코스만 공개할 수 있어요.');
  const steps = course.steps.map((step, index) => {
    const spotId = step.spotId || step.spot?.id;
    if (!spotId) throw new Error('장소 정보를 확인한 뒤 다시 공개해 주세요.');
    const { transit: _transit, ...spot } = step.spot ?? {};
    return { spotId, order: index + 1, ...(step.spot ? { spot } : {}) };
  });
  const first = steps[0].spot;
  return {
    title: course.title, steps, tags: ['유저코스'], spotsCount: steps.length,
    coverImage: first?.image || '',
    mapCenter: Number.isFinite(first?.lat) && Number.isFinite(first?.lng) ? [first.lat, first.lng] : [36.035, 129.36],
    mapZoom: 13,
  };
}

export function cleanSharedCoursePayload(payload, creatorId) {
  if (!creatorId) return payload ?? {};
  const { cost: _cost, walking: _walking, difficulty: _difficulty, duration: _duration, ...rest } = payload ?? {};
  return { ...rest, steps: (Array.isArray(rest.steps) ? rest.steps : []).map((step) => {
    const { transit: _transit, duration: _stay, ...safe } = step;
    if (safe.spot) {
      const { transit: _spotTransit, ...spot } = safe.spot;
      safe.spot = spot;
    }
    return safe;
  }) };
}
