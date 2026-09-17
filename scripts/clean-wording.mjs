import fs from 'fs';

// 1. Courses.jsx
let courses = fs.readFileSync('src/pages/Courses.jsx', 'utf8');
courses = courses.replace(
  '여행 시간·걷기 성향·분위기로 편집팀 코스를 정렬할 수 있어요.',
  '여행 시간·걷기 성향·분위기로 맞춤 추천 코스를 둘러보세요.'
);
fs.writeFileSync('src/pages/Courses.jsx', courses, 'utf8');

// 2. MapView.jsx
let map = fs.readFileSync('src/pages/MapView.jsx', 'utf8');
if (!map.includes('getEditorialCover')) {
  map = map.replace(
    "import { isEditorialCourse } from '../lib/courseIdentity';",
    "import { isEditorialCourse } from '../lib/courseIdentity';\nimport { getEditorialCover } from '../lib/editorialCourses';"
  );
}
map = map.replace(
  "url('${c.coverImage}') center/cover",
  "url('${getEditorialCover(c, tourSpots)}') center/cover"
);
fs.writeFileSync('src/pages/MapView.jsx', map, 'utf8');

console.log('Courses.jsx and MapView.jsx updated successfully');
