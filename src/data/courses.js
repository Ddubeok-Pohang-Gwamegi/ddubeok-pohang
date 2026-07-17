/**
 * 포항 뚜벅이 추천 코스 데이터
 * - steps[]: 순서대로 스팟 ID + 이동 수단 정의
 * - spots.js의 ALL_SPOTS와 spotId로 조인하여 사용
 */

export const ALL_COURSES = [
  {
    id: 1,
    title: '포항 바다 감성 뚜벅이 코스',
    subtitle: '기차로 도착해 바다와 야경을 즐기는 정석 코스',
    duration: '5시간',
    cost: '약 3,000원',
    savedCost: '택시 대비 약 12,000원 절약',
    walking: '적당히 걷기',
    difficulty: '보통',
    tags: ['바다', '시장', '야경', '사진'],
    coverImage:
      'https://images.unsplash.com/photo-1542317148-8b4bdccb33ea?auto=format&fit=crop&q=80',
    mapCenter: [36.0426, 129.3648],
    mapZoom: 13,
    steps: [
      {
        spotId: 1,
        order: 1,
        duration: '출발',
        transit: {
          type: 'bus',
          line: '9000번 버스',
          duration: '약 30분',
          cost: '1,500원',
          stopName: '죽도시장 정류장 하차',
        },
      },
      {
        spotId: 2,
        order: 2,
        duration: '1시간 30분 (식사 및 구경)',
        transit: {
          type: 'bus',
          line: '207번 버스',
          duration: '약 20분',
          cost: '1,500원',
          stopName: '영일대해수욕장 정류장 하차',
        },
      },
      {
        spotId: 3,
        order: 3,
        duration: '1시간 (바다 산책)',
        transit: {
          type: 'walk',
          line: '해안길 도보 이동',
          duration: '약 25분',
          cost: '무료',
          stopName: '환호공원 방향 해안로',
        },
      },
      {
        spotId: 4,
        order: 4,
        duration: '1시간 (야경 감상)',
        transit: null,
      },
    ],
  },
  {
    id: 2,
    title: '시장 먹거리와 도심 야경 코스',
    subtitle: '터미널 도착 후 도심 골목과 운하를 걷는 뚜벅이 코스',
    duration: '4시간',
    cost: '약 1,500원',
    savedCost: '택시 대비 약 18,000원 절약',
    walking: '많이 걷기',
    difficulty: '쉬움',
    tags: ['시장', '야경', '골목', '운하'],
    coverImage:
      'https://images.unsplash.com/photo-1517400508447-f8dd518b86db?auto=format&fit=crop&q=80',
    mapCenter: [36.0195, 129.3537],
    mapZoom: 14,
    steps: [
      {
        spotId: 5,
        order: 1,
        duration: '출발',
        transit: {
          type: 'walk',
          line: '도보 이동',
          duration: '약 10분',
          cost: '무료',
          stopName: '중앙상가 방향',
        },
      },
      {
        spotId: 6,
        order: 2,
        duration: '1시간 (골목 구경 및 쇼핑)',
        transit: {
          type: 'walk',
          line: '도보 이동',
          duration: '약 15분',
          cost: '무료',
          stopName: '포항운하 방향',
        },
      },
      {
        spotId: 7,
        order: 3,
        duration: '1시간 (운하 산책 및 크루즈)',
        transit: {
          type: 'bus',
          line: '105번 버스',
          duration: '약 15분',
          cost: '1,500원',
          stopName: '죽도시장 정류장 하차',
        },
      },
      {
        spotId: 2,
        order: 4,
        duration: '1시간 (저녁 식사)',
        transit: null,
      },
    ],
  },
];

/** id로 코스 단건 조회 */
export function getCourseById(id) {
  return ALL_COURSES.find((c) => String(c.id) === String(id));
}
