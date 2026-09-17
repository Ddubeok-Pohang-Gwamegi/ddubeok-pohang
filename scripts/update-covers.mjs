import fs from 'fs';

let content = fs.readFileSync('src/data/courses.js', 'utf8');

// course 1: 환호공원/스페이스워크
content = content.replace(
  'https://tong.visitkorea.or.kr/cms/resource/11/3042811_image2_1.jpg',
  'https://tong.visitkorea.or.kr/cms/resource/38/3009838_image2_1.jpg'
);

// course 3: 구룡포 근대문화역사관
content = content.replace(
  'https://tong.visitkorea.or.kr/cms/resource/42/3528342_image2_1.jpg',
  'https://tong.visitkorea.or.kr/cms/resource/94/3009794_image2_1.jpg'
);

// course 4: 호미곶 등대
content = content.replace(
  'https://images.unsplash.com/photo-1596489379659-3351d3b0cddf?auto=format&fit=crop&q=80',
  'https://tong.visitkorea.or.kr/cms/resource/98/3410998_image2_1.jpg'
);

// course 5: 이가리 닻 전망대
content = content.replace(
  'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80',
  'https://tong.visitkorea.or.kr/cms/resource/78/3337478_image2_1.jpg'
);

// course 5 walking
content = content.replace(
  "walking: '많이 걷기',",
  "walking: '조금 걷기',"
);

fs.writeFileSync('src/data/courses.js', content, 'utf8');
console.log('src/data/courses.js updated successfully');
