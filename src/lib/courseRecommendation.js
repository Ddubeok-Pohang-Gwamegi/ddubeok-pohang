/**
 * 조건 선택(/conditions) 답변으로 추천 코스 순위를 매긴다.
 *
 * 점수(100점 만점) = 테마 40 + 걷기 성향 25 + 여행 시간 20 + 출발지 15
 * 코스 데이터가 정적 6개라 서버 없이 클라이언트에서 계산한다.
 */

const CONDITIONS_KEY = 'ddubeok.courseConditions.v1';

// src/data/courses.js 의 SPOTS 상수와 같은 값. 첫 스텝 스팟으로 출발지를 판별한다.
const START_POINT_SPOT_IDS = {
  포항역: ['locgo-6bd415409d1696195db4ce8142dc3583'],
  시외버스터미널: [
    'locgo-be674b29b4c66ddd3c760dddae917f78',
    'locgo-7eb32f4ea3b01585e77c308674eb1c6b',
  ],
};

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

const HALF_DAY_HOURS = 5;

export function readCourseConditions() {
  try {
    const raw = window.localStorage.getItem(CONDITIONS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      startPoint: typeof parsed.startPoint === 'string' ? parsed.startPoint : '',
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

function scoreTheme(course, atmosphere) {
  if (atmosphere.length === 0) return { points: 40, matched: [] };
  const courseTags = new Set(Array.isArray(course.tags) ? course.tags : []);
  const matched = atmosphere.filter((theme) => (
    (THEME_ALIASES[theme] ?? [theme]).some((alias) => courseTags.has(alias))
  ));
  return { points: Math.round((40 * matched.length) / atmosphere.length), matched };
}

function scoreWalking(course, walkingPreference) {
  const wanted = WALKING_LEVEL[walkingPreference];
  const actual = WALKING_LEVEL[course.walking];
  if (!wanted || !actual) return { points: 13, exact: false };
  const gap = Math.abs(wanted - actual);
  return { points: gap === 0 ? 25 : gap === 1 ? 12 : 0, exact: gap === 0 };
}

function scoreDuration(course, duration) {
  const hours = parseDurationHours(course.duration);
  if (hours == null || !duration) return { points: 10, fits: false };

  if (duration.includes('반나절')) {
    const points = hours <= HALF_DAY_HOURS ? 20 : Math.max(0, Math.round(20 - (hours - HALF_DAY_HOURS) * 10));
    return { points, fits: hours <= HALF_DAY_HOURS };
  }
  if (duration.includes('하루')) {
    const points = hours >= HALF_DAY_HOURS ? 20 : Math.max(0, Math.round(20 - (HALF_DAY_HOURS - hours) * 8));
    return { points, fits: hours >= HALF_DAY_HOURS };
  }
  // 1박 2일 이상: 어떤 코스든 들어가므로 긴 코스를 조금 더 쳐준다.
  return { points: Math.min(20, Math.round(14 + hours)), fits: true };
}

function scoreStart(course, startPoint) {
  const spotIds = START_POINT_SPOT_IDS[startPoint];
  // 숙소·현재 위치는 코스 출발지와 무관하므로 모든 코스에 같은 점수를 준다.
  if (!spotIds) return { points: 15, exact: false };
  const firstSpotId = course.steps?.[0]?.spotId;
  const exact = spotIds.includes(firstSpotId);
  return { points: exact ? 15 : 5, exact };
}

/**
 * @returns {{ course, score: number, reasons: string[] }[]} 점수 내림차순. 동점이면 원래 순서 유지.
 */
export function recommendCourses(courses, conditions) {
  const atmosphere = conditions?.atmosphere ?? [];

  return courses
    .map((course, index) => {
      const theme = scoreTheme(course, atmosphere);
      const walking = scoreWalking(course, conditions?.walkingPreference);
      const duration = scoreDuration(course, conditions?.duration);
      const start = scoreStart(course, conditions?.startPoint);

      const reasons = [];
      if (theme.matched.length > 0) reasons.push(theme.matched.map((tag) => `#${tag}`).join(' '));
      if (walking.exact) reasons.push(conditions.walkingPreference);
      if (duration.fits && conditions?.duration) reasons.push(`${conditions.duration}에 맞음`);
      if (start.exact) reasons.push(`${conditions.startPoint} 출발`);

      return {
        course,
        index,
        score: theme.points + walking.points + duration.points + start.points,
        reasons,
      };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ course, score, reasons }) => ({ course, score, reasons }));
}
