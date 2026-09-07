-- ============================================================================
-- 뚜벅포항 (Ddubeok Pohang) — 001. 코어 스키마
-- 기획안: "뚜벅포항 Supabase 데이터 스키마 기획안.md"
--
-- 설계 메모
--  - 상태값은 Postgres ENUM 대신 text + CHECK 제약을 사용한다.
--    ENUM은 값 추가/삭제 시 마이그레이션이 까다로워 초기 서비스에 불리하다.
--  - 모든 테이블은 002_rls.sql 에서 RLS를 켠다. 여기서는 구조만 정의한다.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 공통 트리거 함수: updated_at 자동 갱신
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ===========================================================================
-- 사용자
-- ===========================================================================

create table public.profiles (
  id                   uuid primary key references auth.users(id) on delete cascade,
  nickname             text        not null,
  experience_point     integer     not null default 0 check (experience_point >= 0),
  level                smallint    not null default 1 check (level between 1 and 8),
  onboarding_completed boolean     not null default false,
  status               text        not null default 'active'
                         check (status in ('active', 'suspended', 'withdrawn')),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  last_login_at        timestamptz
);

comment on table public.profiles is '뚜벅포항 사용자 기본정보. id는 auth.users.id와 동일한 UUID.';
comment on column public.profiles.experience_point is '누적 경험치. 클라이언트가 직접 수정할 수 없다(protect_profile_columns 트리거).';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();


-- 경험치/레벨/상태는 서버(service_role)만 변경할 수 있어야 한다.
-- RLS는 컬럼 단위 제한을 못 하므로 트리거로 보호한다.
-- SECURITY DEFINER를 쓰지 않는다: current_user가 PostgREST의 실제 역할을 가리켜야 하기 때문.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('service_role', 'postgres', 'supabase_admin') then
    return new;
  end if;

  new.id               := old.id;
  new.experience_point := old.experience_point;
  new.level            := old.level;
  new.status           := old.status;
  new.created_at       := old.created_at;
  return new;
end;
$$;

create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function public.protect_profile_columns();


-- 회원가입 시 profiles 행 자동 생성
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, nickname)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'nickname', ''),
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      '뚜벅이' || substr(replace(new.id::text, '-', ''), 1, 6)
    )
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


create table public.user_travel_preferences (
  user_id                uuid primary key references public.profiles(id) on delete cascade,
  walking_preference     text        check (walking_preference in ('high', 'medium', 'low')),
  taxi_preference        text        check (taxi_preference in ('avoid', 'allow', 'prefer')),
  budget_preference      integer     check (budget_preference >= 0),
  travel_time_preference integer     check (travel_time_preference >= 0),
  preferred_moods        text[]      not null default '{}',
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

comment on column public.user_travel_preferences.preferred_moods is
  'sea, market, night_view, alley, history, nature, photo, healing, solo 등. 소규모 다중선택이라 배열로 둔다.';

create trigger user_travel_preferences_set_updated_at
  before update on public.user_travel_preferences
  for each row execute function public.set_updated_at();


-- ===========================================================================
-- 스팟
-- ===========================================================================

create table public.spot_regions (
  id          uuid primary key default gen_random_uuid(),
  name        text    not null unique,
  description text,
  sort_order  integer not null default 0
);

comment on table public.spot_regions is '포항 관광 권역. 예) 시내·영일대권, 구룡포·호미곶권, 북부 자연권';


create table public.spots (
  id                    uuid primary key default gen_random_uuid(),

  -- 외부 API 식별
  provider              text        not null default 'visitkorea',
  external_id           text        not null,
  external_content_type text,
  source_api            text,

  -- API 제공 정보 캐시 (방식 A)
  name                  text        not null,
  address               text,
  district              text,
  latitude              double precision,
  longitude             double precision,
  image_url             text,
  thumbnail_url         text,
  description           text,
  category              text,
  subcategory           text,
  tags                  text[]      not null default '{}',

  -- 뚜벅포항 자체 데이터
  region_id             uuid        references public.spot_regions(id) on delete set null,
  accessibility_grade   text,
  ddubeok_score         numeric(5, 2),
  access_description    text,
  local_description     text,
  local_tip             text,
  spot_role             text        not null default 'primary'
                          check (spot_role in ('primary', 'support')),

  is_active             boolean     not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),

  constraint spots_provider_external_id_key unique (provider, external_id)
);

comment on table public.spots is
  '관광지. API 제공 필드를 캐시(방식 A)하고 뚜벅포항 자체 분석 데이터를 함께 보관한다.';
comment on column public.spots.spot_role is
  'primary=관광 목적지, support=터미널/정류장 등 이동 거점. 원본 데이터의 spotRole과 대응.';

create index spots_region_id_idx  on public.spots (region_id);
create index spots_is_active_idx  on public.spots (is_active) where is_active;
create index spots_category_idx   on public.spots (category);
create index spots_tags_idx       on public.spots using gin (tags);

create trigger spots_set_updated_at
  before update on public.spots
  for each row execute function public.set_updated_at();
