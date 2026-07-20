import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const dataDirectory = path.resolve(scriptDirectory, '../src/data');
const hubPath = path.join(dataDirectory, 'pohang-representative-tourist-spots.json');
const additionalPath = path.join(dataDirectory, 'korservice2-additional-spots.json');
const integratedPath = path.join(dataDirectory, 'pohang-tour-spots-integrated.json');

async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

async function writeJson(filePath, value) {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function getSpotRole(sourceApi, usage) {
  if (usage !== 'tourist_spot') return 'support';
  return sourceApi === 'LocgoHubTarService1' ? 'hub_spot' : 'general_spot';
}

function countBy(items, key) {
  return items.reduce((counts, item) => {
    const value = item[key] ?? 'unknown';
    counts[value] = (counts[value] ?? 0) + 1;
    return counts;
  }, {});
}

const [hubData, additionalData] = await Promise.all([
  readJson(hubPath),
  readJson(additionalPath),
]);

const hubSpots = hubData.spots.map((spot) => ({
  ...spot,
  spotRole: getSpotRole('LocgoHubTarService1', spot.usage),
}));
const additionalSpots = additionalData.spots.map((spot) => ({
  ...spot,
  spotRole: getSpotRole('KorService2', spot.usage),
}));

const nextHubData = {
  ...hubData,
  processing: {
    ...hubData.processing,
    spotRoleGuide: {
      hub_spot: 'LocgoHubTarService1의 tourist_spot—중심 스팟 후보',
      support: '숙박·교통·상업·레저 등 관광 지원 장소',
    },
  },
  countsBySpotRole: countBy(hubSpots, 'spotRole'),
  spots: hubSpots,
};

const nextAdditionalData = {
  ...additionalData,
  filtering: {
    ...additionalData.filtering,
    spotRoleGuide: {
      general_spot: 'LocgoHubTarService1에 없고 KorService2에만 있는 tourist_spot—일반 탐색 스팟',
      support: '음식점·숙박·쇼핑·레저 등 관광 지원 장소',
    },
  },
  countsBySpotRole: countBy(additionalSpots, 'spotRole'),
  spots: additionalSpots,
};

const integratedSpots = [
  ...hubSpots.map((spot) => ({
    id: `locgo-${spot.district === '포항시 남구' ? '47111' : '47113'}-${spot.sourceRank}`,
    sourceApi: 'LocgoHubTarService1',
    ...spot,
  })),
  ...additionalSpots.map((spot) => ({
    id: `kor-${spot.contentId}`,
    sourceApi: 'KorService2',
    ...spot,
  })),
];

const integratedData = {
  title: '뚜벅포항 포항 관광 스팟 통합 목록',
  generatedAt: '2026-07-19',
  policy: {
    purpose: '출처와 usage에 따라 중심·일반·지원 역할만 구분한 객관적 통합 목록',
    rules: [
      'LocgoHubTarService1의 tourist_spot은 hub_spot으로 분류한다.',
      'LocgoHubTarService1과 중복되지 않는 KorService2의 tourist_spot은 general_spot으로 분류한다.',
      '음식점·숙박·교통·쇼핑·레저·상업시설은 support로 분류한다.',
      '장소를 수동으로 선정하거나 임의 가산점을 부여하지 않는다.',
    ],
    displayGuide: {
      hub_spot: '기본 지도·목록·코스 후보에서 API rank 순으로 우선 노출',
      general_spot: '검색·전체 보기·사용자의 직접 코스 추가에 노출',
      support: '용도별 카테고리에서 노출',
    },
    limitation: '현재 뚜벅이 접근성 점수는 교통 API·추천 알고리즘 담당 범위이므로 spotRole에 반영하지 않음',
  },
  schemaNotes: [
    'LocgoHub 항목은 기존 대표 관광지명 전달 파일의 필드(명칭·구·순위·분류)를 그대로 보존한다.',
    'KorService2 추가 항목은 contentId·주소·위경도를 포함한다.',
    '통합 파일은 팀 전달·분류용 카탈로그이며 현재 지도 런타임이 직접 읽는 파일은 아니다.',
  ],
  sources: [
    {
      api: 'LocgoHubTarService1',
      sourceFile: 'pohang-representative-tourist-spots.json',
      count: hubSpots.length,
      note: '남구·북구 중심 관광지 목록. sourceRank는 API 원본 hubRank.',
    },
    {
      api: 'KorService2',
      sourceFile: 'korservice2-additional-spots.json',
      count: additionalSpots.length,
      note: 'LocgoHub 정확명·별칭·동일 시설 중복, 종료 행사, 여행코스를 제외한 추가 장소.',
    },
  ],
  count: integratedSpots.length,
  countsBySource: countBy(integratedSpots, 'sourceApi'),
  countsBySpotRole: countBy(integratedSpots, 'spotRole'),
  countsByUsage: countBy(integratedSpots, 'usage'),
  spots: integratedSpots,
};

if (integratedSpots.length !== hubSpots.length + additionalSpots.length) {
  throw new Error('통합 건수가 원본 합계와 다릅니다.');
}

await Promise.all([
  writeJson(hubPath, nextHubData),
  writeJson(additionalPath, nextAdditionalData),
  writeJson(integratedPath, integratedData),
]);

console.log(`중심 후보 ${integratedData.countsBySpotRole.hub_spot}건`);
console.log(`일반 탐색 ${integratedData.countsBySpotRole.general_spot}건`);
console.log(`지원 장소 ${integratedData.countsBySpotRole.support}건`);
console.log(`통합 ${integratedData.count}건: ${integratedPath}`);
