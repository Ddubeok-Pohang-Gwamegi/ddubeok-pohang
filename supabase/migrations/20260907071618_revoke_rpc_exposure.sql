-- ============================================================================
-- 뚜벅포항 — 006. RPC 노출 실제 회수
--
-- 005에서 PUBLIC의 EXECUTE만 회수했으나 경고가 남았다.
-- Supabase는 public 스키마 함수에 anon/authenticated EXECUTE를 "명시적으로"
-- 부여한다(기본 권한). PUBLIC에서 회수해도 이 명시적 부여가 살아 있어
-- /rest/v1/rpc/<name> 으로 여전히 호출된다. 역할별로 직접 회수해야 한다.
--
-- 주의: set_updated_at / protect_profile_columns 는 건드리지 않는다.
--       일반 사용자의 UPDATE 경로에서 매번 발화하는 트리거 함수라
--       권한을 잘못 건드리면 영향 범위가 크고, 린터도 지적하지 않는다.
-- ============================================================================

-- 트리거 전용. 가입 처리 주체(supabase_auth_admin)만 남긴다.
revoke execute on function public.handle_new_user() from anon, authenticated;

-- RLS 정책 평가에 authenticated는 EXECUTE가 필요하지만 anon은 쓰는 정책이 없다.
revoke execute on function public.has_role(text) from anon;
revoke execute on function public.is_staff()     from anon;

-- Supabase "Enable automatic RLS" 이벤트 트리거 함수.
-- 이벤트 트리거는 EXECUTE 권한 없이도 DDL 시점에 발화하므로 회수해도 안전하다.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
