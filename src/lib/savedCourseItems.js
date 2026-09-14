/**
 * "내가 담은 코스" 항목 형태.
 *
 *   kind: 'course' — 추천/공유 코스 북마크. courseId로 /course/:id 상세를 연다.
 *   kind: 'custom' — 지도에서 직접 만든 코스. steps에 스팟 스냅샷을 통째로 담는다.
 *
 * id는 저장 목록 안에서의 고유 키이며 DB의 saved_courses.course_key와 같다.
 */

export function todayString() {
  return new Date().toISOString().slice(0, 10);
}

export function courseBookmarkId(courseId) {
  return `course-${courseId}`;
}

export function buildCourseBookmark(course) {
  return {
    id: courseBookmarkId(course.id),
    kind: 'course',
    courseId: course.id,
    title: course.title || '포항 뚜벅이 코스',
    duration: course.duration || '',
    spots: Array.isArray(course.steps) ? course.steps.length : Number(course.spotsCount ?? 0),
    coverImage: course.coverImage || course.image || null,
    savedAt: todayString(),
  };
}

/**
 * localStorage·DB에서 읽은 값을 정규화한다.
 * 이전 버전 MapView는 kind 없이 숫자 id(Date.now())로 저장했으므로 custom으로 간주한다.
 */
export function normalizeSavedCourse(raw) {
  if (!raw || typeof raw !== 'object') return null;

  if (raw.kind === 'course') {
    if (raw.courseId == null) return null;
    return {
      ...raw,
      id: courseBookmarkId(raw.courseId),
      title: raw.title || '포항 뚜벅이 코스',
    };
  }

  if (raw.id == null) return null;
  const id = String(raw.id);
  return {
    ...raw,
    kind: 'custom',
    id: id.startsWith('custom-') ? id : `custom-${id}`,
    title: raw.title || '나만의 포항 뚜벅이 코스',
  };
}
