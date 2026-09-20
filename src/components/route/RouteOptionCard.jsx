import { AlertTriangle, Bus, Car, ChevronRight, Clock3, Footprints, Lightbulb } from 'lucide-react';
import ConfidenceBadge from './ConfidenceBadge';
import FarePill from './FarePill';
import { formatClock, formatDuration } from '../../lib/routeFormat';
import { firstBoardingTiming } from '../../lib/routing/boardingDisplay';
import './route.css';

const MODE_LABEL = { walk: '도보', wait: '대기', bus: '버스', taxi: '택시' };
const remainingMinutes = (seconds) => Math.max(0, Math.ceil(seconds / 60));
const MODE_ICON = { walk: Footprints, wait: Clock3, bus: Bus, taxi: Car };
const LABEL_CLASS = {
  추천: 'is-recommended',
  '가장 빠름': 'is-fastest',
  '가장 저렴': 'is-cheapest',
  '도보 최소': 'is-low-walk',
};

/**
 * 실제 이동수단 순서와 시간 비율을 한 묶음으로 보여준다.
 */
function JourneySummary({ legs }) {
  const totalSeconds = legs.reduce((sum, leg) => sum + (leg.seconds || 0), 0);
  if (totalSeconds <= 0) return null;

  return (
    <div className="route-card-journey" aria-label="이동 순서">
      <div className="mode-strip" aria-hidden="true">
        {legs.filter((leg) => leg.seconds > 0).map((leg, index) => (
          <span
            key={index}
            className={`mode-strip-seg mode-strip-${leg.mode}`}
            style={{ flex: leg.seconds }}
            title={`${MODE_LABEL[leg.mode]} ${formatDuration(leg.seconds)}`}
          />
        ))}
      </div>
      <div className="route-card-steps">
        {legs.filter((leg) => leg.seconds > 0).map((leg, index) => {
          const Icon = MODE_ICON[leg.mode] ?? Footprints;
          const label = leg.mode === 'bus'
            ? `${leg.routeNumber ? `${leg.routeNumber}번` : '버스'} ${formatDuration(leg.seconds)}`
            : `${MODE_LABEL[leg.mode]} ${formatDuration(leg.seconds)}`;
          return (
            <span key={`${leg.mode}-${index}`} className={`route-card-step route-card-step-${leg.mode}`}>
              {index > 0 && <ChevronRight size={12} className="route-card-step-arrow" aria-hidden="true" />}
              <Icon size={14} aria-hidden="true" />
              {label}
            </span>
          );
        })}
      </div>
    </div>
  );
}

function RouteOptionCard({ card, onClick }) {
  const boardingTiming = firstBoardingTiming(card.legs);
  return (
    <article className="route-option-card">
      {card.labels.length > 0 && (
        <div className="route-card-labels">
          {card.labels.map((label) => (
            <span key={label} className={`route-card-label ${LABEL_CLASS[label] ?? ''}`}>{label}</span>
          ))}
        </div>
      )}

      <div className="route-card-headline">
        <span className="route-card-duration">{formatDuration(card.totalSeconds)}</span>
        <span className="route-card-arrive">{formatClock(card.arriveAt)} 도착</span>
        <FarePill krw={card.fareKrw} />
      </div>

      <JourneySummary legs={card.legs} />

      <div className="route-card-meta">
        <span>도보 {Math.round(card.walkMeters)}m</span>
        <ConfidenceBadge legs={card.legs} />
      </div>

      {boardingTiming?.source === 'realtime' && (
        <div className="route-card-boarding-time">
          버스 {remainingMinutes(boardingTiming.busArrivalSeconds)}분 남음 · 도보{' '}
          {remainingMinutes(boardingTiming.accessWalkSeconds)}분 · 도착 후{' '}
          {remainingMinutes(boardingTiming.stationWaitSeconds)}분 대기
        </div>
      )}

      {card.walkLimitFallback ? (
        <div className="route-card-note note-warning">
          <AlertTriangle size={14} aria-hidden="true" />
          설정 안에서 가능한 경로가 없어, 가장 적게 걷는 버스 경로예요
        </div>
      ) : card.exceedsWalkLimit && (
        <div className="route-card-note note-warning">
          <AlertTriangle size={14} aria-hidden="true" />
          설정한 걷기 한도를 넘는 구간이 있어요
        </div>
      )}
      {!card.walkLimitFallback && !card.exceedsWalkLimit && card.taxiAdvantage && (
        <div className="route-card-note note-taxi">
          <Lightbulb size={14} aria-hidden="true" />
          {card.taxiAdvantage.extraKrw.toLocaleString('ko-KR')}원 추가 시 택시로 {card.taxiAdvantage.savedMinutes}분 절약
        </div>
      )}
      <button type="button" className="route-card-open" onClick={onClick}>
        경로 상세 보기 <ChevronRight size={16} aria-hidden="true" />
      </button>
    </article>
  );
}

export default RouteOptionCard;
