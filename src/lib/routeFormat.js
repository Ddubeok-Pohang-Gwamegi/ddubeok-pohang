/**
 * 길찾기 화면 전용 표시 포맷터.
 *
 * scripts/try-route.mjs의 터미널 포맷터와 같은 규칙을 따른다 —
 * 분 단위 반올림, 초 표시 금지 (거짓 정밀도는 신뢰를 깎는다. plan.md 규칙 4).
 */

export function formatClock(seconds) {
  const total = Math.round(seconds);
  const h = Math.floor(total / 3600) % 24;
  const m = Math.floor((total % 3600) / 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDuration(seconds) {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}분`;
  return `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
}

export function formatKrw(value) {
  return value > 0 ? `${Math.round(value).toLocaleString('ko-KR')}원` : '무료';
}

export const CONFIDENCE_META = {
  high: { mark: '●', label: '확실' },
  medium: { mark: '◐', label: '보통' },
  low: { mark: '○', label: '낮음' },
};

export function timeStringToSeconds(value) {
  const [hours, minutes] = String(value ?? '10:00').split(':').map(Number);
  return (hours || 0) * 3600 + (minutes || 0) * 60;
}

export function currentTimeString(at = new Date()) {
  return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
}

/**
 * URL의 `at=now`는 페이지를 연 시점의 현재 시각으로 해석한다.
 * 예전 버전이 남긴 과거 HH:mm도 10분 넘게 지났다면 현재 출발로 복구한다.
 * 미래 시각과 방금 선택한 과거 시각은 예약/명시 시각으로 보존한다.
 */
export function resolveDepartureTime(raw, at = new Date(), staleAfterSeconds = 10 * 60) {
  const current = currentTimeString(at);
  if (!raw || raw === 'now') return { mode: 'now', value: current };
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(raw)) return { mode: 'now', value: current };

  const nowSeconds = at.getHours() * 3600 + at.getMinutes() * 60 + at.getSeconds();
  const selectedSeconds = timeStringToSeconds(raw);
  const elapsed = (nowSeconds - selectedSeconds + 24 * 3600) % (24 * 3600);
  const isClearlyPast = elapsed > staleAfterSeconds && elapsed < 12 * 3600;
  return isClearlyPast ? { mode: 'now', value: current } : { mode: 'scheduled', value: raw };
}
