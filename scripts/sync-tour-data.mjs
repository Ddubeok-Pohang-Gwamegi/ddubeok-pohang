import { copyFile, mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getTourSpotDetail, getTourSpots } from '../server/tour-api.mjs';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const outputDirectory = path.resolve(scriptDirectory, '../public/data');
const listOutput = path.join(outputDirectory, 'pohang-tour-spots.json');
const detailOutput = path.join(outputDirectory, 'pohang-tour-spot-details.json');

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results;
}

async function replaceAfterSuccess(target, value) {
  const temporary = `${target}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await copyFile(temporary, target);
  await unlink(temporary);
}

console.log('포항 관광 콘텐츠 목록을 수집합니다.');
const liveList = await getTourSpots();

const detailSpots = liveList.spots.filter((spot) => spot.detailAvailable && /^\d+$/.test(spot.contentId));
console.log(`상세정보 ${detailSpots.length}건을 수집합니다.`);
const detailResults = await mapWithConcurrency(detailSpots, 5, async (spot, index) => {
  console.log(`[${index + 1}/${detailSpots.length}] ${spot.name}`);
  return getTourSpotDetail(spot.contentId);
});

const generatedAt = new Date().toISOString();
const fallbackList = {
  ...liveList,
  source: 'fallback',
  generatedAt,
};
const fallbackDetails = {
  source: 'fallback',
  provider: '한국관광공사 KorService2',
  generatedAt,
  details: Object.fromEntries(
    detailResults.map((result) => [result.spot.contentId, { ...result.spot, sourceMode: 'fallback' }]),
  ),
};

await mkdir(outputDirectory, { recursive: true });
await Promise.all([
  replaceAfterSuccess(listOutput, fallbackList),
  replaceAfterSuccess(detailOutput, fallbackDetails),
]);

console.log(`완료: 통합 목록 ${fallbackList.spots.length}건, 상세 ${detailResults.length}건`);
console.log(`목록 fallback: ${listOutput}`);
console.log(`상세 fallback: ${detailOutput}`);
