import { AlertTriangle, Lightbulb } from 'lucide-react';
import ConfidenceBadge from './ConfidenceBadge';
import FarePill from './FarePill';
import { formatClock, formatDuration } from '../../lib/routeFormat';
import './route.css';

const MODE_LABEL = { walk: '도보', wait: '대기', bus: '버스', taxi: '택시' };

/**
 * 시간 비율을 그대로 폭으로 옮긴 막대.
 * 어떤 문장보다 트레이드오프(도보냐 대기냐 버스냐 택시냐)를 빠르게 전달한다.
 */
function ModeStrip({ legs }) {
  const totalSeconds = legs.reduce((sum, leg) => sum + (leg.seconds || 0), 0);
  if (totalSeconds <= 0) return null;

  return (
    <div className="mode-strip" role="img" aria-label="구간별 소요시간 비율">
      {legs.filter((leg) => leg.seconds > 0).map((leg, index) => (
        <span
          key={index}
          className={`mode-strip-seg mode-strip-${leg.mode}`}
          style={{ flex: leg.seconds }}
          title={`${MODE_LABEL[leg.mode]} ${formatDuration(leg.seconds)}`}
        />
      ))}
    </div>
  );
}

function RouteOptionCard({ card, onClick }) {
  return (
    <button type="button" className="route-option-card" onClick={onClick}>
      {card.labels.length > 0 && (
        <div className="route-card-labels">
          {card.labels.map((label) => (
            <span key={label} className="route-card-label">{label}</span>
          ))}
        </div>
      )}

      <div className="route-card-headline">
        <span className="route-card-duration">{formatDuration(card.totalSeconds)}</span>
        <span className="route-card-arrive">{formatClock(card.arriveAt)} 도착</span>
        <FarePill krw={card.fareKrw} />
      </div>

      <ModeStrip legs={card.legs} />

      <div className="route-card-meta">
        <span>도보 {Math.round(card.walkMeters)}m</span>
        <ConfidenceBadge confidence={card.confidence} />
      </div>

      {card.taxiAdvantage && (
        <div className="route-card-note note-taxi">
          <Lightbulb size={14} aria-hidden="true" />
          버스 {card.taxiAdvantage.transitMinutes}분 vs 택시 {card.taxiAdvantage.taxiMinutes}분 —
          {' '}{card.taxiAdvantage.extraKrw.toLocaleString('ko-KR')}원 더 내고 {card.taxiAdvantage.savedMinutes}분 절약
        </div>
      )}
      {card.exceedsWalkLimit && (
        <div className="route-card-note note-warning">
          <AlertTriangle size={14} aria-hidden="true" />
          설정한 걷기 한도를 넘는 구간이 있어요
        </div>
      )}
    </button>
  );
}

export default RouteOptionCard;
