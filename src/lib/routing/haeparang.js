import { haversineMeters, interpolatePath } from './geo.js';

const SAMPLE_INTERVAL_METERS = 25;
const MATCH_RADIUS_METERS = 30;
const GRID_DEGREES = 0.0005;

function isValidPoint(point) {
  return point && Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng));
}

function normalizePath(coordinates = []) {
  return coordinates
    .filter((point) => Array.isArray(point) && point.length >= 2)
    .map(([lat, lng]) => ({ lat: Number(lat), lng: Number(lng) }))
    .filter(isValidPoint);
}

function samplePath(points, intervalMeters = SAMPLE_INTERVAL_METERS) {
  if (points.length < 2) return points;
  return points.flatMap((point, index) => (
    index === points.length - 1
      ? []
      : interpolatePath(point, points[index + 1], intervalMeters).slice(0, -1)
  )).concat(points.at(-1));
}

function gridKey(point) {
  return `${Math.floor(point.lat / GRID_DEGREES)}:${Math.floor(point.lng / GRID_DEGREES)}`;
}

function buildTrailGrid(trailCoordinates) {
  const grid = new Map();
  const tracks = Array.isArray(trailCoordinates?.[0]?.[0])
    ? trailCoordinates
    : [trailCoordinates];
  const samples = tracks.flatMap((track) => samplePath(normalizePath(track)));
  for (const point of samples) {
    const key = gridKey(point);
    const bucket = grid.get(key) ?? [];
    bucket.push(point);
    grid.set(key, bucket);
  }
  return grid;
}

function isNearTrail(point, trailGrid) {
  const latCell = Math.floor(point.lat / GRID_DEGREES);
  const lngCell = Math.floor(point.lng / GRID_DEGREES);
  for (let latOffset = -1; latOffset <= 1; latOffset += 1) {
    for (let lngOffset = -1; lngOffset <= 1; lngOffset += 1) {
      const bucket = trailGrid.get(`${latCell + latOffset}:${lngCell + lngOffset}`) ?? [];
      if (bucket.some((trailPoint) => haversineMeters(point, trailPoint) <= MATCH_RADIUS_METERS)) {
        return true;
      }
    }
  }
  return false;
}

/** GPX의 track/route 좌표를 [lat, lng] 배열로 변환한다. */
export function parseGpxCoordinates(xml) {
  const points = [];
  const pointPattern = /<(?:trkpt|rtept)\b([^>]*)>/gi;
  let match;
  while ((match = pointPattern.exec(String(xml ?? ''))) !== null) {
    const attributes = match[1];
    const latMatch = /\blat\s*=\s*["']([^"']+)["']/i.exec(attributes);
    const lngMatch = /\b(?:lon|lng)\s*=\s*["']([^"']+)["']/i.exec(attributes);
    const lat = Number(latMatch?.[1]);
    const lng = Number(lngMatch?.[1]);
    if (Number.isFinite(lat) && Number.isFinite(lng)) points.push([lat, lng]);
  }
  return points;
}

/** 도보선 표본 중 공식 해파랑길 30m 안에 있는 표본의 비율을 반환한다. */
export function calculateHaeparangOverlapRatio(walkingCoordinates, trailCoordinates) {
  const walkingSamples = samplePath(normalizePath(walkingCoordinates));
  if (walkingSamples.length === 0) return 0;
  const trailGrid = buildTrailGrid(trailCoordinates);
  if (trailGrid.size === 0) return 0;
  const matched = walkingSamples.filter((point) => isNearTrail(point, trailGrid)).length;
  return matched / walkingSamples.length;
}

export function walkingGeometryKey(from, to, coordinates = []) {
  const pointKey = (point) => `${Number(point?.lat).toFixed(5)}:${Number(point?.lng).toFixed(5)}`;
  const geometry = coordinates
    .filter((point) => Array.isArray(point) && point.length >= 2)
    .map(([lat, lng]) => `${Number(lat).toFixed(5)}:${Number(lng).toFixed(5)}`)
    .join('|');
  let hash = 2166136261;
  for (let index = 0; index < geometry.length; index += 1) {
    hash ^= geometry.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `${pointKey(from)}>${pointKey(to)}>${(hash >>> 0).toString(36)}`;
}

export function createCombinedScenicScoreResolver(baseResolver, overlapScores = {}) {
  return (from, to, coordinates = []) => Math.max(
    Number(baseResolver?.(from, to, coordinates)) || 0,
    Number(overlapScores[walkingGeometryKey(from, to, coordinates)]) || 0,
  );
}

export const HAEPAARANG_CONSTANTS = {
  SAMPLE_INTERVAL_METERS,
  MATCH_RADIUS_METERS,
  GRID_DEGREES,
};
