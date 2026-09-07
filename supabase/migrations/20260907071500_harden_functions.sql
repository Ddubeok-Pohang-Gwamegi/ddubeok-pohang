-- ============================================================================
-- 뚜벅포항 — 005. 함수 보안 강화
--
-- Supabase database linter 경고 대응:
--   0011 function_search_path_mutable
--   0028 anon_security_definer_function_executable
--   0029 authenticated_security_definer_function_executable
-- ============================================================================

-- ---------------------------------------------------------------------------
-- search_path 고정
--
-- search_path가 열려 있으면 호출자가 스키마를 앞에 끼워넣어 함수 안의 이름
-- 해석을 가로챌 수 있다. 두 함수 모두 NEW/OLD와 now()만 쓰므로 빈 search_path로
-- 충분하다(pg_catalog는 항상 암묵적으로 검색된다).
-- ---------------------------------------------------------------------------
alter function public.set_updated_at()          set search_path = '';
alter function public.protect_profile_columns() set search_path = '';


-- ---------------------------------------------------------------------------
-- RPC 노출 차단
--
-- public 스키마의 함수는 PostgREST가 /rest/v1/rpc/<name> 으로 자동 노출한다.
-- 함수 EXECUTE 권한은 기본적으로 PUBLIC에 부여되므로, anon/authenticated 에서
-- 개별 revoke 해도 PUBLIC 경유로 여전히 실행된다. PUBLIC에서 회수한 뒤
-- 실제로 필요한 역할에만 다시 부여한다.
-- ---------------------------------------------------------------------------

-- handle_new_user: auth.users의 트리거로만 쓰인다. 외부에서 호출될 이유가 없다.
revoke execute on function public.handle_new_user() from public;
grant  execute on function public.handle_new_user() to postgres, supabase_auth_admin;

-- has_role / is_staff: RLS 정책 안에서 평가되므로 authenticated에는 EXECUTE가
-- 필요하다. 다만 anon은 이 함수를 쓰는 정책이 없으므로 제외한다.
-- 두 함수 모두 "호출자 본인"의 권한만 반환하므로 authenticated 노출은 무해하다.
revoke execute on function public.has_role(text) from public;
revoke execute on function public.is_staff()     from public;
grant  execute on function public.has_role(text) to authenticated;
grant  execute on function public.is_staff()     to authenticated;
