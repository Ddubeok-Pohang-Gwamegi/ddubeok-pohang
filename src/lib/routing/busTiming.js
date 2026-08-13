/**
 * 버스 시간 계산: 승차 소요시간 추정과 "이 버스를 실제로 탈 수 있는가" 판정.
 *
 * 이 파일이 이 앱의 핵심이다.
 *
 * 기존 길찾기의 가장 큰 거짓말은 "정류장까지 20분 걸리는데 3분 뒤 오는 버스를 타라"는 것이다.
 * 배차간격이 짧은 도시에서는 다음 차가 곧 오니까 큰 문제가 아니지만, 포항처럼 배차가
 * 20~60분인 곳에서는 20분을 통째로 날리게 된다.
 *
 * evaluateBoarding이 이걸 구조적으로 막는다. 어떤 선호도 설정으로도 못 타는 버스가
 * 추천될 수 없다. 가중치 조절의 결과가 아니라 불가능성이다.
 */

import {
  BOARD_BUFFER_SECONDS,
  BUS_CRUISE_KMH,
  BUS_DWELL_SECONDS,
  BUS_RURAL_KMH,
  BUS_SPEED_KMH_BY_ROUTE_TYPE,
  DEFAULT_HEADWAY_MINUTES,
  MAX_EXPECTED_WAIT_MINUTES,
  RURAL_SPACING_THRESHOLD_METERS,
} from './config.js';

/** "0530" → 자정 기준 초. 파싱 실패 시 null. */
export function parseServiceTime(value) {
  const text = String(value ?? '').trim();
  if (!/^\d{3,4}$/.test(text)) return null;
  const padded = text.padStart(4, '0');
  const hours = Number(padded.slice(0, 2));
  const minutes = Number(padded.slice(2, 4));
  if (hours > 29 || minutes > 59) return null;
  return hours * 3600 + minutes * 60;
}

/**
 * 승차 소요시간 추정.
 *
 * ⚠️ TAGO에는 차내 소요시간이 없다. 이 값은 추정이며 UI에서 항상 "예상"으로 표시해야 한다.
 *
 *   소요초 = 거리 / 속도 + 정류장수 × 정차시간
 *
 * @param {object} params
 * @param {number} params.meters 구간 거리
 * @param {number} params.stopCount 지나는 정류장 수
 * @param {number} params.meanSpacingMeters 평균 정류장 간격 (도심/시외 판별용)
 * @param {string} [params.routeType] 노선 유형 (보정값 조회 키)
 * @param {object} [params.calibration] routeType별 실측 속도 { [routeType]: {speedKmh, sampleCount} }
 */
export function estimateRideSeconds({
  meters,
  stopCount,
  meanSpacingMeters = 0,
  routeType = '',
  calibration = null,
}) {
  if (!Number.isFinite(meters) || meters < 0) {
    return { seconds: 0, speedKmh: BUS_CRUISE_KMH, source: 'default' };
  }

  const calibrated = calibration?.[routeType];
  let speedKmh;
  let source;

  if (calibrated && calibrated.sampleCount >= 5 && Number.isFinite(calibrated.speedKmh)) {
    speedKmh = calibrated.speedKmh;
    source = 'calibrated';
  } else {
    const typeSpeed = BUS_SPEED_KMH_BY_ROUTE_TYPE[routeType] ?? BUS_CRUISE_KMH;
    speedKmh = meanSpacingMeters >= RURAL_SPACING_THRESHOLD_METERS
      ? Math.max(typeSpeed, BUS_RURAL_KMH)
      : typeSpeed;
    source = 'default';
  }

  const driveSeconds = meters / ((speedKmh * 1000) / 3600);
  const dwellSeconds = Math.max(0, stopCount - 1) * BUS_DWELL_SECONDS;

  return { seconds: Math.round(driveSeconds + dwellSeconds), speedKmh, source };
}

/**
 * 실시간 도착정보에서 실제 버스 속도를 역산한다.
 *
 * TAGO의 도착정보는 arrivalSeconds(몇 초 뒤 도착)와 remainingStops(몇 정거장 전에 있는지)를
 * 함께 준다. 그 구간의 거리는 그래프의 cumMeters로 알 수 있으므로 속도가 나온다.
 *
 * 즉 사용자가 검색할 때마다 우리 추정 모델이 조용히 정확해진다.
 *
 * @returns {{speedKmh, routeType}|null} 신뢰할 수 없는 샘플이면 null
 */
export function calibrationSampleFromArrival({ pattern, seq, arrival, routeType = '' }) {
  const remaining = arrival?.remainingStops;
  const arrivalSeconds = arrival?.arrivalSeconds;

  if (!Number.isFinite(remaining) || remaining < 1) return null;
  if (!Number.isFinite(arrivalSeconds) || arrivalSeconds <= 0) return null;
  if (!pattern?.cumMeters || seq - remaining < 0) return null;

  const meters = pattern.cumMeters[seq] - pattern.cumMeters[seq - remaining];
  if (!Number.isFinite(meters) || meters <= 0) return null;

  // 도착시간에서 정차시간을 빼면 순수 주행시간이 남는다.
  const driveSeconds = arrivalSeconds - remaining * BUS_DWELL_SECONDS;
  if (driveSeconds < 30) return null;

  const speedKmh = (meters / driveSeconds) * 3.6;
  // 상식 범위를 벗어나면 데이터가 이상한 것이다. 버린다.
  if (speedKmh < 5 || speedKmh > 70) return null;

  return { speedKmh, routeType };
}

/** 지수이동평균으로 보정값을 누적한다. 급격한 이상치에 흔들리지 않게. */
export function foldCalibration(previous, sample, { alpha = 0.25 } = {}) {
  if (!sample) return previous ?? null;
  if (!previous || !Number.isFinite(previous.speedKmh)) {
    return { speedKmh: sample.speedKmh, sampleCount: 1 };
  }
  return {
    speedKmh: previous.speedKmh * (1 - alpha) + sample.speedKmh * alpha,
    sampleCount: previous.sampleCount + 1,
  };
}

/**
 * 다음 출발 시각들을 예측한다.
 *
 * 실시간 도착정보가 있으면 그걸 쓰고, 없거나 부족하면 배차간격으로 이어서 투영한다.
 * 투영된 값은 confidence를 낮춰 UI가 "예상"임을 표시할 수 있게 한다.
 *
 * @param {number} nowSeconds 자정 기준 현재 시각(초)
 * @param {object} route
 * @param {Array}  [route.arrivals] 이 정류장·이 노선의 실시간 도착정보
 * @param {number} [route.intervalMinutes] 배차간격
 * @param {string} [route.firstBusTime] "0530"
 * @param {string} [route.lastBusTime]  "2230"
 * @param {number} [route.realtimeBaseSeconds] 도착 API를 조회한 시각. 승차 정류장 도착시각과 다르다.
 * @param {number} [count] 예측할 개수
 */
export function nextDepartures(nowSeconds, route, count = 3) {
  const {
    arrivals = null,
    intervalMinutes = null,
    firstBusTime = '',
    lastBusTime = '',
    realtimeBaseSeconds = nowSeconds,
  } = route ?? {};

  const headwaySeconds = (Number.isFinite(intervalMinutes) && intervalMinutes > 0
    ? intervalMinutes
    : DEFAULT_HEADWAY_MINUTES) * 60;
  const headwayKnown = Number.isFinite(intervalMinutes) && intervalMinutes > 0;

  const firstSeconds = parseServiceTime(firstBusTime);
  const lastSeconds = parseServiceTime(lastBusTime);

  // 운행 시간대를 벗어났으면 출발 자체가 없다.
  if (firstSeconds !== null && lastSeconds !== null) {
    const outsideService = lastSeconds > firstSeconds
      ? nowSeconds < firstSeconds || nowSeconds > lastSeconds
      : nowSeconds < firstSeconds && nowSeconds > lastSeconds; // 자정을 넘기는 노선
    if (outsideService) {
      return { departures: [], closed: true, firstSeconds, lastSeconds };
    }
  }

  const departures = [];

  // 1) 실시간 도착정보를 시간순으로 사용한다. 가장 신뢰도가 높다.
  const realtime = (arrivals ?? [])
    .map((arrival) => arrival.arrivalSeconds)
    .filter((seconds) => Number.isFinite(seconds) && seconds >= 0)
    .sort((a, b) => a - b);

  realtime.forEach((offset) => {
    if (departures.length < count) {
      departures.push({
        etaSeconds: realtimeBaseSeconds + offset,
        source: 'realtime',
        confidence: 'high',
      });
    }
  });

  // 2) 부족한 만큼은 배차간격으로 이어서 투영한다.
  //    마지막으로 아는 차 이후로 headway마다 온다고 가정한다.
  const expectedWaitSeconds = Math.min(headwaySeconds / 2, MAX_EXPECTED_WAIT_MINUTES * 60);
  let cursor = departures.length > 0
    ? departures[departures.length - 1].etaSeconds
    : nowSeconds - headwaySeconds + expectedWaitSeconds;
  const projectedSource = departures.length > 0 ? 'headway-after-realtime' : 'headway';
  // 배차간격조차 모르면 신뢰도를 최하로 떨어뜨린다.
  const projectedConfidence = headwayKnown ? 'medium' : 'low';

  while (departures.length < count) {
    cursor += headwaySeconds;
    if (lastSeconds !== null && cursor > lastSeconds) break;
    departures.push({
      etaSeconds: cursor,
      source: projectedSource,
      confidence: projectedConfidence,
    });
  }

  return { departures, closed: false, firstSeconds, lastSeconds };
}

/**
 * 정류장에 도착한 시각을 기준으로 실제로 탈 수 있는 버스를 고른다.
 *
 * ★ 실패사례 1의 해결책 ★
 *
 * 정류장 도착 시각 + 여유버퍼 이후에 오는 첫 차만 후보다.
 * 그보다 이른 차들은 missedCount로 세어 UI가 "3분 뒤 차는 못 탑니다"라고 말할 수 있게 한다.
 *
 * @param {object} params
 * @param {number} params.arriveAtStopSeconds 걸어서 정류장에 도착하는 시각(초)
 * @param {Array}  params.departures nextDepartures의 결과
 * @param {number} [params.bufferSeconds]
 * @returns {{feasible, boardSeconds, waitSeconds, missedCount, source, confidence}}
 */
export function evaluateBoarding({
  arriveAtStopSeconds,
  departures,
  bufferSeconds = BOARD_BUFFER_SECONDS,
}) {
  const earliestBoardable = arriveAtStopSeconds + bufferSeconds;

  let missedCount = 0;
  for (const departure of departures ?? []) {
    if (departure.etaSeconds >= earliestBoardable) {
      return {
        feasible: true,
        boardSeconds: departure.etaSeconds,
        waitSeconds: Math.max(0, departure.etaSeconds - arriveAtStopSeconds),
        missedCount,
        source: departure.source,
        // 놓친 차가 있으면 그만큼 예측이 불확실하다.
        confidence: missedCount > 0 && departure.source !== 'realtime'
          ? 'low'
          : departure.confidence,
      };
    }
    missedCount += 1;
  }

  return {
    feasible: false,
    boardSeconds: null,
    waitSeconds: null,
    missedCount,
    source: 'none',
    confidence: 'low',
  };
}
