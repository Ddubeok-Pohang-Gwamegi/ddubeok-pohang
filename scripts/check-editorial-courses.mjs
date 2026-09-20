import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getEditorialCourses, getEditorialCourseById } from '../src/lib/editorialCourses.js';
import { getCourseStayDuration, getRecommendationDuration } from '../src/lib/editorialCourseTime.js';
import { recommendCourses } from '../src/lib/courseRecommendation.js';

const courses = getEditorialCourses();
const spotIds = new Set(JSON.parse(readFileSync('public/data/pohang-tour-spots.json', 'utf8')).spots.map((spot) => spot.id));

assert.equal(courses.length, 6);
assert.equal(new Set(courses.map((course) => course.id)).size, 6);
assert.equal(new Set(courses.map((course) => course.sourceKey)).size, 6);
for (const course of courses) {
  assert.ok(course.steps.length >= 3, `${course.sourceKey}: no itinerary`);
  assert.ok(course.steps.every((step) => spotIds.has(step.spotId)), `${course.sourceKey}: missing KTO spot ID`);
  assert.ok(course.steps.every((step) => step.transit === null), `${course.sourceKey}: legacy transit hint exposed`);
  assert.ok(!course.savedCost, `${course.sourceKey}: unverified savings exposed`);
  assert.equal(getEditorialCourseById([], course.legacyId).id, course.id);
}

const dbCourse = { ...courses[0], title: 'DB copy', isEditorialFallback: false };
assert.equal(getEditorialCourses([dbCourse])[0].title, 'DB copy');
assert.equal(getEditorialCourses([dbCourse]).length, 6);

assert.equal(getRecommendationDuration({ sourceKey: 'editorial-8' }), 'short');
assert.equal(getRecommendationDuration({ sourceKey: 'editorial-1' }), 'relaxed');
assert.equal(getRecommendationDuration({ sourceKey: 'editorial-9' }), 'overnight');
assert.deepEqual(
  getCourseStayDuration({ steps: [{ duration: '1시간 30분' }, { duration: '40분' }] }),
  { label: '2시간 10분', minutes: 130, byDay: [[1, 130]] },
);
assert.equal(
  getCourseStayDuration({ dayCount: 2, steps: [{ duration: '1일차 1시간' }, { duration: '2일차 1시간 30분' }] }).label,
  '1일차 1시간 · 2일차 1시간 30분',
);

const first = (duration, walkingPreference, theme) => recommendCourses(courses, {
  duration, walkingPreference, atmosphere: [theme],
})[0].course.sourceKey;

assert.equal(first('당일 (반나절)', '적당히 걷기', '골목'), 'editorial-3');
assert.ok(['editorial-2', 'editorial-4'].includes(first('당일 (반나절)', '최소 걷기', '바다')));
assert.equal(first('당일 (반나절)', '적당히 걷기', '힐링'), 'editorial-6');
assert.ok(recommendCourses(courses, {
  duration: '1박 2일 이상', walkingPreference: '적당히 걷기', atmosphere: ['바다'],
}).every((result) => !result.reasons.some((reason) => reason.includes('1박'))));

console.log('Six editorial routes, KTO spot IDs, DB override, and key recommendations: OK');
