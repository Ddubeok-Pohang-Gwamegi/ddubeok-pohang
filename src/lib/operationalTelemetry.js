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

const allowed = new Set(Object.values(OPERATIONAL_EVENTS));

export function createOperationalReporter({ send, now = Date.now }) {
  const lastSent = new Map();
  return (event) => {
    if (!allowed.has(event)) return;
    const time = now();
    if (lastSent.has(event) && time - lastSent.get(event) < 60_000) return;
    lastSent.set(event, time);
    try { Promise.resolve(send(event)).catch(() => {}); } catch { /* Never break the original error handling. */ }
  };
}

// Reuse a deployed function's POST method; no additional serverless function.
export const reportOperationalEvent = createOperationalReporter({
  send: (event) => {
    if (typeof window === 'undefined') return;
    return fetch('/api/tour-spots', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event }), credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true,
    });
  },
});
