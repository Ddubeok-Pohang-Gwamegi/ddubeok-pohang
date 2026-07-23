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
  {
    id: 3,
    title: '호미곶 해돋이 감동 코스',
    subtitle: '일출의 명소 호미곶에서 시작하는 힐링 하루',
    duration: '6시간',
    cost: '약 5,000원',
    savedCost: '택시 대비 약 30,000원 절약',
    walking: '조금 걷기',
    difficulty: '보통',
    tags: ['일출', '바다', '사진'],
    coverImage: 'https://images.unsplash.com/photo-1596489379659-3351d3b0cddf?auto=format&fit=crop&q=80',
    mapCenter: [36.0825, 129.5677],
    mapZoom: 13,
    steps: [
      {
        spotId: 8, order: 1, duration: '2시간',
        transit: { type: 'bus', line: '9000번 버스', duration: '50분', cost: '1,500원', stopName: '구룡포' }
      }
    ],
  },
  {
    id: 4,
    title: '구룡포 근대역사 나들이',
    subtitle: '드라마 촬영지에서 느끼는 레트로 감성',
    duration: '4시간',
    cost: '약 4,000원',
    savedCost: '택시 대비 약 20,000원 절약',
    walking: '적당히 걷기',
    difficulty: '쉬움',
    tags: ['레트로', '역사', '드라마'],
    coverImage: 'https://images.unsplash.com/photo-1549495393-27c54178a946?auto=format&fit=crop&q=80',
    mapCenter: [35.9893, 129.5614],
    mapZoom: 14,
    steps: [
      { spotId: 9, order: 1, duration: '3시간', transit: null }
    ],
  },
  {
    id: 5,
    title: '이가리 닻 전망대 해안 코스',
    subtitle: '솔밭과 바다 위를 걷는 인생샷 코스',
    duration: '5시간',
    cost: '약 3,500원',
    savedCost: '택시 대비 약 25,000원 절약',
    walking: '많이 걷기',
    difficulty: '어려움',
    tags: ['전망대', '인생샷', '자연'],
    coverImage: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80',
    mapCenter: [36.1925, 129.3877],
    mapZoom: 13,
    steps: [
      { spotId: 10, order: 1, duration: '2시간', transit: null }
    ],
  },
  {
    id: 6,
    title: '연오랑세오녀 테마공원 소풍',
    subtitle: '설화가 깃든 공원에서의 여유로운 피크닉',
    duration: '3시간',
    cost: '약 2,000원',
    savedCost: '택시 대비 약 10,000원 절약',
    walking: '적당히 걷기',
    difficulty: '쉬움',
    tags: ['공원', '피크닉', '설화'],
    coverImage: 'https://images.unsplash.com/photo-1523730205978-59fd1b2965e3?auto=format&fit=crop&q=80',
    mapCenter: [36.0076, 129.4312],
    mapZoom: 14,
    steps: [
      { spotId: 11, order: 1, duration: '2시간', transit: null }
    ],
  }
];

// 사용자 코스 목업 데이터
export const USER_COURSES = [
  {
    id: 101,
    author: '뚜벅이마스터',
    authorAvatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=150',
    createdAt: '2시간 전',
    title: '나만 알고 싶은 영일대 숨은 핫플 코스',
    description: '스페이스워크 야경 보고 내려와서 조용하게 맥주 한 잔 하기 좋은 루트입니다. 추천해요!',
    duration: '3시간',
    cost: '약 15,000원',
    walking: '조금 걷기',
    difficulty: '쉬움',
    coverImage: 'https://images.unsplash.com/photo-1578662996442-48f60103fc96?auto=format&fit=crop&q=80',
    tags: ['바다', '야경', '조용한'],
    spotsCount: 4,
    likes: 124,
    comments: 12,
    mapCenter: [36.0553, 129.3797],
    mapZoom: 14,
    steps: [
      {
        spotId: 3, // 영일대
        order: 1,
        duration: '1시간',
        transit: { type: 'walk', duration: '15분' }
      },
      {
        spotId: 4, // 스페이스워크
        order: 2,
        duration: '1시간',
        transit: null
      }
    ]
  },
  {
    id: 102,
    author: '포항바다바람',
    authorAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150',
    createdAt: '어제',
    title: '돈 없는 대학생의 극강 가성비 먹방 코스',
    description: '죽도시장 칼제비 먹고 근처 저렴한 로컬 카페 도는 루트. 교통비 포함 만원이면 충분합니다.',
    duration: '4시간',
    cost: '약 10,000원',
    walking: '보통',
    difficulty: '보통',
    coverImage: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80',
    tags: ['가성비', '먹방', '시장'],
    spotsCount: 3,
    likes: 89,
    comments: 5,
    mapCenter: [36.0326, 129.3648],
    mapZoom: 14,
    steps: [
      {
        spotId: 2, // 죽도시장
        order: 1,
        duration: '2시간',
        transit: { type: 'walk', duration: '10분' }
      },
      {
        spotId: 6, // 중앙상가
        order: 2,
        duration: '2시간',
        transit: null
      }
    ]
  }
];

/** 로컬 스토리지에서 퍼블리싱된 코스 가져오기 */
export function getPublishedCourses() {
  try {
    const published = localStorage.getItem('publishedCourses');
    if (published) {
      return JSON.parse(published);
    }
  } catch (e) {
    console.error('Failed to parse publishedCourses', e);
  }
  return [];
}

/** 전체 유저 코스 가져오기 (하드코딩 + 로컬 퍼블리싱) */
export function getAllUserCourses() {
  return [...USER_COURSES, ...getPublishedCourses()];
}

/** id로 코스 단건 조회 (AI 코스와 유저 코스 모두 검색) */
export function getCourseById(id) {
  return ALL_COURSES.find((c) => String(c.id) === String(id)) || 
         getAllUserCourses().find((c) => String(c.id) === String(id));
}
