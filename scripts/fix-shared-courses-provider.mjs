import fs from 'fs';

let content = fs.readFileSync('src/state/SharedCoursesProvider.jsx', 'utf8');

// 1. import useMemo
content = content.replace(
  "import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';",
  "import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';"
);

// 2. import getEditorialCourses
if (!content.includes('getEditorialCourses')) {
  content = content.replace(
    "import { useAuth } from './AuthProvider';",
    "import { getEditorialCourses } from '../lib/editorialCourses';\nimport { useAuth } from './AuthProvider';"
  );
}

// 3. const editorialCourses = useMemo(...)
if (!content.includes('const editorialCourses')) {
  content = content.replace(
    "const [courses, setCourses] = useState([]);",
    "const [courses, setCourses] = useState([]);\n  const editorialCourses = useMemo(() => getEditorialCourses(courses), [courses]);"
  );
}

// 4. Provider value에 editorialCourses 추가
content = content.replace(
  "value={{ courses, status, error, refresh, toggleLike, busyIds, publish }}",
  "value={{ courses, editorialCourses, status, error, refresh, toggleLike, busyIds, publish }}"
);

fs.writeFileSync('src/state/SharedCoursesProvider.jsx', content, 'utf8');
console.log('SharedCoursesProvider.jsx fixed successfully');
