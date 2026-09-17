-- 신규 추천 코스 5건 등록 (editorial-7 ~ editorial-11)
-- 1) 구룡포 레트로 골목 & 시장 산책 (반나절 / 적당히 걷기)
-- 2) 영일대 해변 쉼표 반나절 산책 (반나절 / 최소 걷기)
-- 3) 포항 도심 바다 & 호미곶 1박 2일 (1박 2일 / 적당히 걷기)
-- 4) 호미반도 해안둘레길 & 구룡포 종주 1박 2일 (1박 2일 / 많이 걷기)
-- 5) 호미반도 해안둘레길 1코스 바다 트레킹 (반나절 / 많이 걷기)

insert into public.courses
  (id, creator_id, source_key, name, description, status, visibility, published_at, spot_count, payload)
values
-- 7번: 구룡포 레트로 골목 & 시장 산책
(
  '00000000-0000-4000-8000-000000000007',
  null,
  'editorial-7',
  '구룡포 레트로 골목 & 시장 산책',
  '100년 근대가옥거리와 골목 정취, 시장 먹거리를 함께 즐기는 반나절 코스. 구간별 실제 이동은 길찾기에서 확인하세요.',
  'published',
  'public',
  now(),
  3,
  '{
    "id": 7,
    "title": "구룡포 레트로 골목 & 시장 산책",
    "subtitle": "100년 근대가옥거리와 골목 정취, 시장 먹거리를 함께 즐기는 반나절 코스",
    "duration": "3시간",
    "dayCount": 1,
    "walking": "적당히 걷기",
    "difficulty": "쉬움",
    "tags": ["골목", "시장", "사진", "힐링"],
    "coverImage": "https://tong.visitkorea.or.kr/cms/resource/94/3009794_image2_1.jpg",
    "mapCenter": [35.9905, 129.5600],
    "mapZoom": 15,
    "steps": [
      {
        "spotId": "locgo-c01a5d2b88c8c2aba288d90de5fc02bc",
        "order": 1,
        "duration": "1시간 (장터 먹거리 & 구경)",
        "transit": null
      },
      {
        "spotId": "locgo-243d1645542ae28291fb788610e8ce03",
        "order": 2,
        "duration": "1시간 (레트로 골목 & 계단 포토존)",
        "transit": null
      },
      {
        "spotId": "2603493",
        "order": 3,
        "duration": "1시간 (근대역사 가옥 관람)",
        "transit": null
      }
    ]
  }'::jsonb
),
-- 8번: 영일대 해변 쉼표 반나절 산책
(
  '00000000-0000-4000-8000-000000000008',
  null,
  'editorial-8',
  '영일대 해변 쉼표 반나절 산책',
  '탁 트인 영일만 바다와 해상 누각, 장미원을 평지 데크길로 편안하게 즐기는 힐링 코스. 구간별 실제 이동은 길찾기에서 확인하세요.',
  'published',
  'public',
  now(),
  3,
  '{
    "id": 8,
    "title": "영일대 해변 쉼표 반나절 산책",
    "subtitle": "탁 트인 영일만 바다와 해상 누각, 장미원을 평지 데크길로 편안하게 즐기는 힐링 코스",
    "duration": "2시간 30분",
    "dayCount": 1,
    "walking": "최소 걷기",
    "difficulty": "매우 쉬움",
    "tags": ["바다", "힐링", "사진"],
    "coverImage": "https://tong.visitkorea.or.kr/cms/resource/97/3033097_image2_1.jpg",
    "mapCenter": [36.0590, 129.3800],
    "mapZoom": 15,
    "steps": [
      {
        "spotId": "locgo-5e600bdb00a78e59c75e74d05dd3caa0",
        "order": 1,
        "duration": "1시간 (해변 산책 & 오션뷰 휴식)",
        "transit": null
      },
      {
        "spotId": "locgo-346a46ce16a02760961884276419cfa9",
        "order": 2,
        "duration": "50분 (영일교 건너 바다 위 누각 관람)",
        "transit": null
      },
      {
        "spotId": "locgo-5daf8db902e12a056a6f050aaa478da7",
        "order": 3,
        "duration": "40분 (바닷가 장미원 산책 & 포토존)",
        "transit": null
      }
    ]
  }'::jsonb
),
-- 9번: 포항 도심 바다 & 호미곶 1박 2일
(
  '00000000-0000-4000-8000-000000000009',
  null,
  'editorial-9',
  '포항 도심 바다 & 호미곶 1박 2일',
  '1일차 죽도시장 먹거리와 스페이스워크, 2일차 구룡포 골목과 호미곶 해맞이 명소. 일자별 이동은 길찾기에서 확인하세요.',
  'published',
  'public',
  now(),
  6,
  '{
    "id": 9,
    "title": "포항 도심 바다 & 호미곶 1박 2일",
    "subtitle": "1일차 죽도시장 먹거리와 스페이스워크, 2일차 구룡포 골목과 호미곶 해맞이 명소",
    "duration": "1박 2일",
    "dayCount": 2,
    "walking": "적당히 걷기",
    "difficulty": "보통",
    "tags": ["바다", "시장", "사진", "야경", "골목"],
    "coverImage": "https://tong.visitkorea.or.kr/cms/resource/38/3009838_image2_1.jpg",
    "mapCenter": [36.0300, 129.4700],
    "mapZoom": 12,
    "steps": [
      {
        "spotId": "locgo-1691e13851510afa1a9a46b731603c78",
        "order": 1,
        "duration": "1일차 1시간 30분 (장터 맛집 투어)",
        "transit": null
      },
      {
        "spotId": "locgo-5e600bdb00a78e59c75e74d05dd3caa0",
        "order": 2,
        "duration": "1일차 1시간 30분 (해변 산책)",
        "transit": null
      },
      {
        "spotId": "locgo-8275ad915017fb81e3e9e988963b2618",
        "order": 3,
        "duration": "1일차 1시간 30분 (일몰 & 영일만 야경)",
        "transit": null
      },
      {
        "spotId": "locgo-243d1645542ae28291fb788610e8ce03",
        "order": 4,
        "duration": "2일차 1시간 30분 (가옥거리 골목 투어)",
        "transit": null
      },
      {
        "spotId": "locgo-c01a5d2b88c8c2aba288d90de5fc02bc",
        "order": 5,
        "duration": "2일차 1시간 (구룡포 명물 먹거리)",
        "transit": null
      },
      {
        "spotId": "locgo-e9bb02e818b0ed8c110eef84616144a5",
        "order": 6,
        "duration": "2일차 1시간 30분 (호미곶 등대 & 광장)",
        "transit": null
      }
    ]
  }'::jsonb
),
-- 10번: 호미반도 해안둘레길 & 구룡포 종주 1박 2일
(
  '00000000-0000-4000-8000-000000000010',
  null,
  'editorial-10',
  '호미반도 해안둘레길 & 구룡포 종주 1박 2일',
  '연오랑세오녀에서 둘레길 2코스로 이어지는 바다 트레킹과 구룡포 골목, 호미곶을 잇는 종주 코스. 구간별 실제 이동은 길찾기에서 확인하세요.',
  'published',
  'public',
  now(),
  5,
  '{
    "id": 10,
    "title": "호미반도 해안둘레길 & 구룡포 종주 1박 2일",
    "subtitle": "연오랑세오녀에서 둘레길 2코스로 이어지는 바다 트레킹과 구룡포 골목, 호미곶을 잇는 종주 코스",
    "duration": "1박 2일",
    "dayCount": 2,
    "walking": "많이 걷기",
    "difficulty": "다소 힘듦",
    "tags": ["바다", "힐링", "골목", "사진"],
    "coverImage": "https://tong.visitkorea.or.kr/cms/resource/40/2638640_image2_1.jpg",
    "mapCenter": [36.0000, 129.5000],
    "mapZoom": 12,
    "steps": [
      {
        "spotId": "locgo-1b9ded0c972eedcabb22d168d0e3721d",
        "order": 1,
        "duration": "1일차 1시간 30분 (테마공원 관람 & 쉼터)",
        "transit": null
      },
      {
        "spotId": "locgo-1b7ca3741acffdec83e192f0a89c85bc",
        "order": 2,
        "duration": "1일차 2시간 (선바우길 바다 위 데크 트레킹)",
        "transit": null
      },
      {
        "spotId": "locgo-243d1645542ae28291fb788610e8ce03",
        "order": 3,
        "duration": "2일차 1시간 30분 (근대 역사 골목 탐방)",
        "transit": null
      },
      {
        "spotId": "locgo-f083d9e47c511550f1cc584f0dfa8493",
        "order": 4,
        "duration": "2일차 1시간 (활기찬 포구 & 어촌 풍경)",
        "transit": null
      },
      {
        "spotId": "locgo-e9bb02e818b0ed8c110eef84616144a5",
        "order": 5,
        "duration": "2일차 1시간 30분 (국립등대박물관 & 호미곶)",
        "transit": null
      }
    ]
  }'::jsonb
),
-- 11번: 호미반도 해안둘레길 1코스 바다 트레킹
(
  '00000000-0000-4000-8000-000000000011',
  null,
  'editorial-11',
  '호미반도 해안둘레길 1코스 바다 트레킹',
  '도구해수욕장에서 연오랑세오녀 테마공원까지 동해 파도를 따라 걷는 해안 데크 트레킹. 구간별 실제 이동은 길찾기에서 확인하세요.',
  'published',
  'public',
  now(),
  2,
  '{
    "id": 11,
    "title": "호미반도 해안둘레길 1코스 바다 트레킹",
    "subtitle": "도구해수욕장에서 연오랑세오녀 테마공원까지 동해 파도를 따라 걷는 해안 데크 트레킹",
    "duration": "3시간 30분",
    "dayCount": 1,
    "walking": "많이 걷기",
    "difficulty": "보통",
    "tags": ["바다", "힐링", "사진"],
    "coverImage": "https://tong.visitkorea.or.kr/cms/resource/40/2638640_image2_1.jpg",
    "mapCenter": [35.9980, 129.4480],
    "mapZoom": 13,
    "steps": [
      {
        "spotId": "locgo-58b6f5209aba2202cd72256dc7fdb2e9",
        "order": 1,
        "duration": "40분 (해변 출발 & 준비)",
        "transit": null
      },
      {
        "spotId": "locgo-1b9ded0c972eedcabb22d168d0e3721d",
        "order": 2,
        "duration": "1시간 20분 (설화공원 관람 & 영일만 바다 조망)",
        "transit": null
      }
    ]
  }'::jsonb
)
on conflict (id) do update set
  name = excluded.name,
  description = excluded.description,
  spot_count = excluded.spot_count,
  payload = excluded.payload,
  updated_at = now();
