import fs from 'fs';

let map = fs.readFileSync('src/pages/MapView.jsx', 'utf8');

// 1. editorialCourses.map 방어
map = map.replace(
  'editorialCourses.map((c) => (',
  '(editorialCourses ?? []).map((c) => ('
);

// 2. dropdown editorialCourses 방어
map = map.replace(
  '[...editorialCourses, ...sharedCourses.filter((course) => !isEditorialCourse(course))].map((c) => (',
  '[...(editorialCourses ?? []), ...(sharedCourses ?? []).filter((course) => !isEditorialCourse(course))].map((c) => ('
);

// 3. savedCourses filter 방어
map = map.replace(
  "savedCourses.filter((course) => course.kind === 'custom').map((course) => (",
  "(savedCourses ?? []).filter((course) => course?.kind === 'custom').map((course) => ("
);

// 4. activeCourse.steps 방어
map = map.replace(
  'return activeCourse.steps.map((step) => ({',
  'return (activeCourse.steps ?? []).map((step) => ({'
);

// 5. tags slice 방어
map = map.replace(
  'stepInfo.spot.tags.slice(0, 2).map((tag) => (',
  '(stepInfo.spot.tags ?? []).slice(0, 2).map((tag) => ('
);

fs.writeFileSync('src/pages/MapView.jsx', map, 'utf8');
console.log('MapView.jsx defensive checks added successfully');
