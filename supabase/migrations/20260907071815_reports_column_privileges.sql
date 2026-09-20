-- ============================================================================
-- 뚜벅포항 — 007. reports 운영자 전용 컬럼 차단 (004 수정)
--
-- 004의 `revoke select (admin_note, ...)` 는 효과가 없었다.
-- PostgreSQL에서 테이블 단위 SELECT 권한은 모든 컬럼을 포함하며,
-- 컬럼 단위 revoke가 테이블 단위 부여를 깎아내지 못하기 때문이다.
-- 테이블 권한을 회수한 뒤 허용 컬럼만 다시 부여해야 한다.
--
-- 결과: admin_note / assigned_admin_id 는 클라이언트에서 읽지도 쓰지도 못한다.
--
-- ⚠️ 운영자 콘솔은 service_role을 쓰는 서버 경로로 만들어야 한다.
--    moderator/admin도 PostgREST에서는 결국 authenticated 역할이라,
--    컬럼 권한만으로는 운영자와 일반 사용자를 구분할 수 없다.
-- ============================================================================

revoke select, insert, update on public.reports from anon, authenticated;

grant select (
  id, reporter_id, category, title, content,
  target_course_id, target_user_id, target_spot_id, target_name_snapshot,
  status, created_at, updated_at, resolved_at
) on public.reports to authenticated;

grant insert (
  reporter_id, category, title, content,
  target_course_id, target_user_id, target_spot_id, target_name_snapshot
) on public.reports to authenticated;

-- 운영자의 상태 변경은 reports_update_staff 정책이 행 단위로 통제한다.
grant update (status, resolved_at) on public.reports to authenticated;
