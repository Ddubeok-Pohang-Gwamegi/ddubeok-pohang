/**
 * 공식 관광 데이터에 표시된 자연·레저·문화 자원과 보행 구간의 근접도를
 * 측정한다. 이 값은 "예쁘다"를 사람이 매긴 점수가 아니라, 데이터에 등록된
 * 자원과 실제 보행선이 겹치는 정도를 0~1로 정규화한 지표다.
 */

import { haversineMeters, interpolatePath } from './geo.js';

const FEATURE_CATEGORIES = new Set([
  '자연관광',
  '레저스포츠',
  '레포츠',
  '문화관광',
  '역사관광',
]);
const FEATURE_RADIUS_METERS = 250;
const SCORE_CAP = 4;
const GRID_DEGREES = 0.005;

function validPoint(point) {
  return point && Number.isFinite(Number(point.lat)) && Number.isFinite(Number(point.lng));
}

/**
 * @param {Array} spots 한국관광공사 관광 스팟 데이터
 * @returns {(from: object, to: object, coordinates?: Array) => number}
 */
export function createScenicScoreResolver(spots = []) {
  const features = spots.filter((spot) => (
    validPoint(spot)
    && FEATURE_CATEGORIES.has(spot.categoryLabel ?? spot.category)
  ));
  const featureGrid = new Map();
  const gridKey = (lat, lng) => `${Math.floor(lat / GRID_DEGREES)}:${Math.floor(lng / GRID_DEGREES)}`;
  features.forEach((feature) => {
    const key = gridKey(Number(feature.lat), Number(feature.lng));
    const bucket = featureGrid.get(key) ?? [];
    bucket.push(feature);
    featureGrid.set(key, bucket);
  });

  return (from, to, coordinates = []) => {
    if (features.length === 0 || !validPoint(from) || !validPoint(to)) return 0;
    const path = coordinates
      .filter((point) => Array.isArray(point) && point.length >= 2)
      .map(([lat, lng]) => ({ lat: Number(lat), lng: Number(lng) }))
      .filter(validPoint);
    const samples = path.length >= 2
      ? path.flatMap((point, index) => (
        index === path.length - 1
          ? []
          : interpolatePath(point, path[index + 1], 100)
      ))
      : interpolatePath(from, to, 100);
    if (samples.length === 0) return 0;

    const covered = new Set();
    samples.forEach((sample) => {
      const latCell = Math.floor(sample.lat / GRID_DEGREES);
      const lngCell = Math.floor(sample.lng / GRID_DEGREES);
      for (let latOffset = -1; latOffset <= 1; latOffset += 1) {
        for (let lngOffset = -1; lngOffset <= 1; lngOffset += 1) {
          const nearby = featureGrid.get(`${latCell + latOffset}:${lngCell + lngOffset}`) ?? [];
          nearby.forEach((feature) => {
            if (haversineMeters(sample, feature) <= FEATURE_RADIUS_METERS) covered.add(feature);
          });
        }
      }
    });
    return Math.min(1, covered.size / SCORE_CAP);
  };
}

export const SCENERY_CONSTANTS = {
  FEATURE_RADIUS_METERS,
  GRID_DEGREES,
  SCORE_CAP,
  FEATURE_CATEGORIES,
};
