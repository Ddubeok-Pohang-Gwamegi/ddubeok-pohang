/**
 * 요금 계산.
 *
 * 이 파일의 숫자는 전부 config.js에서 온다. 여기에 요율을 직접 쓰지 말 것.
 */

import { BUS_FARE, TAXI_FARE, TAXI_DETOUR_FACTOR, TAXI_SPEED_KMH } from './config.js';
import { haversineMeters } from './geo.js';

/**
 * 버스 요금. 무료환승 정책을 반영한다.
 *
 * @param {number} busLegCount 버스 승차 횟수
 * @param {number[]} transferGapsSeconds 각 환승의 하차~승차 간격(초)
 * @param {object} [options]
 * @param {string[]} [options.transferRouteNumbers] 환승 후 탑승 노선 번호
 * @param {string[]} [options.transferRouteTypes] 환승 후 탑승 노선 유형
 */
export function busFare(busLegCount, transferGapsSeconds = [], {
  transferRouteNumbers = [],
  transferRouteTypes = [],
} = {}) {
  if (busLegCount <= 0) return 0;

  const windowSeconds = BUS_FARE.freeTransferWindowMinutes * 60;
  let freeTransfersLeft = BUS_FARE.freeTransferCount;
  let paidRides = 1; // 첫 승차는 항상 유료

  for (let i = 1; i < busLegCount; i += 1) {
    const gap = transferGapsSeconds[i - 1];
    const routeNumber = String(transferRouteNumbers[i - 1] ?? '').trim();
    const routeType = String(transferRouteTypes[i - 1] ?? '').trim();
    const transferWindowSeconds = routeType === '마을버스'
      ? BUS_FARE.villageTransferWindowMinutes * 60
      : BUS_FARE.extendedTransferRoutes.includes(routeNumber)
        ? BUS_FARE.extendedTransferWindowMinutes * 60
        : windowSeconds;
    const withinWindow = Number.isFinite(gap) && gap <= transferWindowSeconds;
    if (withinWindow && freeTransfersLeft > 0) {
      freeTransfersLeft -= 1;
    } else {
      paidRides += 1;
    }
  }

  return paidRides * BUS_FARE.adultCardKrw;
}

function isNightTime(date) {
  const hour = date.getHours();
  return hour >= TAXI_FARE.nightStartHour || hour < TAXI_FARE.nightEndHour;
}

/**
 * 택시 요금.
 *
 * @param {number} meters 주행 거리
 * @param {object} [options]
 * @param {number} [options.seconds] 주행 시간. 저속 구간 시간요금 근사에 쓴다.
 * @param {Date}   [options.at] 승차 시각. 심야할증 판정용.
 */
export function taxiFare(meters, { seconds = null, at = new Date() } = {}) {
  if (!Number.isFinite(meters) || meters <= 0) return 0;

  let fare = TAXI_FARE.baseKrw;

  const extraMeters = meters - TAXI_FARE.baseMeters;
  if (extraMeters > 0) {
    fare += Math.floor(extraMeters / TAXI_FARE.perMeters) * TAXI_FARE.perStepKrw;
  }

  // 시간요금은 저속 주행분에만 붙는다. 정확한 계산은 실주행 데이터가 필요하므로,
  // 거리요금 기준 예상시간을 초과한 만큼만 근사한다.
  if (Number.isFinite(seconds) && seconds > 0) {
    const expectedSeconds = (meters / ((TAXI_SPEED_KMH * 1000) / 3600));
    const slowSeconds = seconds - expectedSeconds;
    if (slowSeconds > 0) {
      fare += Math.floor(slowSeconds / TAXI_FARE.idleSecondsPerStep) * TAXI_FARE.perStepKrw;
    }
  }

  if (isNightTime(at)) {
    fare = Math.round((fare * (1 + TAXI_FARE.nightSurchargeRate)) / 100) * 100;
  }

  return fare;
}

/**
 * 두 지점 간 택시 이동 추정.
 * @returns {{meters:number, seconds:number, fareKrw:number}}
 */
export function taxiEstimate(from, to, { at = new Date() } = {}) {
  const straight = haversineMeters(from, to);
  if (!Number.isFinite(straight)) return { meters: 0, seconds: 0, fareKrw: 0 };

  const meters = Math.round(straight * TAXI_DETOUR_FACTOR);
  const seconds = Math.round(meters / ((TAXI_SPEED_KMH * 1000) / 3600));
  return { meters, seconds, fareKrw: taxiFare(meters, { at }) };
}
