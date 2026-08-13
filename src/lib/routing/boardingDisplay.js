/**
 * 첫 승차 구간의 사용자용 시간 표시값을 만든다.
 * API 재호출 사이에는 elapsedSeconds만 증가시켜 로컬 카운트다운한다.
 */
export function firstBoardingTiming(legs = [], elapsedSeconds = 0) {
  const waitIndex = legs.findIndex((leg) => leg.mode === 'wait');
  if (waitIndex < 0) return null;

  const wait = legs[waitIndex];
  const accessWalkSeconds = legs
    .slice(0, waitIndex)
    .filter((leg) => leg.mode === 'walk')
    .reduce((sum, leg) => sum + (leg.seconds ?? 0), 0);
  const elapsed = Math.max(0, Number(elapsedSeconds) || 0);
  const busArrivalSeconds = Math.max(0, accessWalkSeconds + wait.seconds - elapsed);
  const remainingWalkSeconds = Math.max(0, accessWalkSeconds - elapsed);

  return {
    source: wait.source,
    accessWalkSeconds,
    busArrivalSeconds,
    stationWaitSeconds: Math.max(0, busArrivalSeconds - remainingWalkSeconds),
  };
}
