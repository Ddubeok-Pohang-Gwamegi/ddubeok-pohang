import assert from 'node:assert/strict';
import { customCourseKey, isEditorialCourse, sameCourseStops } from '../src/lib/courseIdentity.js';

const route = (ids, title = '코스') => ({
  title,
  steps: ids.map((id) => ({ spotId: id })),
});

const a = route(['locgo-100', 'kakao-200', 'locgo-300']);
const sameStopsNewTitle = route(['locgo-100', 'kakao-200', 'locgo-300'], '다른 제목');
const reversed = route(['locgo-300', 'kakao-200', 'locgo-100']);

assert.equal(sameCourseStops(a, sameStopsNewTitle), true);
assert.equal(sameCourseStops(a, reversed), false);
assert.equal(sameCourseStops(a, { steps: [] }), false);
assert.equal(await customCourseKey(a), await customCourseKey(sameStopsNewTitle));
assert.notEqual(await customCourseKey(a), await customCourseKey(reversed));
assert.ok((await customCourseKey(a)).length <= 100);
await assert.rejects(customCourseKey(route([''])));

assert.equal(isEditorialCourse({ creatorId: null, sourceKey: 'editorial-1' }), true);
assert.equal(isEditorialCourse({ creatorId: 'user-id', sourceKey: 'editorial-1' }), false);
assert.equal(isEditorialCourse({ creatorId: null, sourceKey: 'custom-1' }), false);

console.log('Course identity checks passed');
