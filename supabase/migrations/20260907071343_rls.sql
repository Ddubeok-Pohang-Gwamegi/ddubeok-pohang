-- ============================================================================
-- 뚜벅포항 — 004. Row Level Security
--
-- 기본 원칙 (기획안 25장)
--   1. 공개 데이터        : 누구나 조회 (spots, 공개 코스, 게시된 공지)
--   2. 본인 전용 데이터    : 본인만 조회·수정 (성향, 로컬 코스, 신고)
--   3. 시스템 관리 데이터  : 클라이언트 수정 불가 (XP, 레벨, 권한, 방문/완료 기록)
--
-- 중요: 정책이 하나도 없는 테이블은 RLS가 켜진 순간 "전부 차단"이 된다.
--       아래에서 정책을 주지 않은 테이블은 service_role(서버)로만 쓸 수 있다.
--       service_role은 RLS를 우회하므로 별도 정책이 필요 없다.
-- ============================================================================

alter table public.profiles                enable row level security;
alter table public.user_travel_preferences enable row level security;
alter table public.spot_regions            enable row level security;
alter table public.spots                   enable row level security;
alter table public.courses                 enable row level security;
alter table public.course_spots            enable row level security;
alter table public.course_segments         enable row level security;
alter table public.course_drafts           enable row level security;
alter table public.course_draft_spots      enable row level security;
alter table public.user_course_completions enable row level security;
alter table public.user_spot_visits        enable row level security;
alter table public.user_xp_history         enable row level security;
alter table public.user_roles              enable row level security;
alter table public.service_posts           enable row level security;
alter table public.reports                 enable row level security;


-- ===========================================================================
-- profiles
--   공개 코스에 작성자 닉네임·레벨이 노출되므로 조회는 공개로 둔다.
--   민감 컬럼(experience_point, level, status)은 protect_profile_columns
--   트리거가 지키므로 UPDATE 정책은 본인 행 여부만 본다.
-- ===========================================================================

create policy profiles_select_all
  on public.profiles for select
  to anon, authenticated
  using (true);

create policy profiles_update_own
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));


-- ===========================================================================
-- user_travel_preferences — 본인 전용
-- ===========================================================================

create policy user_travel_preferences_all_own
  on public.user_travel_preferences for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));


-- ===========================================================================
-- spot_regions / spots — 조회는 공개, 쓰기는 서버 전용
-- ===========================================================================

create policy spot_regions_select_all
  on public.spot_regions for select
  to anon, authenticated
  using (true);

create policy spots_select_active
  on public.spots for select
  to anon, authenticated
  using (is_active);

-- 운영자는 비활성 스팟도 볼 수 있어야 한다.
create policy spots_select_staff
  on public.spots for select
  to authenticated
  using (public.is_staff());


-- ===========================================================================
-- courses
-- ===========================================================================

create policy courses_select_published
  on public.courses for select
  to anon, authenticated
  using (status = 'published' and visibility in ('public', 'unlisted'));

create policy courses_select_own
  on public.courses for select
  to authenticated
  using (creator_id = (select auth.uid()));

create policy courses_select_staff
  on public.courses for select
  to authenticated
  using (public.is_staff());

create policy courses_insert_own
  on public.courses for insert
  to authenticated
  with check (creator_id = (select auth.uid()));

create policy courses_update_own
  on public.courses for update
  to authenticated
  using (creator_id = (select auth.uid()))
  with check (creator_id = (select auth.uid()));

create policy courses_delete_own
  on public.courses for delete
  to authenticated
  using (creator_id = (select auth.uid()));


-- ---------------------------------------------------------------------------
-- course_spots / course_segments — 부모 코스의 접근 권한을 그대로 따른다.
-- ---------------------------------------------------------------------------

create policy course_spots_select_visible
  on public.course_spots for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_spots.course_id
        and (
          (c.status = 'published' and c.visibility in ('public', 'unlisted'))
          or c.creator_id = (select auth.uid())
        )
    )
  );

create policy course_spots_write_own
  on public.course_spots for all
  to authenticated
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_spots.course_id
        and c.creator_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.courses c
      where c.id = course_spots.course_id
        and c.creator_id = (select auth.uid())
    )
  );

create policy course_segments_select_visible
  on public.course_segments for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_segments.course_id
        and (
          (c.status = 'published' and c.visibility in ('public', 'unlisted'))
          or c.creator_id = (select auth.uid())
        )
    )
  );

create policy course_segments_write_own
  on public.course_segments for all
  to authenticated
  using (
    exists (
      select 1 from public.courses c
      where c.id = course_segments.course_id
        and c.creator_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.courses c
      where c.id = course_segments.course_id
        and c.creator_id = (select auth.uid())
    )
  );


-- ===========================================================================
-- 로컬 코스 — 본인 전용
-- ===========================================================================

create policy course_drafts_all_own
  on public.course_drafts for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy course_draft_spots_all_own
  on public.course_draft_spots for all
  to authenticated
  using (
    exists (
      select 1 from public.course_drafts d
      where d.id = course_draft_spots.draft_id
        and d.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.course_drafts d
      where d.id = course_draft_spots.draft_id
        and d.user_id = (select auth.uid())
    )
  );


-- ===========================================================================
-- 활동 기록 / 경험치 — 조회만 본인, 쓰기는 서버 전용
--
-- INSERT/UPDATE 정책을 일부러 만들지 않는다. 클라이언트가 방문 기록이나
-- 완료 기록을 직접 넣을 수 있으면 경험치를 얼마든지 조작할 수 있기 때문이다.
-- 기획안 25장의 "서버측 완료 검증 → XP 계산 → 기록" 흐름을 강제한다.
-- ===========================================================================

create policy user_course_completions_select_own
  on public.user_course_completions for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());

create policy user_spot_visits_select_own
  on public.user_spot_visits for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());

create policy user_xp_history_select_own
  on public.user_xp_history for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());


-- ===========================================================================
-- user_roles — 조회는 본인/운영자, 부여·회수는 서버 전용
-- ===========================================================================

create policy user_roles_select_own
  on public.user_roles for select
  to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());


-- ===========================================================================
-- service_posts — 게시된 글만 공개, 작성은 운영자
-- ===========================================================================

create policy service_posts_select_published
  on public.service_posts for select
  to anon, authenticated
  using (status = 'published');

create policy service_posts_all_staff
  on public.service_posts for all
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());


-- ===========================================================================
-- reports
--   신고자는 본인 신고를 조회·작성할 수 있고, 처리 상태 변경은 운영자만 한다.
--   admin_note / assigned_admin_id 는 RLS로 숨길 수 없으므로(RLS는 행 단위)
--   컬럼 권한 자체를 회수한다.
-- ===========================================================================

create policy reports_insert_own
  on public.reports for insert
  to authenticated
  with check (reporter_id = (select auth.uid()));

create policy reports_select_own
  on public.reports for select
  to authenticated
  using (reporter_id = (select auth.uid()) or public.is_staff());

create policy reports_update_staff
  on public.reports for update
  to authenticated
  using (public.is_staff())
  with check (public.is_staff());

revoke select (admin_note, assigned_admin_id) on public.reports from anon, authenticated;
revoke insert (status, admin_note, assigned_admin_id, resolved_at) on public.reports from anon, authenticated;


-- ===========================================================================
-- 헬퍼 함수 실행 권한
-- ===========================================================================

grant execute on function public.has_role(text) to authenticated;
grant execute on function public.is_staff()     to authenticated;
