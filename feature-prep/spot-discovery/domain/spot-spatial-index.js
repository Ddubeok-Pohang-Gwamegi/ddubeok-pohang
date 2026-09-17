import {
  haversineDistanceMeters,
  isCoordinate,
  minimumDistanceToSegmentMeters,
} from './geo-distance.js';
import { normalizeSpotForDetection } from './candidate-detector.js';

const EARTH_RADIUS_M = 6_371_008.8;

function toRadians(degrees) {
  return (degrees * Math.PI) / 180;
}

function requirePositiveFinite(value, fieldName) {
  if (!Number.isFinite(value) || value <= 0) {
    throw new TypeError(`${fieldName} must be a positive finite number`);
  }
}

function cellKey(xIndex, yIndex) {
  return `${xIndex}:${yIndex}`;
}

export function createSpotSpatialIndex(
  spots,
  {
    cellSizeM = 250,
    maximumQueryCells = 10_000,
    policy = {},
  } = {},
) {
  requirePositiveFinite(cellSizeM, 'cellSizeM');
  requirePositiveFinite(maximumQueryCells, 'maximumQueryCells');

  const indexedSpots = [];
  for (const rawSpot of spots ?? []) {
    const normalized = normalizeSpotForDetection(rawSpot, policy);
    if (!normalized || !normalized.isActive || !normalized.visitEligible) continue;
    indexedSpots.push({ ...rawSpot, ...normalized });
  }

  const referenceLatitude = indexedSpots.length === 0
    ? 36
    : indexedSpots.reduce((sum, spot) => sum + spot.latitude, 0) / indexedSpots.length;
  const longitudeScale = Math.cos(toRadians(referenceLatitude)) * EARTH_RADIUS_M;
  const latitudeScale = EARTH_RADIUS_M;
  const cells = new Map();
  let maximumVisitRadiusM = 0;

  const project = (point) => ({
    x: toRadians(point.longitude) * longitudeScale,
    y: toRadians(point.latitude) * latitudeScale,
  });

  const indices = (projected) => ({
    x: Math.floor(projected.x / cellSizeM),
    y: Math.floor(projected.y / cellSizeM),
  });

  for (const spot of indexedSpots) {
    maximumVisitRadiusM = Math.max(maximumVisitRadiusM, spot.visitRadiusM);
    const index = indices(project(spot));
    const key = cellKey(index.x, index.y);
    const bucket = cells.get(key) ?? [];
    bucket.push(spot);
    cells.set(key, bucket);
  }

  const candidatesInBounds = (minX, minY, maxX, maxY) => {
    const minCell = indices({ x: minX, y: minY });
    const maxCell = indices({ x: maxX, y: maxY });
    const width = maxCell.x - minCell.x + 1;
    const height = maxCell.y - minCell.y + 1;
    if (width * height > maximumQueryCells) {
      throw new RangeError('spatial query exceeds maximumQueryCells');
    }

    const found = new Map();
    for (let x = minCell.x; x <= maxCell.x; x += 1) {
      for (let y = minCell.y; y <= maxCell.y; y += 1) {
        for (const spot of cells.get(cellKey(x, y)) ?? []) {
          found.set(spot.id, spot);
        }
      }
    }
    return [...found.values()];
  };

  const queryPoint = (point, { paddingM = 0 } = {}) => {
    if (!isCoordinate(point)) throw new TypeError('point must be a valid coordinate');
    if (!Number.isFinite(paddingM) || paddingM < 0) {
      throw new TypeError('paddingM must be a non-negative finite number');
    }
    const center = project(point);
    const reach = maximumVisitRadiusM + paddingM;
    return candidatesInBounds(
      center.x - reach,
      center.y - reach,
      center.x + reach,
      center.y + reach,
    ).filter((spot) => (
      haversineDistanceMeters(point, spot) <= spot.visitRadiusM + paddingM
    ));
  };

  const querySegment = (segmentStart, segmentEnd, { paddingM = 0 } = {}) => {
    if (!isCoordinate(segmentStart) || !isCoordinate(segmentEnd)) {
      throw new TypeError('segment endpoints must be valid coordinates');
    }
    if (!Number.isFinite(paddingM) || paddingM < 0) {
      throw new TypeError('paddingM must be a non-negative finite number');
    }
    const start = project(segmentStart);
    const end = project(segmentEnd);
    const reach = maximumVisitRadiusM + paddingM;
    return candidatesInBounds(
      Math.min(start.x, end.x) - reach,
      Math.min(start.y, end.y) - reach,
      Math.max(start.x, end.x) + reach,
      Math.max(start.y, end.y) + reach,
    ).filter((spot) => (
      minimumDistanceToSegmentMeters(spot, segmentStart, segmentEnd).distanceM
        <= spot.visitRadiusM + paddingM
    ));
  };

  const queryForSamples = (previousSample, currentSample) => {
    const found = new Map(queryPoint(currentSample).map((spot) => [spot.id, spot]));
    if (previousSample) {
      for (const spot of querySegment(previousSample, currentSample)) {
        found.set(spot.id, spot);
      }
    }
    return [...found.values()];
  };

  return {
    queryPoint,
    querySegment,
    queryForSamples,
    stats: () => ({
      sourceSpotCount: (spots ?? []).length,
      indexedSpotCount: indexedSpots.length,
      cellCount: cells.size,
      cellSizeM,
      maximumVisitRadiusM,
      referenceLatitude,
    }),
  };
}
