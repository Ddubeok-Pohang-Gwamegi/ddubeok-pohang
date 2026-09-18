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

/**
 * Hobby 배포의 서버리스 함수 한도를 넘지 않도록 운영 오류 집계는 전송하지 않는다.
 * 호출부의 기존 오류 처리·fallback에는 영향을 주지 않는다.
 */
export function reportOperationalEvent(_event) {
  // 의도적인 no-op: 사용자 흐름을 위한 오류 처리와 분리된 보조 관측 기능이다.
}
