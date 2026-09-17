begin;

update public.courses
set description = '기차로 도착해 영일대 바다와 스페이스워크 야경을 즐기는 정석 코스 · 뚜벅포항 추천. 소요 시간은 예상이며 실제 이동 경로는 지도에서 확인하세요.'
where source_key = 'editorial-1';

update public.courses
set description = '버스터미널에서 포항 운하와 크루즈를 즐기고 송도 솔밭까지 걷는 코스 · 뚜벅포항 추천. 소요 시간은 예상이며 실제 이동 경로는 지도에서 확인하세요.'
where source_key = 'editorial-2';

update public.courses
set description = '구룡포 시장과 일본인 가옥거리, 항구와 해변을 잇는 추천 코스. 소요 시간은 예상이며 구간별 실제 이동은 길찾기에서 확인하세요.'
where source_key = 'editorial-3';

update public.courses
set description = '호미곶 등대박물관과 구룡포 역사거리를 잇는 추천 코스. 두 장소 사이는 도보가 아닌 별도 대중교통 이동이 필요합니다.'
where source_key = 'editorial-4';

update public.courses
set description = '이가리 닻 전망대와 인근 해변을 둘러보는 추천 코스. 출발지에서 전망대까지의 이동은 길찾기에서 확인하세요.'
where source_key = 'editorial-5';

update public.courses
set description = '연오랑세오녀 테마공원과 도구해변을 잇는 추천 코스. 구간별 실제 보행·대중교통 경로는 길찾기에서 확인하세요.'
where source_key = 'editorial-6';

commit;
