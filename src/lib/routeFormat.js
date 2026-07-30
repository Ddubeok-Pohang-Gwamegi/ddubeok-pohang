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
