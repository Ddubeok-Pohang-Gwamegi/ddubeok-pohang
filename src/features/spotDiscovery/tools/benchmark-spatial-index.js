import fs from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

import { recommendedVisitRadiusM } from '../domain/catalog-audit.js';
import { haversineDistanceMeters } from '../domain/geo-distance.js';
import { createSpotSpatialIndex } from '../domain/spot-spatial-index.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, '../../../..');
const catalog = JSON.parse(fs.readFileSync(
  path.join(repositoryRoot, 'public/data/pohang-tour-spots.json'),
  'utf8',
)).spots.map((spot) => ({
  ...spot,
  latitude: spot.lat,
  longitude: spot.lng,
  visitEligible: true,
  isActive: true,
  visitRadiusM: recommendedVisitRadiusM(spot),
}));

const queryCount = Number.parseInt(process.argv[2] ?? '10000', 10);
if (!Number.isInteger(queryCount) || queryCount <= 0) {
  throw new TypeError('query count must be a positive integer');
}

const bounds = catalog.reduce((result, spot) => ({
  minLatitude: Math.min(result.minLatitude, spot.latitude),
  maxLatitude: Math.max(result.maxLatitude, spot.latitude),
  minLongitude: Math.min(result.minLongitude, spot.longitude),
  maxLongitude: Math.max(result.maxLongitude, spot.longitude),
}), {
  minLatitude: Infinity,
  maxLatitude: -Infinity,
  minLongitude: Infinity,
  maxLongitude: -Infinity,
});

let randomState = 0x5eed1234;
function random() {
  randomState = (1664525 * randomState + 1013904223) >>> 0;
  return randomState / 0x1_0000_0000;
}

const points = Array.from({ length: queryCount }, () => ({
  latitude: bounds.minLatitude + random() * (bounds.maxLatitude - bounds.minLatitude),
  longitude: bounds.minLongitude + random() * (bounds.maxLongitude - bounds.minLongitude),
}));
const index = createSpotSpatialIndex(catalog, { cellSizeM: 250 });

const fullStartedAt = performance.now();
let fullHitCount = 0;
for (const point of points) {
  fullHitCount += catalog.filter((spot) => (
    haversineDistanceMeters(point, spot) <= spot.visitRadiusM
  )).length;
}
const fullDurationMs = performance.now() - fullStartedAt;

const indexedStartedAt = performance.now();
let indexedHitCount = 0;
for (const point of points) indexedHitCount += index.queryPoint(point).length;
const indexedDurationMs = performance.now() - indexedStartedAt;

if (fullHitCount !== indexedHitCount) {
  throw new Error(`index mismatch: full=${fullHitCount}, indexed=${indexedHitCount}`);
}

console.log(JSON.stringify({
  spotCount: catalog.length,
  queryCount,
  hitCount: fullHitCount,
  fullScanMs: Number(fullDurationMs.toFixed(2)),
  spatialIndexMs: Number(indexedDurationMs.toFixed(2)),
  speedup: Number((fullDurationMs / indexedDurationMs).toFixed(2)),
  index: index.stats(),
}, null, 2));
