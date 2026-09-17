function orderedPlaceIds(course) {
  if (!Array.isArray(course?.steps) || course.steps.length === 0) return null;
  const ids = course.steps.map((step) => {
    const id = step.spotId || step.spot?.id;
    return typeof id === 'string' && id.trim() ? id.trim() : null;
  });
  return ids.every(Boolean) ? ids : null;
}

export function sameCourseStops(first, second) {
  const a = orderedPlaceIds(first);
  const b = orderedPlaceIds(second);
  return Boolean(a && b && a.length === b.length && a.every((id, index) => id === b[index]));
}

export async function customCourseKey(course) {
  const ids = orderedPlaceIds(course);
  if (!ids) throw new Error('장소를 확인할 수 없어 코스를 저장하지 못했습니다.');
  if (!globalThis.crypto?.subtle) throw new Error('안전한 연결(HTTPS)에서 다시 시도해 주세요.');
  const bytes = new TextEncoder().encode(JSON.stringify(ids));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return `custom-${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

export function isEditorialCourse(course) {
  return course?.creatorId == null && String(course?.sourceKey || '').startsWith('editorial-');
}
