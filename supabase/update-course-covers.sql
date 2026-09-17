begin;

update public.courses
set payload = jsonb_set(payload, '{coverImage}', '"https://tong.visitkorea.or.kr/cms/resource/38/3009838_image2_1.jpg"')
where source_key = 'editorial-1';

update public.courses
set payload = jsonb_set(payload, '{coverImage}', '"https://tong.visitkorea.or.kr/cms/resource/35/3411035_image2_1.jpg"')
where source_key = 'editorial-2';

update public.courses
set payload = jsonb_set(payload, '{coverImage}', '"https://tong.visitkorea.or.kr/cms/resource/94/3009794_image2_1.jpg"')
where source_key = 'editorial-3';

update public.courses
set payload = jsonb_set(payload, '{coverImage}', '"https://tong.visitkorea.or.kr/cms/resource/98/3410998_image2_1.jpg"')
where source_key = 'editorial-4';

update public.courses
set payload = jsonb_set(payload, '{coverImage}', '"https://tong.visitkorea.or.kr/cms/resource/78/3337478_image2_1.jpg"')
where source_key = 'editorial-5';

update public.courses
set payload = jsonb_set(payload, '{coverImage}', '"https://tong.visitkorea.or.kr/cms/resource/40/2638640_image2_1.jpg"')
where source_key = 'editorial-6';

commit;
