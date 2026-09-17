import { getRecommendationDuration } from './editorialCourseTime.js';

/**
 * 조건 선택(/conditions) 답변으로 추천 코스 순위를 매긴다.
 * 1. 여행 시간 일치 (Hard Filter)
 * 2. 걷기 강도 일치 (Hard Filter)
 * 3. 테마 일치도로 순위 정렬
 * 4. 일치하는 코스가 없을 때만 fallback 유사 코스 추천
 */

const CONDITIONS_KEY = 'ddubeok.courseConditions.v1';

// 조건 화면의 분위기 태그 → 코스 데이터에서 같은 의미로 쓰이는 태그들
const THEME_ALIASES = {
  바다: ['바다', '해변', '크루즈', '일출'],
  시장: ['시장', '먹방', '가성비'],
  야경: ['야경'],
  골목: ['골목', '레트로', '역사', '드라마'],
  힐링: ['힐링', '솔밭', '공원', '자연', '설화'],
  사진: ['사진', '인생샷', '전망대'],
};

const WALKING_LEVEL = {
  '많이 걷기': 3,
  '적당히 걷기': 2,
  '조금 걷기': 1,
  '최소 걷기': 1,
};

const HALF_DAY_HOURS = 4;

export function readCourseConditions() {
  try {
    const raw = window.localStorage.getItem(CONDITIONS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      duration: typeof parsed.duration === 'string' ? parsed.duration : '',
      walkingPreference: typeof parsed.walkingPreference === 'string' ? parsed.walkingPreference : '',
      taxiPreference: parsed.taxiPreference === true,
      atmosphere: Array.isArray(parsed.atmosphere) ? parsed.atmosphere.filter((tag) => typeof tag === 'string') : [],
    };
  } catch {
    return null;
  }
}

export function saveCourseConditions(conditions) {
  try {
    window.localStorage.setItem(CONDITIONS_KEY, JSON.stringify(conditions));
  } catch {
    // 사생활 모드 등에서 저장 실패 — 이번 세션 추천만 못 이어갈 뿐 치명적이지 않다.
  }
}

export function clearCourseConditions() {
  try {
    window.localStorage.removeItem(CONDITIONS_KEY);
  } catch {
    // 무시
  }
}

/** '4시간 30분' → 4.5, 해석 불가면 null */
export function parseDurationHours(text) {
  if (typeof text !== 'string') return null;
  const hours = text.match(/(\d+(?:\.\d+)?)\s*시간/);
  const minutes = text.match(/(\d+)\s*분/);
  if (!hours && !minutes) return null;
  return (hours ? Number(hours[1]) : 0) + (minutes ? Number(minutes[1]) / 60 : 0);
}

export function matchesDuration(course, duration) {
  if (!duration) return true;
  const recommendationDuration = getRecommendationDuration(course);
  if (recommendationDuration) {
    if (duration.includes('1박') || duration.includes('2일')) return recommendationDuration === 'overnight';
    if (duration.includes('짧게') || duration.includes('2~4') || duration.includes('반나절')) return recommendationDuration === 'short';
    if (duration.includes('여유') || duration.includes('4~6') || duration.includes('하루')) return recommendationDuration === 'relaxed';
  }
  const dayCount = Number(course.dayCount ?? 1);
  if (duration.includes('1박') || duration.includes('2일')) {
    return dayCount >= 2;
  }
  if (dayCount >= 2) return false;

  const hours = parseDurationHours(course.duration);
  if (hours == null) return true;

  // 짧게 둘러보기 (약 2~4시간)
  if (duration.includes('짧게') || duration.includes('2~4') || duration.includes('반나절')) {
    return hours <= 4;
  }
  // 여유롭게 즐기기 (약 4~6시간)
  if (duration.includes('여유') || duration.includes('4~6') || duration.includes('하루')) {
    return hours > 4;
  }
  return true;
}

export function matchesWalking(course, walkingPreference) {
  if (!walkingPreference) return true;
  const actual = course.walking;
  if (walkingPreference === '많이 걷기') return actual === '많이 걷기';
  if (walkingPreference === '적당히 걷기') return actual === '적당히 걷기';
  if (walkingPreference === '최소 걷기') return actual === '최소 걷기' || actual === '조금 걷기';
  return true;
}

function getMatchedThemes(course, atmosphere) {
  if (!Array.isArray(atmosphere) || atmosphere.length === 0) return [];
  const courseTags = new Set(Array.isArray(course.tags) ? course.tags : []);
  return atmosphere.filter((theme) => (
    (THEME_ALIASES[theme] ?? [theme]).some((alias) => courseTags.has(alias))
  ));
}

/**
 * 1. 여행 시간 일치 코스군 우선 추출 (시간 조건은 반드시 유지)
 * 2. 시간대 내에서 걷기 강도 일치 코스 추출
 * 3. 테마 일치도로 순위 정렬
 * 4. 걷기까지 일치하는 코스가 없으면 같은 시간대 내에서 걷기 난이도가 가장 가까운 코스를 부분 일치 fallback으로 반환
 *
 * @returns {({ course, reasons: string[] }[]) & { isFallback?: boolean, exactCount?: number }}
 */
export function recommendCourses(courses, conditions) {
  const atmosphere = conditions?.atmosphere ?? [];
  const durationCond = conditions?.duration || '';
  const walkingCond = conditions?.walkingPreference || '';

  const buildReason = (course, isExactWalk) => {
    const matchedThemes = getMatchedThemes(course, atmosphere);
    const reasons = [];
    if (matchedThemes.length > 0) reasons.push(matchedThemes.map((t) => `#${t}`).join(' '));
    if (isExactWalk && walkingCond) reasons.push(walkingCond);
    return { reasons, themeCount: matchedThemes.length };
  };

  // 1단계: 여행 시간 일치 코스군 필터
  const timeCandidates = courses.filter((course) => matchesDuration(course, durationCond));
  const otherTimeCourses = courses.filter((course) => !matchesDuration(course, durationCond));

  // 2단계: 시간 일치 코스군 내에서 걷기 일치 코스 필터
  const exactCandidates = timeCandidates.filter((course) => matchesWalking(course, walkingCond));

  if (exactCandidates.length > 0) {
    // 완전 일치 코스: 테마 일치도 내림차순 정렬
    const sortedExacts = exactCandidates
      .map((course, idx) => ({ course, ...buildReason(course, true), idx }))
      .sort((a, b) => b.themeCount - a.themeCount || a.idx - b.idx);

    // 같은 시간대의 나머지 코스 (걷기 불일치)
    const timeOnly = timeCandidates
      .filter((course) => !matchesWalking(course, walkingCond))
      .map((course, idx) => ({ course, ...buildReason(course, false), idx }))
      .sort((a, b) => b.themeCount - a.themeCount || a.idx - b.idx);

    // 다른 시간대 코스
    const otherTime = otherTimeCourses
      .map((course, idx) => ({ course, ...buildReason(course, matchesWalking(course, walkingCond)), idx }))
      .sort((a, b) => b.themeCount - a.themeCount || a.idx - b.idx);

    const result = [...sortedExacts, ...timeOnly, ...otherTime].map(({ course, reasons }) => ({ course, reasons }));
    result.isFallback = false;
    result.exactCount = sortedExacts.length;
    return result;
  }

  // 3단계: 시간 일치 코스 내에서 걷기 조건까지 일치하는 코스가 없는 경우
  // 원칙: 시간은 반드시 유지하고, 같은 시간대 내에서 걷기 강도 차이가 가장 적은 코스를 부분 일치 fallback으로 추천
  const wantedLevel = WALKING_LEVEL[walkingCond] ?? 2;
  const targetPool = timeCandidates.length > 0 ? timeCandidates : courses;

  const fallbacks = targetPool
    .map((course, idx) => {
      const actualLevel = WALKING_LEVEL[course.walking] ?? 2;
      const walkGap = Math.abs(wantedLevel - actualLevel);
      return { course, walkGap, ...buildReason(course, false), idx };
    })
    .sort((a, b) => a.walkGap - b.walkGap || b.themeCount - a.themeCount || a.idx - b.idx);

  const otherPool = timeCandidates.length > 0 ? otherTimeCourses : [];
  const otherSorted = otherPool
    .map((course, idx) => ({ course, ...buildReason(course, matchesWalking(course, walkingCond)), idx }))
    .sort((a, b) => b.themeCount - a.themeCount || a.idx - b.idx);

  const result = [...fallbacks, ...otherSorted].map(({ course, reasons }) => ({ course, reasons }));
  result.isFallback = true;
  result.exactCount = 0;
  return result;
}
