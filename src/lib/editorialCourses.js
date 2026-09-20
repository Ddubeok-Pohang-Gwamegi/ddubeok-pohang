import { ALL_COURSES } from '../data/courses.js';
import { isEditorialCourse } from './courseIdentity.js';

// DB에 등록된 편집팀 코스를 우선하고, 아직 등록되지 않은 기존 코스는
// 장소 순서만 유지한다. 목업의 버스 번호·요금·구간 시간은 사용하지 않는다.
function fallbackCourse(template) {
  return {
    ...template,
    id: `00000000-0000-4000-8000-${String(template.id).padStart(12, '0')}`,
    legacyId: template.id,
    creatorId: null,
    sourceKey: `editorial-${template.id}`,
    isEditorialFallback: true,
    cost: '교통비·입장료 별도',
    savedCost: undefined,
    steps: template.steps.map(({ transit: _transit, ...step }) => ({
      ...step,
      transit: null,
    })),
  };
}

export function getEditorialCourses(sharedCourses = []) {
  const published = new Map(sharedCourses.filter(isEditorialCourse).map((course) => [course.sourceKey, course]));
  const known = ALL_COURSES.map((template) => {
    const course = published.get(`editorial-${template.id}`);
    return course ? { ...course, legacyId: template.id } : fallbackCourse(template);
  });
  const extra = sharedCourses
    .filter((course) => isEditorialCourse(course) && !ALL_COURSES.some((template) => course.sourceKey === `editorial-${template.id}`))
    .map((course) => {
      const numId = course.payload?.id ?? Number(course.sourceKey.replace('editorial-', ''));
      return {
        ...course,
        legacyId: Number.isFinite(numId) ? numId : undefined,
        cost: course.cost || course.payload?.cost || '교통비·입장료 별도',
        savedCost: course.savedCost || course.payload?.savedCost,
        steps: Array.isArray(course.steps) ? course.steps : (course.payload?.steps ?? []),
        difficulty: course.difficulty || course.payload?.difficulty || '보통',
        walking: course.walking || course.payload?.walking || '적당히 걷기',
        duration: course.duration || course.payload?.duration || '정보 없음',
        dayCount: course.dayCount || course.payload?.dayCount || 1,
        tags: Array.isArray(course.tags) ? course.tags : (course.payload?.tags ?? []),
      };
    });

  return [...known, ...extra].sort((a, b) => {
    const idA = a.legacyId ?? 999;
    const idB = b.legacyId ?? 999;
    return idA - idB;
  });
}

export function getEditorialCourseById(sharedCourses, id) {
  return getEditorialCourses(sharedCourses).find((course) => (
    String(course.id) === String(id) || String(course.legacyId) === String(id)
  ));
}

// 출발지(교통 거점)는 대표 사진으로 쓰지 않는다.
const TRANSPORT_HUB_IDS = new Set([
  'locgo-be674b29b4c66ddd3c760dddae917f78', // 포항시외버스터미널
  'locgo-7eb32f4ea3b01585e77c308674eb1c6b', // 포항고속버스터미널
  'locgo-6bd415409d1696195db4ce8142dc3583', // 포항역
  'locgo-c2cf4c2ba584a060a291e7866deb10ac', // 울릉크루즈여객터미널
  'locgo-6a1d0dabb7ba22dafde430d9dc27f276', // 포항여객선터미널
  'locgo-875f09c2abd284228da0057e7b218afe', // 영일만항국제여객터미널
]);

// 대표 장소 기본 커버 맵 (대표 장소가 사진이 없거나 추가 백업이 필요한 경우 사용)
const EDITORIAL_DEFAULT_COVERS = {
  'editorial-1': 'https://tong.visitkorea.or.kr/cms/resource/38/3009838_image2_1.jpg', // 환호공원/스페이스워크
  'editorial-2': 'https://tong.visitkorea.or.kr/cms/resource/35/3411035_image2_1.jpg', // 포항크루즈
  'editorial-3': 'https://tong.visitkorea.or.kr/cms/resource/94/3009794_image2_1.jpg', // 구룡포근대문화역사관
  'editorial-4': 'https://tong.visitkorea.or.kr/cms/resource/98/3410998_image2_1.jpg', // 호미곶 등대
  'editorial-5': 'https://tong.visitkorea.or.kr/cms/resource/78/3337478_image2_1.jpg', // 이가리닻전망대
  'editorial-6': 'https://tong.visitkorea.or.kr/cms/resource/40/2638640_image2_1.jpg', // 연오랑세오녀테마공원
  'editorial-7': 'https://tong.visitkorea.or.kr/cms/resource/94/3009794_image2_1.jpg', // 구룡포 근대문화역사관
  'editorial-8': 'https://tong.visitkorea.or.kr/cms/resource/97/3033097_image2_1.jpg', // 영일대장미원
  'editorial-9': 'https://tong.visitkorea.or.kr/cms/resource/38/3009838_image2_1.jpg', // 환호공원 스페이스워크
  'editorial-10': 'https://tong.visitkorea.or.kr/cms/resource/40/2638640_image2_1.jpg', // 연오랑세오녀 테마공원
  'editorial-11': 'https://tong.visitkorea.or.kr/cms/resource/40/2638640_image2_1.jpg', // 연오랑세오녀 테마공원
};

export function getEditorialCover(course, tourSpots = []) {
  if (course?.coverImage && typeof course.coverImage === 'string' && course.coverImage.trim()) {
    return course.coverImage.trim();
  }
  const byId = new Map(tourSpots.map((spot) => [spot.id, spot]));
  // 출발지 거점을 제외하고 순서대로 탐색하여 사진이 있는 첫 번째 관광 장소를 선택
  // (대표 장소가 사진이 없으면 그 다음으로 대표할 만한 관광지 사진을 자동으로 사용)
  const steps = course?.steps || [];
  for (const step of steps) {
    if (TRANSPORT_HUB_IDS.has(step.spotId)) continue;
    const spot = byId.get(step.spotId);
    if (spot?.image && typeof spot.image === 'string' && spot.image.trim()) {
      return spot.image.trim();
    }
  }

  // 스팟 목록에 사진이 없는 경우 코스 고유 랜드마크 KTO 대표 사진 사용
  const fallbackKey = course?.sourceKey || (course?.id && `editorial-${course.id}`);
  if (fallbackKey && EDITORIAL_DEFAULT_COVERS[fallbackKey]) {
    return EDITORIAL_DEFAULT_COVERS[fallbackKey];
  }

  return course?.image || '';
}
