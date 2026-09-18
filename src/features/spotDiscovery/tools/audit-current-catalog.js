import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { auditSpotCatalog } from '../domain/catalog-audit.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '../../../..');
const defaultCatalogPath = path.join(
  repositoryRoot,
  'public/data/pohang-tour-spots.json',
);
const sourcePath = path.resolve(process.argv[2] ?? defaultCatalogPath);
const format = process.argv.includes('--json') ? 'json' : 'markdown';
const payload = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
const spots = Array.isArray(payload) ? payload : payload.spots;
const audit = auditSpotCatalog(spots);

function sortedEntries(counter) {
  return Object.entries(counter).sort((left, right) => right[1] - left[1]);
}

function tableRows(counter) {
  return sortedEntries(counter).map(([name, count]) => `| ${name} | ${count} |`).join('\n');
}

function nearbyDuplicateRows(pairs) {
  if (pairs.length === 0) return '없음';
  return pairs.slice(0, 30).map((pair) => (
    `| ${pair.leftName} | ${pair.rightName} | ${pair.distanceM.toFixed(1)}m | ${pair.nameSimilarity.toFixed(2)} |`
  )).join('\n');
}

function denseRows(spotsToPrint) {
  if (spotsToPrint.length === 0) return '없음';
  return spotsToPrint.map((spot) => (
    `| ${spot.name} | ${spot.neighborsWithin50M} |`
  )).join('\n');
}

function markdownReport() {
  return `# 포항 스팟 카탈로그 자동 감사 결과

- 원본: \`${path.relative(repositoryRoot, sourcePath)}\`
- 생성 시각: ${audit.generatedAt}
- 총 스팟: ${audit.totalSpots}
- 유효 좌표: ${audit.validCoordinateCount}
- 잘못된 좌표: ${audit.invalidCoordinates.length}
- 포항 검토 경계 밖 좌표: ${audit.outsideReviewBounds.length}

## 데이터 누락

| 필드 | 누락 수 |
|---|---:|
${tableRows(audit.missing)}

## 용도 분포

| usage | 수 |
|---|---:|
${tableRows(audit.counters.usage)}

## 표시 카테고리 분포

| categoryLabel | 수 |
|---|---:|
${tableRows(audit.counters.categoryLabel)}

## 권장 초기 인증 반경 분포

| 반경 | 수 |
|---|---:|
${tableRows(audit.counters.recommendedRadiusM)}

## 중복 검사

- 중복 ID 그룹: ${audit.duplicates.exactId.length}
- 정규화 명칭 중복 그룹: ${audit.duplicates.exactNormalizedName.length}
- 완전히 같은 좌표 그룹: ${audit.duplicates.exactCoordinate.length}
- 150m 이내 유사 명칭 후보: ${audit.duplicates.possibleNearbyName.length}
- 50m 이내 모든 근접 쌍: ${audit.density.closePairCount}

### 가까운 유사 명칭 검토 후보

| 스팟 A | 스팟 B | 거리 | 명칭 유사도 |
|---|---|---:|---:|
${nearbyDuplicateRows(audit.duplicates.possibleNearbyName)}

### 50m 이내 이웃이 많은 스팟

| 스팟 | 50m 이내 이웃 수 |
|---|---:|
${denseRows(audit.density.densestSpots)}
`;
}

if (format === 'json') {
  console.log(JSON.stringify(audit, null, 2));
} else {
  console.log(markdownReport());
}
