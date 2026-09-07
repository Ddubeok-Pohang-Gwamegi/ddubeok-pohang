-- ============================================================================
-- 뚜벅포항 — 002. 코스 / 로컬 코스(임시 코스)
-- ============================================================================

-- ===========================================================================
-- 공개 코스
-- ===========================================================================

create table public.courses (
  id                 uuid primary key default gen_random_uuid(),
  creator_id         uuid        not null references public.profiles(id) on delete cascade,

  name               text        not null,
  description        text,
  cover_spot_id      uuid        references public.spots(id) on delete set null,

  total_distance_m   integer     not null default 0 check (total_distance_m   >= 0),
  walking_distance_m integer     not null default 0 check (walking_distance_m >= 0),
  bus_distance_m     integer     not null default 0 check (bus_distance_m     >= 0),
  taxi_distance_m    integer     not null default 0 check (taxi_distance_m    >= 0),

  duration_minutes   integer     not null default 0 check (duration_minutes   >= 0),
  estimated_cost     integer     check (estimated_cost >= 0),
  spot_count         integer     not null default 0 check (spot_count >= 0),

  difficulty         text        check (difficulty    in ('easy', 'normal', 'hard')),
  walking_level      text        check (walking_level in ('low', 'medium', 'high')),

  status             text        not null default 'draft'
                       check (status in ('draft', 'pending', 'published', 'hidden', 'rejected', 'deleted')),
  visibility         text        not null default 'private'
                       check (visibility in ('public', 'private', 'unlisted')),

  version            integer     not null default 1 check (version >= 1),

  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  published_at       timestamptz
);

comment on table public.courses is '사용자가 제작해 게시한 정식 코스.';
comment on column public.courses.version is
  '코스 수정 시 증가. user_course_completions.course_version이 완료 당시 버전을 가리킨다.';

-- 공개 코스 목록 조회가 가장 잦은 쿼리이므로 부분 인덱스를 둔다.
create index courses_published_idx on public.courses (published_at desc)
  where status = 'published' and visibility = 'public';
create index courses_creator_id_idx on public.courses (creator_id);

create trigger courses_set_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();


create table public.course_spots (
  id           uuid     primary key default gen_random_uuid(),
  course_id    uuid     not null references public.courses(id) on delete cascade,
  spot_id      uuid     not null references public.spots(id)   on delete restrict,
  position     smallint not null check (position >= 1),
  stay_minutes integer  check (stay_minutes >= 0),
  memo         text,

  constraint course_spots_course_position_key unique (course_id, position)
    deferrable initially deferred
);

comment on constraint course_spots_course_position_key on public.course_spots is
  '순서 재배치 시 중간 상태에서 일시적 중복이 생기므로 DEFERRABLE로 둔다. 트랜잭션 커밋 시점에만 검사.';

create index course_spots_course_id_idx on public.course_spots (course_id);
create index course_spots_spot_id_idx   on public.course_spots (spot_id);


create table public.course_segments (
  id                  uuid     primary key default gen_random_uuid(),
  course_id           uuid     not null references public.courses(id)      on delete cascade,
  from_course_spot_id uuid     not null references public.course_spots(id) on delete cascade,
  to_course_spot_id   uuid     not null references public.course_spots(id) on delete cascade,

  position            smallint not null check (position >= 1),
  transport_type      text     not null check (transport_type in ('walk', 'bus', 'taxi')),

  distance_m          integer  not null default 0 check (distance_m       >= 0),
  duration_minutes    integer  not null default 0 check (duration_minutes >= 0),
  estimated_cost      integer  check (estimated_cost >= 0),
  route_data          jsonb,

  constraint course_segments_course_position_key unique (course_id, position)
    deferrable initially deferred,
  constraint course_segments_distinct_endpoints check (from_course_spot_id <> to_course_spot_id)
);

comment on table public.course_segments is
  '스팟 사이 이동구간. 뚜벅포항의 핵심은 "어떻게 이동하는가"이므로 별도 테이블로 관리한다.';
comment on column public.course_segments.route_data is
  '버스 번호, 환승 정보 등 구조가 변하기 쉬운 부가 데이터.';

create index course_segments_course_id_idx on public.course_segments (course_id);


-- ===========================================================================
-- 로컬 코스 (작성 중인 임시 코스)
-- ===========================================================================

create table public.course_drafts (
  id                 uuid        primary key default gen_random_uuid(),
  user_id            uuid        not null references public.profiles(id) on delete cascade,

  name               text,
  start_location     jsonb,

  walking_preference text        check (walking_preference in ('high', 'medium', 'low')),
  taxi_preference    text        check (taxi_preference    in ('avoid', 'allow', 'prefer')),
  budget             integer     check (budget >= 0),

  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

comment on table public.course_drafts is
  '서비스 내부 명칭은 "로컬 코스". 게시 전 장바구니처럼 스팟을 담아두는 단계.';

create index course_drafts_user_id_idx on public.course_drafts (user_id);

create trigger course_drafts_set_updated_at
  before update on public.course_drafts
  for each row execute function public.set_updated_at();


create table public.course_draft_spots (
  id         uuid        primary key default gen_random_uuid(),
  draft_id   uuid        not null references public.course_drafts(id) on delete cascade,
  spot_id    uuid        not null references public.spots(id)         on delete cascade,
  position   smallint    not null check (position >= 1),
  created_at timestamptz not null default now(),

  constraint course_draft_spots_draft_position_key unique (draft_id, position)
    deferrable initially deferred
);

create index course_draft_spots_draft_id_idx on public.course_draft_spots (draft_id);
