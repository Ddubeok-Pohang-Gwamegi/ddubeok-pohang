/**
 * 뚜벅이 접근성 등급 — plan.md Phase 6 "공짜 부산물".
 *
 * 관광지 하나가 대중교통만으로 얼마나 가기 쉬운지를 등급으로 요약한다.
 * 최근접 정류장까지의 도보 거리와, 그 주변에서 탈 수 있는 노선 중 가장 좋은 배차간격
 * 두 가지만 본다 — 둘 다 노선망 그래프에서 바로 구할 수 있는 값이라 추가 데이터가 필요 없다.
 *
 * | 등급        | 조건                                   | rating |
 * |-------------|----------------------------------------|--------|
 * | 뚜벅이 추천 | 최근접 정류장 ≤300m 그리고 배차 ≤20분  | 3      |
 * | 조건부 추천 | ≤600m 또는 배차 ≤40분                  | 2      |
 * | 택시 필요   | ≤1200m                                 | 1      |
 * | 비추천      | 1200m 내 정류장 없음                   | 0      |
 */

import { findStopsNear, getRoute, patternsThroughStop } from './graph.js';

const RADIUS_METERS = { recommend: 300, conditional: 600, taxiNeeded: 1200 };
const INTERVAL_MINUTES = { recommend: 20, conditional: 40 };

export const ACCESSIBILITY_LABELS = {
  3: '뚜벅이 추천',
  2: '조건부 추천',
  1: '택시 필요',
  0: '뚜벅이 비추천',
};

/**
 * @param {object} graph hydrateGraph 결과
 * @param {object} point {lat, lng, spotId?}
 * @returns {{rating:number, label:string, nearestStopMeters:number|null, bestIntervalMinutes:number|null}}
 */
export function computeAccessibility(graph, point, { searchLimit = 6 } = {}) {
  const stops = findStopsNear(graph, point, { radiusMeters: RADIUS_METERS.taxiNeeded, limit: searchLimit });

  if (stops.length === 0) {
    return { rating: 0, label: ACCESSIBILITY_LABELS[0], nearestStopMeters: null, bestIntervalMinutes: null };
  }

  const nearestStopMeters = stops[0].walkMeters;

  let bestIntervalMinutes = null;
  stops.forEach(({ stopIndex }) => {
    patternsThroughStop(graph, stopIndex).forEach(({ routeIndex }) => {
      const interval = getRoute(graph, routeIndex)?.intervalMinutes;
      if (!Number.isFinite(interval)) return;
      if (bestIntervalMinutes === null || interval < bestIntervalMinutes) bestIntervalMinutes = interval;
    });
  });

  const meetsRecommend = nearestStopMeters <= RADIUS_METERS.recommend
    && bestIntervalMinutes !== null && bestIntervalMinutes <= INTERVAL_MINUTES.recommend;
  if (meetsRecommend) {
    return { rating: 3, label: ACCESSIBILITY_LABELS[3], nearestStopMeters, bestIntervalMinutes };
  }

  const meetsConditional = nearestStopMeters <= RADIUS_METERS.conditional
    || (bestIntervalMinutes !== null && bestIntervalMinutes <= INTERVAL_MINUTES.conditional);
  if (meetsConditional) {
    return { rating: 2, label: ACCESSIBILITY_LABELS[2], nearestStopMeters, bestIntervalMinutes };
  }

  if (nearestStopMeters <= RADIUS_METERS.taxiNeeded) {
    return { rating: 1, label: ACCESSIBILITY_LABELS[1], nearestStopMeters, bestIntervalMinutes };
  }

  return { rating: 0, label: ACCESSIBILITY_LABELS[0], nearestStopMeters, bestIntervalMinutes };
}
