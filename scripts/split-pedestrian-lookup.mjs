/** 전체 보행 lookup을 위도·경도 격자 chunk로 나눈다. 런타임에서는 필요한 chunk만 지연 로드한다. */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const sourcePath = resolve(process.argv[2] ?? 'scripts/out/pedestrian-all-lookup.json');
const outputDir = resolve(process.argv[3] ?? 'scripts/out/pedestrian-chunks');
const GRID_DEGREES = 0.02;

function bucket(value) {
  return Math.floor(Number(value) / GRID_DEGREES);
}

function chunkId(lat, lng) {
  return `${bucket(lat)}_${bucket(lng)}`;
}

const lookup = JSON.parse(await readFile(sourcePath, 'utf8'));
const chunks = new Map();
for (const [from, to, meters, coordinates] of lookup.pairs ?? []) {
  const [lat] = from.split(':').map(Number);
  const [, lng] = from.split(':').map(Number);
  const id = chunkId(lat, lng);
  if (!chunks.has(id)) chunks.set(id, []);
  chunks.get(id).push([from, to, meters, coordinates]);
}

await mkdir(outputDir, { recursive: true });
const manifest = [];
for (const [id, pairs] of [...chunks.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  const payload = JSON.stringify({ version: lookup.version, mode: lookup.mode, pairs });
  const filename = `${id}.json`;
  await writeFile(resolve(outputDir, filename), payload, 'utf8');
  manifest.push({ id, filename, pairCount: pairs.length, bytes: Buffer.byteLength(payload) });
}
await writeFile(resolve(outputDir, 'manifest.json'), JSON.stringify({ version: 1, gridDegrees: GRID_DEGREES, chunks: manifest }), 'utf8');
console.log(JSON.stringify({ chunkCount: manifest.length, pairCount: lookup.pairs.length, outputDir }, null, 2));
