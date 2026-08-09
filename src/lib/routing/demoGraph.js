/**
 * 실제 노선망(`public/data/pohang-transit-graph.json`)이 아직 크롤링되지 않았을 때 쓰는 데모 노선망.
 *
 * 사용자가 지적한 문제 상황을 그대로 재현한다:
 *   R1 "시내순환" — 출발지 근처를 지나지만 크게 우회한다. 배차 12분.
 *   R2 "외곽선"   — 목적지 방면으로 곧장 가지만 배차가 45분이다.
 *
 * 목적지는 R1이 우회를 시작하기 직전 정류장에서 걸어갈 수 있는 곳에 둔다.
 * 그래야 "중간에 내려서 걷기"가 통승을 이긴다.
 *
 * scripts/try-route.mjs(터미널 데모)와 브라우저(RoutePlanner)가 이 모듈을 공유한다 —
 * 로직이 두 곳에 따로 존재하면 한쪽만 고치는 사고가 난다.
 */

import { haversineMeters } from './geo.js';
import { hydrateGraph } from './graph.js';

export function buildDemoGraph() {
  const stops = [];
  const add = (name, lat, lng) => {
    stops.push([`D${stops.length}`, name, `${stops.length}`, lat, lng]);
    return stops.length - 1;
  };

  // R1: 포항역 → 동쪽으로 → 남쪽 우회 → 다시 동쪽
  const r1 = [];
  r1.push(add('포항역', 36.0179, 129.3435));
  r1.push(add('대잠사거리', 36.0175, 129.3495));
  r1.push(add('시청앞', 36.0172, 129.3555));
  r1.push(add('상대동', 36.0168, 129.3615));
  r1.push(add('연일방면입구', 36.0165, 129.3665));
  // 남쪽 우회 구간 (여기가 함정이다)
  r1.push(add('형산강남단', 36.0025, 129.3672));
  r1.push(add('연일읍사무소', 35.9955, 129.3628));
  r1.push(add('유강리', 35.9948, 129.3705));
  r1.push(add('오천방면', 36.0015, 129.3768));
  r1.push(add('형산강북단', 36.0125, 129.3775));
  // 복귀 후 동진
  r1.push(add('죽도시장', 36.0333, 129.365));
  r1.push(add('영일대입구', 36.0525, 129.3785));

  // R2: 포항역 → 곧장 북동쪽 (배차가 길다)
  const r2 = [];
  r2.push(r1[0]); // 포항역 공유
  r2.push(add('중앙동', 36.0265, 129.3555));
  r2.push(r1[10]); // 죽도시장 공유
  r2.push(add('환호공원', 36.0625, 129.3835));

  const cumOf = (indices) => {
    const cum = [0];
    for (let i = 1; i < indices.length; i += 1) {
      const a = { lat: stops[indices[i - 1]][3], lng: stops[indices[i - 1]][4] };
      const b = { lat: stops[indices[i]][3], lng: stops[indices[i]][4] };
      cum.push(Math.round(cum[i - 1] + haversineMeters(a, b)));
    }
    return cum;
  };

  const routes = [
    {
      routeId: 'R1',
      routeNumber: '105',
      routeType: '일반버스',
      startStopName: '포항역',
      endStopName: '영일대입구',
      firstBusTime: '0530',
      lastBusTime: '2230',
      intervalMinutes: 12,
      patterns: [{ direction: 0, stopIdx: r1, cumMeters: cumOf(r1), confidence: 'high', routable: true }],
    },
    {
      routeId: 'R2',
      routeNumber: '900',
      routeType: '일반버스',
      startStopName: '포항역',
      endStopName: '환호공원',
      firstBusTime: '0600',
      lastBusTime: '2200',
      intervalMinutes: 45,
      patterns: [{ direction: 0, stopIdx: r2, cumMeters: cumOf(r2), confidence: 'high', routable: true }],
    },
  ];

  const stopRoutes = {};
  routes.forEach((route, routeIndex) => {
    route.patterns[0].stopIdx.forEach((stopIndex, seq) => {
      if (!stopRoutes[stopIndex]) stopRoutes[stopIndex] = [];
      stopRoutes[stopIndex].push([routeIndex, 0, seq]);
    });
  });

  return {
    raw: hydrateGraph({
      generatedAt: new Date().toISOString(),
      cityCode: '37010',
      stats: {},
      stops,
      routes,
      stopRoutes,
      spotStops: {},
    }),
    origin: { lat: 36.018, lng: 129.3425, name: '포항역' },
    // 죽도시장 근처지만 R1으로 가면 남쪽 우회를 통째로 타야 한다.
    destination: { lat: 36.0345, lng: 129.3625, name: '죽도시장 일대' },
  };
}
