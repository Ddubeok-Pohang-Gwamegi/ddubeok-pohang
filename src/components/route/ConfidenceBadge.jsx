import './route.css';

/** 내부 확신도 대신 사용자가 이해할 수 있는 버스 도착정보의 근거를 표시한다. */
function ConfidenceBadge({ legs = [] }) {
  const waitLegs = legs.filter((leg) => leg.mode === 'wait');
  if (waitLegs.length === 0) return null;

  const allRealtime = waitLegs.every((leg) => leg.source === 'realtime');
  const label = allRealtime ? '실시간 도착 반영' : '배차 기준 예상';
  const title = allRealtime
    ? '버스 도착 예정시간에 실시간 정보를 반영했습니다.'
    : '실시간 도착정보가 없는 구간은 배차간격을 기준으로 계산한 예상 시간입니다.';

  return (
    <span className={`confidence-badge ${allRealtime ? 'confidence-high' : 'confidence-medium'}`} title={title}>
      <span aria-hidden="true">{allRealtime ? '●' : '◐'}</span> {label}
    </span>
  );
}

export default ConfidenceBadge;
