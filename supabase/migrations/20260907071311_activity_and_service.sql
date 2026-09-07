-- ============================================================================
-- 뚜벅포항 — 003. 활동 기록 / 경험치 / 운영
-- ============================================================================

-- ===========================================================================
-- 코스 완료 기록
-- ===========================================================================

create table public.user_course_completions (
  id                 uuid        primary key default gen_random_uuid(),
  user_id            uuid        not null references public.profiles(id) on delete cascade,
  course_id          uuid        references public.courses(id) on delete set null,
  course_version     integer,

  completed_at       timestamptz not null default now(),

  -- 완료 당시 스냅샷. 작성자가 이후 코스를 수정해도 과거 기록이 변하면 안 된다.
  spot_count         integer     not null default 0 check (spot_count         >= 0),
  total_distance_m   integer     not null default 0 check (total_distance_m   >= 0),
  walking_distance_m integer     not null default 0 check (walking_distance_m >= 0),
  bus_distance_m     integer     not null default 0 check (bus_distance_m     >= 0),
  taxi_distance_m    integer     not null default 0 check (taxi_distance_m    >= 0),
  duration_minutes   integer     not null default 0 check (duration_minutes   >= 0),
  earned_xp          integer     not null default 0 check (earned_xp          >= 0),

  snapshot           jsonb
);

comment on table public.user_course_completions is
  '코스 완료 기록. course_id는 코스 삭제 시 NULL이 되지만 스냅샷 값은 남아 과거 기록과 XP가 보존된다.';

create index user_course_completions_user_id_idx   on public.user_course_completions (user_id, completed_at desc);
create index user_course_completions_course_id_idx on public.user_course_completions (course_id);


-- ===========================================================================
-- 스팟 방문 기록
-- ===========================================================================

create table public.user_spot_visits (
  id               uuid        primary key default gen_random_uuid(),
  user_id          uuid        not null references public.profiles(id) on delete cascade,
  spot_id          uuid        not null references public.spots(id)    on delete cascade,

  visit_count      integer     not null default 1 check (visit_count >= 1),
  first_visited_at timestamptz not null default now(),
  last_visited_at  timestamptz not null default now(),

  constraint user_spot_visits_user_spot_key unique (user_id, spot_id)
);

comment on table public.user_spot_visits is
  '최초 방문 판별, 재방문 횟수, 권역별 탐험률 산출에 사용한다.';

create index user_spot_visits_user_id_idx on public.user_spot_visits (user_id);
create index user_spot_visits_spot_id_idx on public.user_spot_visits (spot_id);


-- ===========================================================================
-- 경험치 원장
-- ===========================================================================

create table public.user_xp_history (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references public.profiles(id) on delete cascade,

  amount     integer     not null,
  reason     text        not null,

  course_id  uuid        references public.courses(id) on delete set null,
  spot_id    uuid        references public.spots(id)   on delete set null,

  created_at timestamptz not null default now()
);

comment on table public.user_xp_history is
  'XP 증감 원장. profiles.experience_point는 누적값, 이 테이블은 발생 내역을 남긴다.';
comment on column public.user_xp_history.reason is
  '예) FIRST_SPOT_VISIT, COURSE_COMPLETION, FIRST_REGION_VISIT';

create index user_xp_history_user_id_idx on public.user_xp_history (user_id, created_at desc);


-- ===========================================================================
-- 운영: 권한
-- ===========================================================================

create table public.user_roles (
  user_id    uuid        not null references public.profiles(id) on delete cascade,
  role       text        not null check (role in ('user', 'moderator', 'admin')),
  created_at timestamptz not null default now(),

  primary key (user_id, role)
);

comment on table public.user_roles is
  '운영 권한. 일반 사용자는 수정할 수 없다. 부여와 회수는 service_role로만 한다.';


-- 권한 확인 헬퍼.
-- SECURITY DEFINER가 필요하다. 그렇지 않으면 user_roles의 RLS 정책이
-- 다시 user_roles를 조회하면서 무한 재귀에 빠진다.
create or replace function public.has_role(target_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
      and role = target_role
  );
$fn$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $fn$
  select exists (
    select 1 from public.user_roles
    where user_id = auth.uid()
      and role in ('moderator', 'admin')
  );
$fn$;


-- ===========================================================================
-- 운영: 공지 / 업데이트 노트
-- ===========================================================================

create table public.service_posts (
  id           uuid        primary key default gen_random_uuid(),

  type         text        not null check (type in ('notice', 'update', 'maintenance')),
  title        text        not null,
  content      text        not null,
  version      text,

  is_pinned    boolean     not null default false,
  status       text        not null default 'draft'
                 check (status in ('draft', 'published', 'hidden')),

  created_by   uuid        references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  published_at timestamptz
);

create index service_posts_published_idx on public.service_posts (is_pinned desc, published_at desc)
  where status = 'published';

create trigger service_posts_set_updated_at
  before update on public.service_posts
  for each row execute function public.set_updated_at();


-- ===========================================================================
-- 운영: 신고 / 문의 / 개선 요청
-- ===========================================================================

create table public.reports (
  id                   uuid        primary key default gen_random_uuid(),
  reporter_id          uuid        references public.profiles(id) on delete set null,

  category             text        not null
                         check (category in (
                           'service_feedback', 'feature_request', 'bug',
                           'inappropriate_course', 'user_report',
                           'spot_information', 'other'
                         )),

  title                text        not null,
  content              text        not null,

  target_course_id     uuid        references public.courses(id)  on delete set null,
  target_user_id       uuid        references public.profiles(id) on delete set null,
  target_spot_id       uuid        references public.spots(id)    on delete set null,
  target_name_snapshot text,

  status               text        not null default 'received'
                         check (status in ('received', 'in_progress', 'resolved', 'rejected')),

  admin_note           text,
  assigned_admin_id    uuid        references public.profiles(id) on delete set null,

  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  resolved_at          timestamptz
);

comment on column public.reports.target_name_snapshot is
  '신고 당시의 코스명이나 대상 이름. 이후 작성자가 이름을 바꿔도 운영자가 맥락을 확인할 수 있게 한다.';
comment on column public.reports.admin_note is
  '운영자 전용 메모. 신고자에게 노출되면 안 되므로 RLS에서 일반 사용자의 조회를 막는다.';

create index reports_status_idx      on public.reports (status, created_at desc);
create index reports_reporter_id_idx on public.reports (reporter_id);

create trigger reports_set_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();
