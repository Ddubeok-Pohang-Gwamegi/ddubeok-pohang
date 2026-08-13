/**
 * 기존 정적 그래프에서 방향 전환 경계의 종점 공유를 복구한다.
 * 새 그래프 생성은 split-patterns.mjs가 원본 order를 사용해 같은 규칙을 처리한다.
 */

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { haversineMeters } from '../src/lib/routing/geo.js';

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const graphPath = path.resolve(scriptDirectory, '../public/data/pohang-transit-graph.json');
const MAX_TERMINAL_TRANSITION_METERS = 1500;

const raw = JSON.parse(await readFile(graphPath, 'utf8'));
const stopPoint = (index) => {
  const tuple = raw.stops[index];
  return tuple ? { lat: tuple[3], lng: tuple[4] } : null;
};

let repaired = 0;

raw.routes.forEach((route, routeIndex) => {
  if (route.patterns?.length !== 2) return;
  const [outbound, inbound] = route.patterns;
  if (!outbound?.routable || !inbound?.routable) return;
  if (outbound.confidence !== 'high' || inbound.confidence !== 'high') return;
  if (outbound.direction === inbound.direction) return;

  const previousStopIndex = outbound.stopIdx.at(-1);
  const boundaryStopIndex = inbound.stopIdx[0];
  if (previousStopIndex === boundaryStopIndex) return;

  const previous = stopPoint(previousStopIndex);
  const boundary = stopPoint(boundaryStopIndex);
  if (!previous || !boundary) return;

  const transitionMeters = Math.round(haversineMeters(previous, boundary));
  if (!Number.isFinite(transitionMeters) || transitionMeters > MAX_TERMINAL_TRANSITION_METERS) return;

  outbound.stopIdx.push(boundaryStopIndex);
  outbound.cumMeters.push((outbound.cumMeters.at(-1) ?? 0) + transitionMeters);

  const sequence = outbound.stopIdx.length - 1;
  const reverseEntries = raw.stopRoutes[String(boundaryStopIndex)] ?? [];
  if (!reverseEntries.some(([r, p, s]) => r === routeIndex && p === 0 && s === sequence)) {
    reverseEntries.push([routeIndex, 0, sequence]);
    raw.stopRoutes[String(boundaryStopIndex)] = reverseEntries;
  }

  repaired += 1;
});

raw.stats = {
  ...(raw.stats ?? {}),
  terminalBoundaryRepairs: (raw.stats?.terminalBoundaryRepairs ?? 0) + repaired,
};
raw.repairedAt = new Date().toISOString();

await writeFile(graphPath, `${JSON.stringify(raw, null, 2)}\n`, 'utf8');
console.log(`방향 전환 종점 경계 ${repaired}개를 복구했습니다.`);

export { MAX_TERMINAL_TRANSITION_METERS };
