import assert from 'node:assert/strict';
import { customCourseKey, sameCourseStops } from '../src/lib/courseIdentity.js';
import { normalizeSavedCourse } from '../src/lib/savedCourseItems.js';

console.log('=== [1] 코스 식별 및 중복 방지 로직 검증 ===');

const courseA1 = {
  id: 'temp-1',
  title: '내가 만든 구룡포 코스',
  kind: 'custom',
  steps: [
    { spotId: 'locgo-c01a5d2b88c8c2aba288d90de5fc02bc', spot: { id: 'locgo-c01a5d2b88c8c2aba288d90de5fc02bc', name: '구룡포시장' } },
    { spotId: 'locgo-243d1645542ae28291fb788610e8ce03', spot: { id: 'locgo-243d1645542ae28291fb788610e8ce03', name: '구룡포일본인가옥거리' } },
  ],
};

const courseA2_duplicate = {
  id: 'temp-2',
  title: '다른 이름으로 저장한 같은 코스',
  kind: 'custom',
  steps: [
    { spotId: 'locgo-c01a5d2b88c8c2aba288d90de5fc02bc', spot: { id: 'locgo-c01a5d2b88c8c2aba288d90de5fc02bc', name: '구룡포시장' } },
    { spotId: 'locgo-243d1645542ae28291fb788610e8ce03', spot: { id: 'locgo-243d1645542ae28291fb788610e8ce03', name: '구룡포일본인가옥거리' } },
  ],
};

const courseB_differentOrder = {
  id: 'temp-3',
  title: '순서가 반대인 코스',
  kind: 'custom',
  steps: [
    { spotId: 'locgo-243d1645542ae28291fb788610e8ce03', spot: { id: 'locgo-243d1645542ae28291fb788610e8ce03', name: '구룡포일본인가옥거리' } },
    { spotId: 'locgo-c01a5d2b88c8c2aba288d90de5fc02bc', spot: { id: 'locgo-c01a5d2b88c8c2aba288d90de5fc02bc', name: '구룡포시장' } },
  ],
};

// 1. 동일 장소 & 순서 판별
assert.equal(sameCourseStops(courseA1, courseA2_duplicate), true, '동일 장소/순서 감지 성공');
assert.equal(sameCourseStops(courseA1, courseB_differentOrder), false, '순서가 다른 코스는 다른 코스로 판별');

// 2. 해시 ID 동일성 판별
const keyA1 = await customCourseKey(courseA1);
const keyA2 = await customCourseKey(courseA2_duplicate);
const keyB = await customCourseKey(courseB_differentOrder);

assert.equal(keyA1, keyA2, '동일 장소 코스는 제목이 달라도 동일한 custom-hash 키 생성');
assert.notEqual(keyA1, keyB, '순서가 다르면 다른 custom-hash 키 생성');

// 3. SavedCoursesProvider의 중복 저장 방지 로직 시뮬레이션
const storedList = [];

async function simulateSaveCourse(rawItem) {
  const item = normalizeSavedCourse({ savedAt: '2026-09-17', ...rawItem });
  if (item.kind === 'custom') {
    item.id = await customCourseKey(item);
    if (storedList.some((existing) => existing.kind === 'custom' && sameCourseStops(existing, item))) {
      throw new Error('같은 장소와 방문 순서의 코스가 이미 저장돼 있습니다.');
    }
  }
  storedList.push(item);
  return item;
}

// 첫 번째 저장 -> 성공
const saved1 = await simulateSaveCourse(courseA1);
assert.equal(storedList.length, 1);
assert.equal(saved1.id, keyA1);
console.log('✓ 첫 번째 코스 저장 성공:', saved1.id);

// 동일 코스 중복 저장 시도 -> 반드시 Error throw 발생해야 함
await assert.rejects(
  async () => {
    await simulateSaveCourse(courseA2_duplicate);
  },
  {
    name: 'Error',
    message: '같은 장소와 방문 순서의 코스가 이미 저장돼 있습니다.',
  },
  '중복 코스 저장 차단 검증 통과'
);
console.log('✓ 같은 장소·순서 중복 저장 차단 확인 (에러 발생 확인)');

// 순서가 다른 코스 저장 시도 -> 성공
const savedB = await simulateSaveCourse(courseB_differentOrder);
assert.equal(storedList.length, 2);
console.log('✓ 순서가 다른 코스는 정상 저장 성공:', savedB.id);

console.log('\n=== [2] 내가 담은 코스 → 지도 열기 로직 검증 ===');

// MapView에서 savedCourseIdParam으로 복원하는 로직
const savedCourseIdParam = saved1.id;
const personalCourse = storedList.find((c) => c.kind === 'custom' && c.id === savedCourseIdParam);

assert.ok(personalCourse, '저장 목록에서 savedCourseId로 코스를 정확히 찾음');
assert.equal(personalCourse.steps.length, 2);
assert.equal(personalCourse.steps[0].spot.name, '구룡포시장');
assert.equal(personalCourse.steps[1].spot.name, '구룡포일본인가옥거리');
console.log('✓ 지도 화면에서 savedCourseId로 개인 저장 코스 복원 성공:', personalCourse.title);

console.log('\n모든 단위/통합 로직 검증 통과!');
