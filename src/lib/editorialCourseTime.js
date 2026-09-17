// 화면의 체류 시간과 추천 시간대는 다른 정보다.
// - stay time: 타임라인에 적힌 장소별 체류 시간의 합계
// - recommendation duration: 이동권역까지 고려해 편집한 추천 시간대

const RECOMMENDATION_DURATION_BY_SOURCE_KEY = {
  'editorial-1': 'relaxed',
  'editorial-2': 'relaxed',
  'editorial-3': 'relaxed',
  'editorial-4': 'relaxed',
  'editorial-5': 'relaxed',
  'editorial-6': 'relaxed',
  'editorial-7': 'short',
  'editorial-8': 'short',
  'editorial-9': 'overnight',
  'editorial-10': 'overnight',
  'editorial-11': 'short',
};

const VALID_RECOMMENDATION_DURATIONS = new Set(['short', 'relaxed', 'overnight']);

export function parseStepStayMinutes(value) {
  if (typeof value !== 'string') return 0;
  const hours = value.match(/(\d+)\s*시간/);
  const minutes = value.match(/(\d+)\s*분/);
  return (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0);
}

function formatMinutes(minutes) {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours > 0 && remainder > 0) return `${hours}시간 ${remainder}분`;
  if (hours > 0) return `${hours}시간`;
  if (remainder > 0) return `${remainder}분`;
  return '';
}

export function getCourseStayDuration(course) {
  const steps = Array.isArray(course?.steps) ? course.steps : [];
  const byDay = new Map();

  for (const step of steps) {
    const minutes = parseStepStayMinutes(step?.duration);
    if (minutes <= 0) continue;
    const day = Number(String(step.duration).match(/(\d+)일차/)?.[1] ?? 1);
    byDay.set(day, (byDay.get(day) ?? 0) + minutes);
  }

  if (byDay.size === 0) {
    return { label: course?.duration || '정보 없음', minutes: 0, byDay: [] };
  }

  const days = [...byDay.entries()].sort(([a], [b]) => a - b);
  const minutes = days.reduce((sum, [, value]) => sum + value, 0);
  const multiDay = Number(course?.dayCount ?? 1) >= 2 || days.length > 1;
  const label = multiDay
    ? days.map(([day, value]) => `${day}일차 ${formatMinutes(value)}`).join(' · ')
    : formatMinutes(minutes);

  return { label, minutes, byDay: days };
}

export function getRecommendationDuration(course) {
  const explicit = course?.recommendationDuration ?? course?.payload?.recommendationDuration;
  if (VALID_RECOMMENDATION_DURATIONS.has(explicit)) return explicit;
  return RECOMMENDATION_DURATION_BY_SOURCE_KEY[course?.sourceKey] ?? null;
}
