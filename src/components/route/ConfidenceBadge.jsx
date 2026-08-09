import { CONFIDENCE_META } from '../../lib/routeFormat';
import './route.css';

/** 경로 신뢰도 표시. 추정치를 확정처럼 보여주지 않기 위한 최소한의 정직함 장치. */
function ConfidenceBadge({ confidence }) {
  const meta = CONFIDENCE_META[confidence] ?? CONFIDENCE_META.medium;
  return (
    <span className={`confidence-badge confidence-${confidence ?? 'medium'}`} title={`확신도 ${meta.label}`}>
      <span aria-hidden="true">{meta.mark}</span> 확신도 {meta.label}
    </span>
  );
}

export default ConfidenceBadge;
