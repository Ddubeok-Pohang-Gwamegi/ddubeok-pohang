import { haversineDistanceMeters, isCoordinate } from './geo-distance.js';

const POHANG_REVIEW_BOUNDS = Object.freeze({
  minLatitude: 35.7,
  maxLatitude: 36.5,
  minLongitude: 128.9,
  maxLongitude: 129.8,
});

function nonEmpty(value) {
  return value != null && String(value).trim() !== '';
}

export function normalizeSpotName(name) {
  return String(name ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase('ko-KR')
    .replace(/\([^)]*\)|\[[^\]]*\]/g, '')
    .replace(/[^0-9a-z가-힣]/g, '');
}

function levenshteinDistance(left, right) {
  if (left === right) return 0;
  if (left.length === 0) return right.length;
  if (right.length === 0) return left.length;

  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      const substitutionCost = left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1;
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + substitutionCost,
      );
    }
    previous = current;
  }
  return previous[right.length];
}

export function spotNameSimilarity(nameA, nameB) {
  const left = normalizeSpotName(nameA);
  const right = normalizeSpotName(nameB);
  if (!left || !right) return 0;
  if (left === right) return 1;
  if (Math.min(left.length, right.length) >= 4 && (left.includes(right) || right.includes(left))) {
    return Math.min(left.length, right.length) / Math.max(left.length, right.length);
  }
  return 1 - levenshteinDistance(left, right) / Math.max(left.length, right.length);
}

export function recommendedVisitRadiusM(spot) {
  const usage = String(spot?.usage ?? '');
  const category = String(spot?.categoryLabel ?? spot?.subcategory ?? spot?.category ?? '');

  if (usage === 'food') return 40;
  if (usage === 'lodging') return 50;
  if (usage === 'shopping' || usage === 'commercial_facility') return 50;
  if (usage === 'transport_hub') return 100;
  if (usage === 'leisure_facility') return 100;
  if (category.includes('자연')) return 150;
  if (category.includes('체험')) return 120;
  if (category.includes('레포츠') || category.includes('레저')) return 100;
  if (category.includes('문화') || category.includes('역사')) return 80;
  return 80;
}

function increment(counter, value) {
  const key = nonEmpty(value) ? String(value) : '(missing)';
  counter[key] = (counter[key] ?? 0) + 1;
}

function duplicateGroups(spots, keyForSpot) {
  const groups = new Map();
  for (const spot of spots) {
    const key = keyForSpot(spot);
    if (!key) continue;
    const group = groups.get(key) ?? [];
    group.push({ id: String(spot.id), name: spot.name });
    groups.set(key, group);
  }
  return [...groups.entries()]
    .filter(([, entries]) => entries.length > 1)
    .map(([key, entries]) => ({ key, entries }));
}

function validCoordinateSpot(spot) {
  return {
    latitude: Number(spot?.latitude ?? spot?.lat),
    longitude: Number(spot?.longitude ?? spot?.lng),
  };
}

function withinReviewBounds(point) {
  return (
    point.latitude >= POHANG_REVIEW_BOUNDS.minLatitude
    && point.latitude <= POHANG_REVIEW_BOUNDS.maxLatitude
    && point.longitude >= POHANG_REVIEW_BOUNDS.minLongitude
    && point.longitude <= POHANG_REVIEW_BOUNDS.maxLongitude
  );
}

export function auditSpotCatalog(spots, {
  possibleDuplicateDistanceM = 150,
  possibleDuplicateNameSimilarity = 0.72,
  denseNeighborDistanceM = 50,
} = {}) {
  const rows = Array.isArray(spots) ? spots : [];
  const counters = {
    usage: {},
    categoryLabel: {},
    district: {},
    spotRole: {},
    sourceApi: {},
    recommendedRadiusM: {},
  };
  const missing = { address: 0, image: 0, description: 0, accessDesc: 0 };
  const invalidCoordinates = [];
  const outsideReviewBounds = [];
  const normalized = [];
  const perSpot = [];

  for (const spot of rows) {
    increment(counters.usage, spot.usage);
    increment(counters.categoryLabel, spot.categoryLabel);
    increment(counters.district, spot.district);
    increment(counters.spotRole, spot.spotRole);
    increment(counters.sourceApi, spot.sourceApi);
    const radius = recommendedVisitRadiusM(spot);
    increment(counters.recommendedRadiusM, radius);

    for (const field of Object.keys(missing)) {
      if (!nonEmpty(spot[field])) missing[field] += 1;
    }

    const point = validCoordinateSpot(spot);
    const flags = [];
    if (!isCoordinate(point)) {
      invalidCoordinates.push({ id: String(spot.id), name: spot.name });
      flags.push('INVALID_COORDINATE');
    } else {
      normalized.push({ ...spot, ...point });
      if (!withinReviewBounds(point)) {
        outsideReviewBounds.push({ id: String(spot.id), name: spot.name, ...point });
        flags.push('OUTSIDE_REVIEW_BOUNDS');
      }
    }
    if (!nonEmpty(spot.address)) flags.push('MISSING_ADDRESS');
    if (!nonEmpty(spot.image)) flags.push('MISSING_IMAGE');
    if (spot.usage === 'lodging') flags.push('REVIEW_LODGING_ELIGIBILITY');

    perSpot.push({
      id: String(spot.id),
      name: spot.name,
      usage: spot.usage,
      categoryLabel: spot.categoryLabel,
      district: spot.district,
      recommendedVisitRadiusM: radius,
      proposedVisitEligible: isCoordinate(point) && withinReviewBounds(point),
      flags,
    });
  }

  const exactIdDuplicates = duplicateGroups(rows, (spot) => String(spot.id ?? ''));
  const exactNameDuplicates = duplicateGroups(rows, (spot) => normalizeSpotName(spot.name));
  const exactCoordinateDuplicates = duplicateGroups(normalized, (spot) => (
    `${spot.latitude.toFixed(7)},${spot.longitude.toFixed(7)}`
  ));
  const proximityPairs = [];
  const possibleDuplicatePairs = [];
  const neighborCounts = new Map(normalized.map((spot) => [String(spot.id), 0]));

  for (let leftIndex = 0; leftIndex < normalized.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < normalized.length; rightIndex += 1) {
      const left = normalized[leftIndex];
      const right = normalized[rightIndex];
      const distanceM = haversineDistanceMeters(left, right);
      if (distanceM <= denseNeighborDistanceM) {
        neighborCounts.set(String(left.id), neighborCounts.get(String(left.id)) + 1);
        neighborCounts.set(String(right.id), neighborCounts.get(String(right.id)) + 1);
        proximityPairs.push({
          leftId: String(left.id),
          leftName: left.name,
          rightId: String(right.id),
          rightName: right.name,
          distanceM,
        });
      }

      if (distanceM <= possibleDuplicateDistanceM) {
        const nameSimilarity = spotNameSimilarity(left.name, right.name);
        if (nameSimilarity >= possibleDuplicateNameSimilarity) {
          possibleDuplicatePairs.push({
            leftId: String(left.id),
            leftName: left.name,
            rightId: String(right.id),
            rightName: right.name,
            distanceM,
            nameSimilarity,
          });
        }
      }
    }
  }

  const densestSpots = normalized
    .map((spot) => ({
      id: String(spot.id),
      name: spot.name,
      neighborsWithin50M: neighborCounts.get(String(spot.id)),
    }))
    .filter((spot) => spot.neighborsWithin50M > 0)
    .sort((left, right) => right.neighborsWithin50M - left.neighborsWithin50M)
    .slice(0, 20);

  const latitudes = normalized.map((spot) => spot.latitude);
  const longitudes = normalized.map((spot) => spot.longitude);

  return {
    generatedAt: new Date().toISOString(),
    totalSpots: rows.length,
    validCoordinateCount: normalized.length,
    coordinateBounds: normalized.length === 0 ? null : {
      minLatitude: Math.min(...latitudes),
      maxLatitude: Math.max(...latitudes),
      minLongitude: Math.min(...longitudes),
      maxLongitude: Math.max(...longitudes),
    },
    invalidCoordinates,
    outsideReviewBounds,
    missing,
    counters,
    duplicates: {
      exactId: exactIdDuplicates,
      exactNormalizedName: exactNameDuplicates,
      exactCoordinate: exactCoordinateDuplicates,
      possibleNearbyName: possibleDuplicatePairs.sort((a, b) => a.distanceM - b.distanceM),
    },
    density: {
      distanceM: denseNeighborDistanceM,
      closePairCount: proximityPairs.length,
      densestSpots,
    },
    perSpot,
  };
}
