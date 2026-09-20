-- ============================================================================
-- 뚜벅포항 — 008. 내가 담은 코스 (saved_courses)
--
-- 추천 코스 북마크와 지도에서 만든 나만의 코스를 한 테이블에 저장한다.
-- 앱의 코스·스팟 id가 아직 정적 데이터(locgo-... 문자열)라 courses/spots
-- 테이블을 참조할 수 없으므로, 화면 표시에 필요한 스냅샷을 payload(jsonb)에 담는다.
-- ============================================================================

create table public.saved_courses (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null default auth.uid()
                         references public.profiles(id) on delete cascade,
  course_key text        not null check (char_length(course_key) between 1 and 100),
  payload    jsonb       not null default '{}'::jsonb
                         check (pg_column_size(payload) <= 262144),
  created_at timestamptz not null default now(),

  constraint saved_courses_user_course_key unique (user_id, course_key)
);

comment on table public.saved_courses is
  '사용자가 담은 코스. course_key = "course-<추천코스 id>" 또는 "custom-<생성시각>".';
comment on column public.saved_courses.payload is
  '목록 화면에 필요한 코스 스냅샷(제목, 소요시간, 스팟 목록 등).';

create index saved_courses_user_created_idx
  on public.saved_courses (user_id, created_at desc);

alter table public.saved_courses enable row level security;

-- 본인 전용. 수정은 없다 — 다시 담으면 같은 key로 무시되고, 지우고 새로 담는다.
create policy saved_courses_select_own
  on public.saved_courses for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy saved_courses_insert_own
  on public.saved_courses for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy saved_courses_delete_own
  on public.saved_courses for delete
  to authenticated
  using (user_id = (select auth.uid()));

grant select, insert, delete on public.saved_courses to authenticated;
