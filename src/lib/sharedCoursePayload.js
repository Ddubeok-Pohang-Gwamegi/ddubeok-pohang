// Publish only known fields. Do not propagate legacy placeholder transit/cost/difficulty.
export function buildSharedCoursePayload(course) {
  if (!Array.isArray(course.steps) || !course.steps.length) throw new Error('장소가 있는 코스만 공개할 수 있어요.');
  const steps = course.steps.map((step, index) => {
    const spotId = step.spotId || step.spot?.id;
    if (!spotId) throw new Error('장소 정보를 확인한 뒤 다시 공개해 주세요.');
    const { transit: _transit, ...spot } = step.spot ?? {};
    return {
      spotId,
      order: index + 1,
      duration: step.duration || '',
      ...(step.spot ? { spot } : {}),
    };
  });
  const first = steps[0].spot;
  return {
    title: course.title,
    duration: course.duration || '',
    steps,
    tags: ['유저코스'],
    spotsCount: steps.length,
    coverImage: first?.image || '',
    mapCenter: Number.isFinite(first?.lat) && Number.isFinite(first?.lng) ? [first.lat, first.lng] : [36.035, 129.36],
    mapZoom: 13,
  };
}

// 개인 저장 payload에만 보관하는 마지막 공개 시점 스냅샷이다.
// DB 컬럼을 추가하지 않으며, 공개본 자동 갱신 여부를 정확히 판단하는 데만 쓴다.
export function buildPublicationSnapshot(course) {
  return {
    title: course.title || '',
    description: course.description || '',
    duration: course.duration || '',
    steps: (course.steps || []).map((step) => ({
      spotId: String(step.spotId || step.spot?.id || ''),
      duration: step.duration || '',
    })),
  };
}

export function hasPublicationSnapshotChanged(course) {
  const snapshot = course?.publicationSnapshot;
  if (!snapshot) return false;
  return JSON.stringify(buildPublicationSnapshot(course)) !== JSON.stringify(snapshot);
}

export function cleanSharedCoursePayload(payload, creatorId) {
  if (!creatorId) return payload ?? {};
  const { cost: _cost, walking: _walking, difficulty: _difficulty, ...rest } = payload ?? {};
  return { ...rest, steps: (Array.isArray(rest.steps) ? rest.steps : []).map((step) => {
    const { transit: _transit, ...safe } = step;
    if (safe.spot) {
      const { transit: _spotTransit, ...spot } = safe.spot;
      safe.spot = spot;
    }
    return safe;
  }) };
}
