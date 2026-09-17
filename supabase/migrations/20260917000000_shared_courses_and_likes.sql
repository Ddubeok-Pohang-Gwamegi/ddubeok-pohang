-- Shared courses use the existing courses table. Snapshot preserves external text
-- spot IDs (locgo-/kakao-) until the normalized spots catalog is imported.
alter table public.courses alter column creator_id drop not null;
alter table public.courses
  add column payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(payload) = 'object' and pg_column_size(payload) <= 262144),
  add column source_key text check (char_length(source_key) between 1 and 100),
  add constraint courses_creator_source_key unique (creator_id, source_key),
  add constraint courses_editorial_source check (creator_id is not null or source_key like 'editorial-%');

create table public.course_likes (
  course_id uuid not null references public.courses(id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (course_id, user_id)
);
create index course_likes_user_idx on public.course_likes(user_id);
alter table public.course_likes enable row level security;
create policy course_likes_select_own on public.course_likes for select to authenticated
  using (user_id = (select auth.uid()));
create policy course_likes_insert_own on public.course_likes for insert to authenticated
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.courses c where c.id = course_id
      and c.status = 'published' and c.visibility = 'public'
  ));
create policy course_likes_delete_own on public.course_likes for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.course_likes from anon, authenticated;
grant select, insert, delete on public.course_likes to authenticated;

-- Only aggregate counts for publicly visible courses; never expose liker identities.
create function public.course_like_counts(course_ids uuid[])
returns table(course_id uuid, like_count bigint)
language sql stable security definer set search_path = ''
as $$
  select c.id, count(l.user_id)
  from public.courses c left join public.course_likes l on l.course_id = c.id
  where c.id = any(course_ids) and c.status = 'published' and c.visibility = 'public'
  group by c.id;
$$;
revoke all on function public.course_like_counts(uuid[]) from public;
grant execute on function public.course_like_counts(uuid[]) to anon, authenticated;

-- Initial editorial content, not fabricated user posts or social engagement.
insert into public.courses(id, creator_id, source_key, name, description, status, visibility, published_at, spot_count, payload)
values ('00000000-0000-4000-8000-000000000001', null, 'editorial-1', '포항역 출발 바다 감성 코스', '기차로 도착해 영일대 바다와 스페이스워크 야경을 즐기는 정석 코스 · 뚜벅포항 편집팀 제공. 소요 시간은 예상이며 실제 이동 경로는 지도에서 확인하세요.', 'published', 'public', now(), 4, '{"title":"포항역 출발 바다 감성 코스","subtitle":"기차로 도착해 영일대 바다와 스페이스워크 야경을 즐기는 정석 코스","duration":"6시간","cost":"교통비·입장료 별도","walking":"적당히 걷기","difficulty":"보통","tags":["바다","야경","사진","시장"],"coverImage":"https://tong.visitkorea.or.kr/cms/resource/11/3042811_image2_1.jpg","mapCenter":[36.06,129.383],"mapZoom":13,"steps":[{"spotId":"locgo-6bd415409d1696195db4ce8142dc3583","order":1,"duration":"출발 (포항역)","transit":null},{"spotId":"locgo-1691e13851510afa1a9a46b731603c78","order":2,"duration":"1시간 30분 (먹거리 구경)","transit":null},{"spotId":"locgo-5e600bdb00a78e59c75e74d05dd3caa0","order":3,"duration":"1시간 (해변 산책)","transit":null},{"spotId":"locgo-8275ad915017fb81e3e9e988963b2618","order":4,"duration":"1시간 30분 (스페이스워크 & 야경)","transit":null}]}'::jsonb);
insert into public.courses(id, creator_id, source_key, name, description, status, visibility, published_at, spot_count, payload)
values ('00000000-0000-4000-8000-000000000002', null, 'editorial-2', '터미널 출발 운하·크루즈 코스', '버스터미널에서 포항 운하와 크루즈를 즐기고 송도 솔밭까지 걷는 코스 · 뚜벅포항 편집팀 제공. 소요 시간은 예상이며 실제 이동 경로는 지도에서 확인하세요.', 'published', 'public', now(), 4, '{"title":"터미널 출발 운하·크루즈 코스","subtitle":"버스터미널에서 포항 운하와 크루즈를 즐기고 송도 솔밭까지 걷는 코스","duration":"4시간 30분","cost":"교통비·입장료 별도","walking":"많이 걷기","difficulty":"쉬움","tags":["운하","크루즈","솔밭","바다"],"coverImage":"https://tong.visitkorea.or.kr/cms/resource/35/3411035_image2_1.jpg","mapCenter":[36.03,129.378],"mapZoom":14,"steps":[{"spotId":"locgo-be674b29b4c66ddd3c760dddae917f78","order":1,"duration":"출발 (시외버스터미널)","transit":null},{"spotId":"locgo-4cade269d5e1c2b26ff4b7f858038073","order":2,"duration":"1시간 (운하 크루즈 탑승)","transit":null},{"spotId":"locgo-44aa31b09e6f3684d130297e0fe96eca","order":3,"duration":"40분 (솔밭 산책)","transit":null},{"spotId":"locgo-d6c73d01925dcc512f0d22b22bf39825","order":4,"duration":"1시간 (해수욕·휴식)","transit":null}]}'::jsonb);
