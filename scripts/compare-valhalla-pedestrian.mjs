#!/usr/bin/env node
/**
 * 공개 Valhalla 데모를 보행망 검증의 비교군으로만 사용한다.
 * 서비스 런타임에서는 절대 호출하지 않는다. 낮은 빈도(기본 3초)와 로컬 결과 캐시를 지킨다.
 *
 * 사용: node scripts/compare-valhalla-pedestrian.mjs --limit=10
 */

import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const REPORT_PATH = resolve('scripts/out/pohang-pedestrian-coverage-permissive.json');
const CACHE_PATH = resolve('scripts/out/valhalla-pedestrian-comparison.json');
const BASE_URL = 'https://valhalla1.openstreetmap.de/route';
const CLIENT_ID = 'ddubeok-pohang-validation';

function option(name, fallback) {
  const raw = process.argv.find((value) => value.startsWith(`--${name}=`));
  const value = raw ? Number(raw.slice(name.length + 3)) : fallback;
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

function flag(name) {
  return process.argv.includes(`--${name}`);
}

function sleep(milliseconds) {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, milliseconds));
}

function sampleKey(sample) {
  return [sample.spotLat, sample.spotLng, sample.stopLat, sample.stopLng]
    .map((value) => Number(value).toFixed(6))
    .join(':');
}

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error?.code === 'ENOENT') return fallback;
    throw error;
  }
}

async function fetchValhalla(sample, includeShape) {
  const request = {
    locations: [
      { lat: sample.spotLat, lon: sample.spotLng },
      { lat: sample.stopLat, lon: sample.stopLng },
    ],
    costing: 'pedestrian',
    units: 'kilometers',
  };
  const url = `${BASE_URL}?json=${encodeURIComponent(JSON.stringify(request))}`;
  const response = await fetch(url, {
    headers: { 'X-Client-Id': CLIENT_ID },
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const payload = await response.json();
  const summary = payload?.trip?.summary;
  if (!summary || !Number.isFinite(summary.length)) throw new Error(payload?.error ?? 'route summary missing');
  const shape = payload?.trip?.legs?.flatMap((leg) => {
    if (Array.isArray(leg.shape?.coordinates)) return leg.shape.coordinates;
    return typeof leg.shape === 'string' ? decodePolyline6(leg.shape) : [];
  }) ?? [];
  if (includeShape && shape.length < 2) throw new Error('route shape missing');
  return {
    status: payload.trip.status_message ?? 'ok',
    routeMeters: Math.round(summary.length * 1000),
    seconds: Math.round(summary.time),
    hasHighway: Boolean(summary.has_highway),
    hasTimeRestrictions: Boolean(summary.has_time_restrictions),
    ...(includeShape ? { shape } : {}),
  };
}

function decodePolyline6(encoded) {
  const coordinates = [];
  let index = 0;
  let latitude = 0;
  let longitude = 0;
  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte;
    do {
      byte = encoded.charCodeAt(index) - 63;
      index += 1;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    latitude += (result & 1) ? ~(result >> 1) : (result >> 1);
    shift = 0;
    result = 0;
    do {
      byte = encoded.charCodeAt(index) - 63;
      index += 1;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < encoded.length);
    longitude += (result & 1) ? ~(result >> 1) : (result >> 1);
    coordinates.push([longitude / 1e6, latitude / 1e6]);
  }
  return coordinates;
}

function metersBetween([lonA, latA], [lonB, latB]) {
  const latScale = 111_320;
  const lonScale = latScale * Math.cos(((latA + latB) / 2) * Math.PI / 180);
  return Math.hypot((lonA - lonB) * lonScale, (latA - latB) * latScale);
}

function pointToSegmentMeters(point, start, end) {
  const latitude = (point[1] + start[1] + end[1]) / 3;
  const lonScale = 111_320 * Math.cos(latitude * Math.PI / 180);
  const latScale = 111_320;
  const px = point[0] * lonScale;
  const py = point[1] * latScale;
  const ax = start[0] * lonScale;
  const ay = start[1] * latScale;
  const bx = end[0] * lonScale;
  const by = end[1] * latScale;
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return metersBetween(point, start);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function distanceToPolylineMeters(point, line) {
  let closest = Infinity;
  for (let index = 1; index < line.length; index += 1) {
    closest = Math.min(closest, pointToSegmentMeters(point, line[index - 1], line[index]));
  }
  return closest;
}

function percentile(values, fraction) {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.round((sorted.length - 1) * fraction)];
}

function lineDifference(localPath, externalPath) {
  if (!Array.isArray(localPath) || localPath.length < 2 || !Array.isArray(externalPath) || externalPath.length < 2) return null;
  const localToExternal = localPath.map((point) => distanceToPolylineMeters(point, externalPath));
  const externalToLocal = externalPath.map((point) => distanceToPolylineMeters(point, localPath));
  return {
    localToExternalP50Meters: Math.round(percentile(localToExternal, 0.5)),
    externalToLocalP50Meters: Math.round(percentile(externalToLocal, 0.5)),
    symmetricMaxMeters: Math.round(Math.max(...localToExternal, ...externalToLocal)),
  };
}

const limit = option('limit', 10);
const delayMs = option('delay-ms', 3000);
const includeShape = flag('include-shape');
const source = await readJson(REPORT_PATH, null);
if (!source?.routeAudit?.externalValidationSample?.routes) {
  throw new Error('먼저 validate-pedestrian-coverage.py --mode permissive를 실행해야 합니다.');
}

const cache = await readJson(CACHE_PATH, { version: 1, samples: {} });
const samples = source.routeAudit.externalValidationSample.routes;
const pending = samples.filter((sample) => {
  const cached = cache.samples[sampleKey(sample)];
  // 실패 응답은 완료가 아니다. 다음 저빈도 실행에서만 다시 시도한다.
  return !cached?.external || (includeShape && !cached.external.shape);
}).slice(0, limit);

for (let index = 0; index < pending.length; index += 1) {
  const sample = pending[index];
  const key = sampleKey(sample);
  try {
    const external = await fetchValhalla(sample, includeShape);
    cache.samples[key] = {
      sample,
      external,
      localVsExternalMeters: sample.routeMeters - external.routeMeters,
      localVsExternalRatio: Number((sample.routeMeters / external.routeMeters).toFixed(3)),
      ...(includeShape ? { lineDifference: lineDifference(sample.localPathCoordinates, external.shape) } : {}),
      checkedAt: new Date().toISOString(),
    };
    console.log(`✓ ${sample.spot} → ${sample.stop}: local ${sample.routeMeters}m / Valhalla ${external.routeMeters}m`);
  } catch (error) {
    // 일시적인 공개 서버/네트워크 실패가 기존의 성공 검증값을 지우면 안 된다.
    const previous = cache.samples[key];
    cache.samples[key] = previous?.external ? {
      ...previous,
      latestShapeFetchError: error instanceof Error ? error.message : String(error),
      latestShapeFetchAttemptAt: new Date().toISOString(),
    } : {
      sample,
      external: null,
      error: error instanceof Error ? error.message : String(error),
      checkedAt: new Date().toISOString(),
    };
    console.log(`✗ ${sample.spot} → ${sample.stop}: ${cache.samples[key].error}`);
  }
  await writeFile(CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`, 'utf8');
  if (index < pending.length - 1) await sleep(delayMs);
}

const completed = samples
  .map((sample) => cache.samples[sampleKey(sample)])
  .filter((entry) => entry?.external);
const resolvedCurrentSamples = samples.filter((sample) => {
  const external = cache.samples[sampleKey(sample)]?.external;
  return external && (!includeShape || external.shape);
});
const differences = completed
  .map((entry) => ({
    spot: entry.sample.spot,
    stop: entry.sample.stop,
    localMeters: entry.sample.routeMeters,
    valhallaMeters: entry.external.routeMeters,
    differenceMeters: entry.localVsExternalMeters,
    ratio: entry.localVsExternalRatio,
  }))
  .sort((left, right) => Math.abs(right.differenceMeters) - Math.abs(left.differenceMeters));

cache.summary = {
  selectedSampleCount: samples.length,
  comparedCount: completed.length,
  pendingCount: samples.length - resolvedCurrentSamples.length,
  largestAbsoluteDifferences: differences.slice(0, 20),
  lineShapeComparedCount: completed.filter((entry) => entry.lineDifference).length,
  note: 'Valhalla is an OSM-based comparison group, not a ground-truth oracle. Inspect large differences for snapping, disconnected topology, excluded road classes, access tags, or OSM data differences.',
};
await writeFile(CACHE_PATH, `${JSON.stringify(cache, null, 2)}\n`, 'utf8');
console.log(JSON.stringify(cache.summary, null, 2));
