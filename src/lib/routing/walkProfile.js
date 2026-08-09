/**
 * 걷는 속도 프로필.
 *
 * 사람마다 걷는 속도가 다르고, 그 차이가 "이 버스를 탈 수 있는가"를 뒤집는다.
 * 15분 거리를 빠른 사람은 12분에 가고 느린 사람은 18분에 간다.
 *
 * GPS 실측은 절대 자동 적용하지 않는다. 제안만 하고 선택은 사용자가 한다.
 */

import { WALK_PROFILES } from './geo.js';

export const WALK_PROFILE_LABELS = {
  slow: { label: '느림', kmh: 3.3, description: '천천히 걸어요' },
  normal: { label: '보통', kmh: 4.0, description: '일반적인 속도예요' },
  fast: { label: '빠름', kmh: 4.8, description: '걸음이 빠른 편이에요' },
};

/** 실측값을 신뢰하기 위한 최소 표본. 이보다 적으면 GPS 오차가 그대로 반영된다. */
const MIN_MEASURED_SAMPLES = 3;

/**
 * 실제로 쓸 걷는 속도(m/분)를 결정한다.
 *
 * @param {object} params
 * @param {string} [params.profileKey] 'slow' | 'normal' | 'fast'
 * @param {number} [params.measuredMetersPerMinute] GPS 실측값
 * @param {number} [params.measuredSampleCount]
 * @param {boolean} [params.useMeasured] 사용자가 실측값 사용을 켰는지
 */
export function resolveWalkSpeed({
  profileKey = 'normal',
  measuredMetersPerMinute = null,
  measuredSampleCount = 0,
  useMeasured = false,
} = {}) {
  if (
    useMeasured
    && Number.isFinite(measuredMetersPerMinute)
    && measuredMetersPerMinute > 20
    && measuredMetersPerMinute < 150
    && measuredSampleCount >= MIN_MEASURED_SAMPLES
  ) {
    return measuredMetersPerMinute;
  }
  return WALK_PROFILES[profileKey] ?? WALK_PROFILES.normal;
}

/**
 * 실측 속도가 현재 프로필과 크게 다르면 변경을 제안한다.
 * "측정된 걷는 속도가 82m/분이에요. '빠름'으로 바꿀까요?"
 *
 * @returns {{profileKey, label, deltaPercent, measuredKmh}|null} 제안할 게 없으면 null
 */
export function suggestProfileFromMeasured(metersPerMinute, currentProfileKey = 'normal') {
  if (!Number.isFinite(metersPerMinute) || metersPerMinute <= 20 || metersPerMinute >= 150) {
    return null;
  }

  // 실측값에 가장 가까운 프로필을 찾는다.
  const best = Object.entries(WALK_PROFILES).reduce((closest, [key, speed]) => {
    const distance = Math.abs(speed - metersPerMinute);
    return distance < closest.distance ? { key, speed, distance } : closest;
  }, { key: 'normal', speed: WALK_PROFILES.normal, distance: Infinity });

  if (best.key === currentProfileKey) return null;

  const current = WALK_PROFILES[currentProfileKey] ?? WALK_PROFILES.normal;
  const deltaPercent = Math.round(((metersPerMinute - current) / current) * 100);

  // 차이가 미미하면 굳이 귀찮게 하지 않는다.
  if (Math.abs(deltaPercent) < 10) return null;

  return {
    profileKey: best.key,
    label: WALK_PROFILE_LABELS[best.key].label,
    deltaPercent,
    measuredKmh: Math.round((metersPerMinute * 60) / 100) / 10,
  };
}
