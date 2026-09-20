-- Data only: existing editorial courses 3-6. No schema or policy changes.
-- Review the itineraries and run once in the shared project's SQL Editor.
-- Existing rows with these source keys but different IDs are rejected rather than duplicated.
begin;

do $$
begin
  if exists (
    select 1 from public.courses
    where (source_key = 'editorial-3' and (creator_id is not null or id <> '00000000-0000-4000-8000-000000000003'))
       or (source_key = 'editorial-4' and (creator_id is not null or id <> '00000000-0000-4000-8000-000000000004'))
       or (source_key = 'editorial-5' and (creator_id is not null or id <> '00000000-0000-4000-8000-000000000005'))
       or (source_key = 'editorial-6' and (creator_id is not null or id <> '00000000-0000-4000-8000-000000000006'))
       or (id = '00000000-0000-4000-8000-000000000003' and (creator_id is not null or source_key is distinct from 'editorial-3'))
       or (id = '00000000-0000-4000-8000-000000000004' and (creator_id is not null or source_key is distinct from 'editorial-4'))
       or (id = '00000000-0000-4000-8000-000000000005' and (creator_id is not null or source_key is distinct from 'editorial-5'))
       or (id = '00000000-0000-4000-8000-000000000006' and (creator_id is not null or source_key is distinct from 'editorial-6'))
  ) then
    raise exception 'Editorial source key or fixed ID already belongs to another course';
  end if;
end $$;

insert into public.courses
  (id, creator_id, source_key, name, description, status, visibility, published_at, spot_count, payload)
values
  (
    '00000000-0000-4000-8000-000000000003', null, 'editorial-3',
    '구룡포 근대역사 & 바다 코스',
    '구룡포 시장과 일본인 가옥거리, 항구와 해변을 잇는 편집팀 코스. 소요 시간은 예상이며 구간별 실제 이동은 길찾기에서 확인하세요.',
    'published', 'public', now(), 5,
    '{"title":"구룡포 근대역사 & 바다 코스","subtitle":"구룡포 시장과 역사 골목, 항구와 바다를 둘러보는 코스","duration":"5시간","cost":"교통비·입장료 별도","walking":"적당히 걷기","difficulty":"보통","tags":["레트로","역사","드라마","바다","시장","골목"],"coverImage":"https://tong.visitkorea.or.kr/cms/resource/42/3528342_image2_1.jpg","mapCenter":[35.992,129.558],"mapZoom":14,"steps":[{"spotId":"locgo-be674b29b4c66ddd3c760dddae917f78","order":1,"duration":"출발 (시외버스터미널)","transit":null},{"spotId":"locgo-c01a5d2b88c8c2aba288d90de5fc02bc","order":2,"duration":"30분 (시장 구경)","transit":null},{"spotId":"locgo-243d1645542ae28291fb788610e8ce03","order":3,"duration":"1시간 (골목 구경)","transit":null},{"spotId":"locgo-f083d9e47c511550f1cc584f0dfa8493","order":4,"duration":"45분 (항구 구경)","transit":null},{"spotId":"locgo-648e0d4204d35a435f6619c3e93483e9","order":5,"duration":"1시간 (해변 휴식)","transit":null}]}'::jsonb
  ),
  (
    '00000000-0000-4000-8000-000000000004', null, 'editorial-4',
    '호미곶 등대박물관 코스',
    '호미곶 등대박물관과 구룡포 역사거리를 잇는 편집팀 코스. 두 장소 사이는 도보가 아닌 별도 대중교통 이동이 필요합니다.',
    'published', 'public', now(), 3,
    '{"title":"호미곶 등대박물관 코스","subtitle":"호미곶 등대박물관과 구룡포 역사거리를 둘러보는 코스","duration":"5시간","cost":"교통비·입장료 별도","walking":"조금 걷기","difficulty":"보통","tags":["일출","등대","바다","역사"],"coverImage":"","mapCenter":[36.08,129.568],"mapZoom":13,"steps":[{"spotId":"locgo-be674b29b4c66ddd3c760dddae917f78","order":1,"duration":"출발 (시외버스터미널)","transit":null},{"spotId":"locgo-e9bb02e818b0ed8c110eef84616144a5","order":2,"duration":"1시간 30분 (박물관 관람)","transit":null},{"spotId":"locgo-243d1645542ae28291fb788610e8ce03","order":3,"duration":"1시간 (골목 구경)","transit":null}]}'::jsonb
  ),
  (
    '00000000-0000-4000-8000-000000000005', null, 'editorial-5',
    '이가리 닻 전망대 & 해안 코스',
    '이가리 닻 전망대와 인근 해변을 둘러보는 편집팀 코스. 출발지에서 전망대까지의 이동은 길찾기에서 확인하세요.',
    'published', 'public', now(), 3,
    '{"title":"이가리 닻 전망대 & 해안 코스","subtitle":"이가리 닻 전망대와 가까운 해변을 둘러보는 코스","duration":"5시간","cost":"교통비·입장료 별도","walking":"조금 걷기","difficulty":"보통","tags":["전망대","인생샷","자연","해변"],"coverImage":"","mapCenter":[36.187,129.38],"mapZoom":13,"steps":[{"spotId":"locgo-6bd415409d1696195db4ce8142dc3583","order":1,"duration":"출발 (포항역)","transit":null},{"spotId":"locgo-ec811da0b472be4b4c7fe57aeed64c8c","order":2,"duration":"1시간 30분 (전망대 관람)","transit":null},{"spotId":"locgo-64309f98e8fa4d97a1ea2aead41313d9","order":3,"duration":"1시간 (해변 휴식)","transit":null}]}'::jsonb
  ),
  (
    '00000000-0000-4000-8000-000000000006', null, 'editorial-6',
    '연오랑세오녀 공원 & 도구해변 코스',
    '연오랑세오녀 테마공원과 도구해변을 잇는 편집팀 코스. 구간별 실제 보행·대중교통 경로는 길찾기에서 확인하세요.',
    'published', 'public', now(), 3,
    '{"title":"연오랑세오녀 공원 & 도구해변 코스","subtitle":"설화가 깃든 공원과 도구해변에서 쉬어 가는 코스","duration":"4시간","cost":"교통비·입장료 별도","walking":"적당히 걷기","difficulty":"보통","tags":["공원","설화","해변","힐링"],"coverImage":"https://tong.visitkorea.or.kr/cms/resource/40/2638640_image2_1.jpg","mapCenter":[35.997,129.452],"mapZoom":13,"steps":[{"spotId":"locgo-be674b29b4c66ddd3c760dddae917f78","order":1,"duration":"출발 (시외버스터미널)","transit":null},{"spotId":"locgo-1b9ded0c972eedcabb22d168d0e3721d","order":2,"duration":"1시간 30분 (공원 관람)","transit":null},{"spotId":"locgo-58b6f5209aba2202cd72256dc7fdb2e9","order":3,"duration":"1시간 30분 (해변 휴식)","transit":null}]}'::jsonb
  )
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  status = excluded.status,
  visibility = excluded.visibility,
  published_at = coalesce(courses.published_at, excluded.published_at),
  spot_count = excluded.spot_count,
  payload = excluded.payload;

commit;
