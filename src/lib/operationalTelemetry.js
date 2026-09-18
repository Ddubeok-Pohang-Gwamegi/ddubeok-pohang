export const OPERATIONAL_EVENTS = Object.freeze({
  APP_RENDER_FAILED: 'app_render_failed',
  SUPABASE_AUTH_FAILED: 'supabase_auth_failed',
  SUPABASE_PROFILE_FAILED: 'supabase_profile_failed',
  SUPABASE_PREFERENCES_FAILED: 'supabase_preferences_failed',
  SUPABASE_SAVED_COURSES_FAILED: 'supabase_saved_courses_failed',
  SUPABASE_SHARED_COURSES_FAILED: 'supabase_shared_courses_failed',
  TOUR_SPOTS_LIVE_FAILED: 'tour_spots_live_failed',
  TOUR_SPOTS_FALLBACK_FAILED: 'tour_spots_fallback_failed',
  TOUR_SPOT_DETAIL_LIVE_FAILED: 'tour_spot_detail_live_failed',
  TRANSIT_GRAPH_LOAD_FAILED: 'transit_graph_load_failed',
});

const EVENT_VALUES = new Set(Object.values(OPERATIONAL_EVENTS));
const recentEvents = new Map();
const REPORT_COOLDOWN_MS = 60_000;

/**
 * 운영 장애 횟수만 집계한다. 오류 객체, 좌표, 계정 정보, URL은 받거나 보내지 않는다.
 * 같은 탭에서 같은 이벤트가 연속 발생하면 1분에 한 번만 보고한다.
 */
export function reportOperationalEvent(event) {
  if (!EVENT_VALUES.has(event) || typeof fetch !== 'function') return;

  const now = Date.now();
  if (now - (recentEvents.get(event) ?? 0) < REPORT_COOLDOWN_MS) return;
  recentEvents.set(event, now);

  fetch('/api/operational-event', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event }),
    credentials: 'omit',
    keepalive: true,
  }).catch(() => {
    // Telemetry must never interrupt the user flow or recursively report itself.
  });
}
