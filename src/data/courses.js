/**
 * 포항 뚜벅이 추천 코스 데이터
 * - steps[].spotId: pohang-tour-spots.json의 spot.id와 매핑
 * - 실제 한국관광공사 LocgoHubTarService1 + KorService2 데이터 기반 (2026-07)
 */

// ── 주요 스팟 ID 상수 (가독성 및 유지보수를 위해 분리) ──
const SPOTS = {
  // 교통 거점
  포항역: 'locgo-6bd415409d1696195db4ce8142dc3583',
  포항고속버스터미널: 'locgo-7eb32f4ea3b01585e77c308674eb1c6b',
  포항시외버스터미널: 'locgo-be674b29b4c66ddd3c760dddae917f78',
  포항여객선터미널: 'locgo-6a1d0dabb7ba22dafde430d9dc27f276',

  // 북구 관광지
  죽도시장: 'locgo-1691e13851510afa1a9a46b731603c78',
  영일대해수욕장: 'locgo-5e600bdb00a78e59c75e74d05dd3caa0',
  환호공원스페이스워크: 'locgo-8275ad915017fb81e3e9e988963b2618',
  환호공원: 'locgo-1d78935c8254d70f0ebb44a460d74fd2',
  영일대전망대: 'locgo-346a46ce16a02760961884276419cfa9',
  해상스카이워크: 'locgo-f0e709ce154d5943129b86336f6e1279',
  이가리닻전망대: 'locgo-ec811da0b472be4b4c7fe57aeed64c8c',
  이가리간이해수욕장: 'locgo-64309f98e8fa4d97a1ea2aead41313d9',
  칠포해수욕장: 'locgo-87f598fba783fc10fbb88034a0542e4b',
  월포해수욕장: 'locgo-7dac25e441f1472a2201cd7f493d139c',
  보경사: 'locgo-af7d277222cb5fe9803ab29fd1fe8f95',
  경상북도수목원: 'locgo-4c3db314dedd7199718560f22c8b3754',

  // 남구 관광지
  구룡포일본인가옥거리: 'locgo-243d1645542ae28291fb788610e8ce03',
  구룡포시장: 'locgo-c01a5d2b88c8c2aba288d90de5fc02bc',
  구룡포항: 'locgo-f083d9e47c511550f1cc584f0dfa8493',
  구룡포해수욕장: 'locgo-648e0d4204d35a435f6619c3e93483e9',
  국립등대박물관: 'locgo-e9bb02e818b0ed8c110eef84616144a5',
  연오랑세오녀테마공원: 'locgo-1b9ded0c972eedcabb22d168d0e3721d',
  포항크루즈: 'locgo-4cade269d5e1c2b26ff4b7f858038073',
  송도해수욕장: 'locgo-d6c73d01925dcc512f0d22b22bf39825',
  송도솔밭도시숲: 'locgo-44aa31b09e6f3684d130297e0fe96eca',
  도구해수욕장: 'locgo-58b6f5209aba2202cd72256dc7fdb2e9',
  오어사: 'locgo-e36cd479aa784f118c57659e673405f2',
};

export const ALL_COURSES = [
  // ───────────────────────────────────────────
  // 코스 1: 포항역 출발 → 북구 바다&야경
  // ───────────────────────────────────────────
  {
    id: 1,
    title: '포항역 출발 바다 감성 코스',
    subtitle: '기차로 도착해 영일대 바다와 스페이스워크 야경을 즐기는 정석 코스',
    duration: '6시간',
    cost: '약 3,000원',
    savedCost: '택시 대비 약 15,000원 절약',
    walking: '적당히 걷기',
    difficulty: '보통',
    tags: ['바다', '야경', '사진', '시장'],
    coverImage:
      'https://tong.visitkorea.or.kr/cms/resource/11/3042811_image2_1.jpg',
    mapCenter: [36.0600, 129.3830],
    mapZoom: 13,
    steps: [
      {
        spotId: SPOTS.포항역,
        order: 1,
        duration: '출발 (포항역)',
        transit: {
          type: 'bus',
          line: '200번 버스',
          duration: '약 20분',
          cost: '1,500원',
          stopName: '죽도시장 하차',
        },
      },
      {
        spotId: SPOTS.죽도시장,
        order: 2,
        duration: '1시간 30분 (먹거리 구경)',
        transit: {
          type: 'bus',
          line: '105번 버스',
          duration: '약 25분',
          cost: '1,500원',
          stopName: '영일대해수욕장 하차',
        },
      },
      {
        spotId: SPOTS.영일대해수욕장,
        order: 3,
        duration: '1시간 (해변 산책)',
        transit: {
          type: 'walk',
          line: '해안길 도보',
          duration: '약 20분',
          cost: '무료',
          stopName: '환호공원 방향',
        },
      },
      {
        spotId: SPOTS.환호공원스페이스워크,
        order: 4,
        duration: '1시간 30분 (스페이스워크 & 야경)',
        transit: null,
      },
    ],
  },

  // ───────────────────────────────────────────
  // 코스 2: 터미널 출발 → 포항크루즈 & 송도
  // ───────────────────────────────────────────
  {
    id: 2,
    title: '터미널 출발 운하·크루즈 코스',
    subtitle: '버스터미널에서 포항 운하와 크루즈를 즐기고 송도 솔밭까지 걷는 코스',
    duration: '4시간 30분',
    cost: '약 1,500원',
    savedCost: '택시 대비 약 12,000원 절약',
    walking: '많이 걷기',
    difficulty: '쉬움',
    tags: ['운하', '크루즈', '솔밭', '바다'],
    coverImage:
      'https://tong.visitkorea.or.kr/cms/resource/35/3411035_image2_1.jpg',
    mapCenter: [36.0300, 129.3780],
    mapZoom: 14,
    steps: [
      {
        spotId: SPOTS.포항시외버스터미널,
        order: 1,
        duration: '출발 (시외버스터미널)',
        transit: {
          type: 'walk',
          line: '도보 이동',
          duration: '약 15분',
          cost: '무료',
          stopName: '포항크루즈 선착장',
        },
      },
      {
        spotId: SPOTS.포항크루즈,
        order: 2,
        duration: '1시간 (운하 크루즈 탑승)',
        transit: {
          type: 'walk',
          line: '해안가 도보',
          duration: '약 20분',
          cost: '무료',
          stopName: '송도솔밭도시숲',
        },
      },
      {
        spotId: SPOTS.송도솔밭도시숲,
        order: 3,
        duration: '40분 (솔밭 산책)',
        transit: {
          type: 'walk',
          line: '해안 도보',
          duration: '약 10분',
          cost: '무료',
          stopName: '송도해수욕장',
        },
      },
      {
        spotId: SPOTS.송도해수욕장,
        order: 4,
        duration: '1시간 (해수욕·휴식)',
        transit: null,
      },
    ],
  },

  // ───────────────────────────────────────────
  // 코스 3: 구룡포 근대역사 & 바다 코스
  // ───────────────────────────────────────────
  {
    id: 3,
    title: '구룡포 근대역사 & 바다 코스',
    subtitle: '드라마 촬영지 일본인 가옥거리에서 구룡포 항구와 해수욕장까지',
    duration: '5시간',
    cost: '약 5,000원',
    savedCost: '택시 대비 약 25,000원 절약',
    walking: '적당히 걷기',
    difficulty: '쉬움',
    tags: ['레트로', '역사', '드라마', '바다'],
    coverImage:
      'https://tong.visitkorea.or.kr/cms/resource/42/3528342_image2_1.jpg',
    mapCenter: [35.9920, 129.5580],
    mapZoom: 14,
    steps: [
      {
        spotId: SPOTS.포항시외버스터미널,
        order: 1,
        duration: '출발 (시외버스터미널)',
        transit: {
          type: 'bus',
          line: '200번 버스 (구룡포행)',
          duration: '약 55분',
          cost: '2,500원',
          stopName: '구룡포 시장 하차',
        },
      },
      {
        spotId: SPOTS.구룡포시장,
        order: 2,
        duration: '30분 (시장 먹거리)',
        transit: {
          type: 'walk',
          line: '도보 이동',
          duration: '약 5분',
          cost: '무료',
          stopName: '일본인 가옥거리',
        },
      },
      {
        spotId: SPOTS.구룡포일본인가옥거리,
        order: 3,
        duration: '1시간 (골목 구경·사진)',
        transit: {
          type: 'walk',
          line: '도보 이동',
          duration: '약 10분',
          cost: '무료',
          stopName: '구룡포항',
        },
      },
      {
        spotId: SPOTS.구룡포항,
        order: 4,
        duration: '45분 (항구 구경)',
        transit: {
          type: 'walk',
          line: '도보 이동',
          duration: '약 15분',
          cost: '무료',
          stopName: '구룡포해수욕장',
        },
      },
      {
        spotId: SPOTS.구룡포해수욕장,
        order: 5,
        duration: '1시간 (해변 산책·휴식)',
        transit: null,
      },
    ],
  },

  // ───────────────────────────────────────────
  // 코스 4: 호미곶 국립등대박물관 코스
  // ───────────────────────────────────────────
  {
    id: 4,
    title: '호미곶 등대박물관 코스',
    subtitle: '한반도 최동단 호미곶에서 국립등대박물관과 바다를 즐기는 코스',
    duration: '5시간',
    cost: '약 5,000원',
    savedCost: '택시 대비 약 30,000원 절약',
    walking: '조금 걷기',
    difficulty: '보통',
    tags: ['일출', '등대', '바다', '역사'],
    coverImage:
      'https://images.unsplash.com/photo-1596489379659-3351d3b0cddf?auto=format&fit=crop&q=80',
    mapCenter: [36.0800, 129.5680],
    mapZoom: 13,
    steps: [
      {
        spotId: SPOTS.포항시외버스터미널,
        order: 1,
        duration: '출발 (시외버스터미널)',
        transit: {
          type: 'bus',
          line: '200번 버스 (호미곶행)',
          duration: '약 1시간 10분',
          cost: '2,500원',
          stopName: '호미곶 하차',
        },
      },
      {
        spotId: SPOTS.국립등대박물관,
        order: 2,
        duration: '1시간 30분 (박물관 관람)',
        transit: {
          type: 'walk',
          line: '해안 도보',
          duration: '약 20분',
          cost: '무료',
          stopName: '구룡포 방향',
        },
      },
      {
        spotId: SPOTS.구룡포일본인가옥거리,
        order: 3,
        duration: '1시간 (골목 구경)',
        transit: null,
      },
    ],
  },

  // ───────────────────────────────────────────
  // 코스 5: 이가리 닻 전망대 & 해안 코스
  // ───────────────────────────────────────────
  {
    id: 5,
    title: '이가리 닻 전망대 & 해안 코스',
    subtitle: '솔밭 해변과 바다 위를 걷는 닻 전망대, 인생샷 명소 코스',
    duration: '5시간',
    cost: '약 3,500원',
    savedCost: '택시 대비 약 20,000원 절약',
    walking: '많이 걷기',
    difficulty: '보통',
    tags: ['전망대', '인생샷', '자연', '해변'],
    coverImage:
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80',
    mapCenter: [36.1870, 129.3800],
    mapZoom: 13,
    steps: [
      {
        spotId: SPOTS.포항역,
        order: 1,
        duration: '출발 (포항역)',
        transit: {
          type: 'bus',
          line: '500번 버스',
          duration: '약 1시간 10분',
          cost: '1,500원',
          stopName: '이가리 하차',
        },
      },
      {
        spotId: SPOTS.이가리닻전망대,
        order: 2,
        duration: '1시간 30분 (전망대 관람·사진)',
        transit: {
          type: 'walk',
          line: '해안 도보',
          duration: '약 10분',
          cost: '무료',
          stopName: '이가리간이해수욕장',
        },
      },
      {
        spotId: SPOTS.이가리간이해수욕장,
        order: 3,
        duration: '1시간 (해변 휴식)',
        transit: null,
      },
    ],
  },

  // ───────────────────────────────────────────
  // 코스 6: 연오랑세오녀 & 도구해수욕장
  // ───────────────────────────────────────────
  {
    id: 6,
    title: '연오랑세오녀 공원 & 도구해변 코스',
    subtitle: '설화가 깃든 테마공원에서 시작해 한적한 도구해변까지 걷는 힐링 코스',
    duration: '4시간',
    cost: '약 3,000원',
    savedCost: '택시 대비 약 15,000원 절약',
    walking: '적당히 걷기',
    difficulty: '쉬움',
    tags: ['공원', '설화', '해변', '힐링'],
    coverImage:
      'https://tong.visitkorea.or.kr/cms/resource/40/2638640_image2_1.jpg',
    mapCenter: [35.9970, 129.4520],
    mapZoom: 13,
    steps: [
      {
        spotId: SPOTS.포항시외버스터미널,
        order: 1,
        duration: '출발 (시외버스터미널)',
        transit: {
          type: 'bus',
          line: '200번 버스',
          duration: '약 35분',
          cost: '1,500원',
          stopName: '연오랑세오녀 테마공원 하차',
        },
      },
      {
        spotId: SPOTS.연오랑세오녀테마공원,
        order: 2,
        duration: '1시간 30분 (공원 관람)',
        transit: {
          type: 'bus',
          line: '200번 버스',
          duration: '약 15분',
          cost: '1,500원',
          stopName: '도구해수욕장 하차',
        },
      },
      {
        spotId: SPOTS.도구해수욕장,
        order: 3,
        duration: '1시간 30분 (해변 산책·휴식)',
        transit: null,
      },
    ],
  },
];

// 사용자 코스 목업 데이터
export const USER_COURSES = [
  {
    id: 101,
    author: '뚜벅이마스터',
    authorAvatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=150',
    createdAt: '2시간 전',
    title: '영일대 숨은 핫플 & 스페이스워크 야경',
    description: '영일대 해변 산책 후 스페이스워크 야경 보고 내려오는 루트. 석양 시간대에 맞춰 가면 최고입니다!',
    duration: '3시간',
    cost: '약 3,000원',
    walking: '조금 걷기',
    difficulty: '쉬움',
    coverImage: 'https://images.unsplash.com/photo-1578662996442-48f60103fc96?auto=format&fit=crop&q=80',
    tags: ['바다', '야경', '사진'],
    spotsCount: 3,
    likes: 124,
    comments: 12,
    mapCenter: [36.0620, 129.3860],
    mapZoom: 14,
    steps: [
      {
        spotId: SPOTS.영일대해수욕장,
        order: 1,
        duration: '1시간',
        transit: { type: 'walk', duration: '20분' },
      },
      {
        spotId: SPOTS.영일대전망대,
        order: 2,
        duration: '30분',
        transit: { type: 'walk', duration: '15분' },
      },
      {
        spotId: SPOTS.환호공원스페이스워크,
        order: 3,
        duration: '1시간',
        transit: null,
      },
    ],
  },
  {
    id: 102,
    author: '포항바다바람',
    authorAvatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150',
    createdAt: '어제',
    title: '대학생 가성비 죽도시장 먹방 코스',
    description: '죽도시장에서 과메기·칼제비 먹고 근처 로컬 카페 도는 루트. 교통비 포함 만원이면 충분합니다.',
    duration: '3시간',
    cost: '약 10,000원',
    walking: '조금 걷기',
    difficulty: '쉬움',
    coverImage: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80',
    tags: ['가성비', '먹방', '시장'],
    spotsCount: 2,
    likes: 89,
    comments: 5,
    mapCenter: [36.0400, 129.3700],
    mapZoom: 14,
    steps: [
      {
        spotId: SPOTS.죽도시장,
        order: 1,
        duration: '2시간',
        transit: { type: 'walk', duration: '25분' },
      },
      {
        spotId: SPOTS.영일대해수욕장,
        order: 2,
        duration: '1시간',
        transit: null,
      },
    ],
  },
];

/** 로컬 스토리지에서 퍼블리싱된 코스 가져오기 */
export function getPublishedCourses() {
  try {
    const published = localStorage.getItem('publishedCourses');
    return published ? JSON.parse(published) : [];
  } catch (error) {
    console.error('Failed to parse publishedCourses', error);
    return [];
  }
}

export function getAllUserCourses() {
  return [...USER_COURSES, ...getPublishedCourses()];
}

/** id로 코스 단건 조회 (AI 코스와 유저 코스 모두 검색) */
export function getCourseById(id) {
  return ALL_COURSES.find((c) => String(c.id) === String(id))
    || getAllUserCourses().find((c) => String(c.id) === String(id));
}
