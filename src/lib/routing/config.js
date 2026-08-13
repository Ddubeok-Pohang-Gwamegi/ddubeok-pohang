/**
 * 라우팅 엔진의 모든 튜닝값.
 *
 * 여기 한 파일에 모아두는 이유: 요금·속도 상수는 현실과 어긋나면 추천이 통째로 틀리는데,
 * 코드 곳곳에 흩어져 있으면 검증할 수가 없다. 데모 전에 이 파일 하나만 리뷰하면 된다.
 *
 * ⚠️ VERIFY 표시가 붙은 값은 아직 실제 고시 요금으로 확인되지 않았다.
 */

// ---------------------------------------------------------------------------
// 요금
// ---------------------------------------------------------------------------

/**
 * ⚠️ VERIFY: 포항시 시내버스 요금.
 * 확인처: 포항시청 교통행정과 시내버스 요금 고시
 * 무료환승 정책(횟수·시간)도 함께 확인할 것. 환승 요금은 코스 비용에 직접 반영된다.
 */
export const BUS_FARE = {
  adultCardKrw: 1500,
  adultCashKrw: 1600,
  freeTransferWindowMinutes: 30,
  freeTransferCount: 1,
};

/**
 * ⚠️ VERIFY: 경상북도 중형택시 요금.
 * 확인처: 경상북도 택시운송사업 운임·요율 고시 (최근 개정됨)
 *
 * 이 값은 "택시가 이득" 카드의 근거이므로 특히 중요하다.
 * 요율이 틀리면 사용자에게 잘못된 금액을 약속하게 된다.
 */
export const TAXI_FARE = {
  baseKrw: 4800,
  baseMeters: 2000,
  perMeters: 132, // 이 거리마다
  perStepKrw: 100, // 이 금액이 추가된다
  idleSecondsPerStep: 34, // 저속·정차 시 시간요금 (시속 15km 미만)
  nightSurchargeRate: 0.2,
  nightStartHour: 23,
  nightEndHour: 4,
};

// ---------------------------------------------------------------------------
// 속도·시간 추정
// ---------------------------------------------------------------------------

/**
 * 버스 순항 속도(km/h).
 *
 * ⚠️ TAGO는 차내 소요시간도 시간표도 제공하지 않는다. 우리가 추정할 수밖에 없다.
 * 이 값은 scripts/probe-arrivals.mjs로 실측해 정하고, 런타임에는 실시간 도착정보의
 * remainingStops로 자가보정한다(busTiming.js 참고).
 *
 * 도심 22km/h는 정차·신호를 포함한 표정속도 기준이다.
 */
export const BUS_CRUISE_KMH = 28;

/** 노선 유형별 기본 주행 속도. 특정 노선 번호가 아니라 TAGO의 공통 유형을 사용한다. */
export const BUS_SPEED_KMH_BY_ROUTE_TYPE = {
  급행버스: 36,
  간선버스: 30,
  순환버스: 28,
  지선버스: 28,
  마을버스: 26,
};

/** 정류장 간격이 넓으면 시외 구간으로 보고 더 빠른 속도를 적용한다. */
export const BUS_RURAL_KMH = 38;
export const RURAL_SPACING_THRESHOLD_METERS = 600;

/** 정류장당 정차 시간(초). 승하차 + 재출발. */
export const BUS_DWELL_SECONDS = 12;

/** 실시간·정류장별 시간표가 없을 때 기대 대기시간의 상한. */
export const MAX_EXPECTED_WAIT_MINUTES = 20;

/** 배차간격을 모르는 노선의 가정값(분). 이 경우 confidence는 low로 표시한다. */
export const DEFAULT_HEADWAY_MINUTES = 30;

/**
 * 정류장에 도착한 뒤 버스를 탈 수 있다고 보기까지의 여유(초).
 *
 * 이 값이 이 앱의 핵심이다. 정류장에 "딱 맞춰" 도착하는 계획은 실제로는 놓치는 계획이다.
 * 도보 시간 추정에는 오차가 있고, 정류장을 찾는 데도 시간이 걸린다.
 */
export const BOARD_BUFFER_SECONDS = 60;

/** 택시 평균 속도(km/h)와 우회계수. 교통량은 반영하지 못한다. */
export const TAXI_SPEED_KMH = 32;
export const TAXI_DETOUR_FACTOR = 1.25;

// ---------------------------------------------------------------------------
// 탐색 범위
// ---------------------------------------------------------------------------

export const SEARCH_LIMITS = {
  /** 출발지·도착지 주변에서 고려할 정류장 수. */
  originStops: 8,
  destStops: 8,

  /** 정류장을 찾을 반경(m). */
  accessRadiusMeters: 900,

  /**
   * 하차 후 목적지까지 걸어도 되는 최대 거리(m).
   * 넉넉해야 "중간에 내려서 걷기"가 후보로 살아남는다.
   */
  egressRadiusMetersHard: 2500,

  /** 환승 시 걸어서 갈아탈 수 있는 최대 거리(m). */
  transferWalkMetersMax: 400,

  /** 환승 후보로 삼을 1차 승차의 최대 차내 시간(분). */
  maxTransferInVehicleMinutes: 40,

  /** 환승 중간 정류장 후보 수 상한. */
  transferStops: 60,

  /** 패턴 하나에서 남길 최대 후보 수. */
  plansPerPattern: 6,

  /**
   * 전체 평가 횟수 상한. 브라우저에서 멈추지 않게 하는 안전장치.
   * 하차 후보를 전수 스캔하므로 넉넉해야 한다 — 평가 1회는 haversine 한 번(약 0.1µs)이라
   * 5만 회여도 10ms 미만이다. 여기를 조이면 우회 노선의 하차 후보가 잘려나간다.
   */
  evalBudget: 50000,

  /** 최종 카드 수 상한. */
  maxCards: 6,
};

/** 이보다 오래 기다리면 "대기는 죽은 시간이 아니다" 제안을 붙인다(초). */
export const SLACK_THRESHOLD_SECONDS = 8 * 60;

/** 택시 브리지를 검토하기 시작하는 대기 시간(초). */
export const TAXI_BRIDGE_WAIT_THRESHOLD_SECONDS = 20 * 60;

// ---------------------------------------------------------------------------
// Pareto 근사 중복 제거
// ---------------------------------------------------------------------------

/**
 * 이 차이 이내면 "사실상 같은 경로"로 보고 하나만 남긴다.
 * 없으면 3분 차이 나는 비슷한 경로 6개가 카드를 다 차지한다.
 */
export const PARETO_EPSILON = {
  arrivalSeconds: 180,
  fareKrw: 500,
  walkSeconds: 180,
};
