import { Footprints, Bus, Car, Clock, MapPin } from 'lucide-react';
import { formatDuration, formatKrw } from '../../lib/routeFormat';
import { firstBoardingTiming } from '../../lib/routing/boardingDisplay';
import './route.css';

function formatRemaining(seconds) {
  if (seconds <= 30) return '곧 도착';
  return `${Math.max(1, Math.ceil(seconds / 60))}분`;
}

/**
 * 경로 구간 세로 타임라인.
 *
 * MapView의 `.timeline` CSS는 재사용하지 않는다 — 편집모드(드래그 정렬, 삭제)와
 * 엉켜 있어서 여기서 필요 없는 상태·핸들러까지 끌려온다 (plan.md 참고).
 */
function RouteLegList({ legs, origin, destination, realtimeElapsedSeconds = 0 }) {
  const firstTiming = firstBoardingTiming(legs, realtimeElapsedSeconds);
  const firstWaitIndex = legs.findIndex((leg) => leg.mode === 'wait');

  return (
    <ol className="route-leg-list">
      {origin && (
        <li className="route-leg route-leg-point route-leg-origin">
          <span className="route-leg-icon"><MapPin size={18} /></span>
          <div className="route-leg-body">
            <span className="route-leg-kicker">출발</span>
            <p><strong>{origin.name}</strong></p>
          </div>
        </li>
      )}
      {legs.map((leg, index) => {
        const isFirstWait = index === firstWaitIndex;
        return (
        <li key={index} className={`route-leg route-leg-${leg.mode}`}>
          {leg.mode === 'walk' && (
            <>
              <span className="route-leg-icon"><Footprints size={18} /></span>
              <div className="route-leg-body">
                <p>
                  도보 {formatDuration(leg.seconds)} · {Math.round(leg.meters)}m
                  {leg.scenicScore > 0.55 && <span className="scenic-tag"> 🌿 경치 좋은 길</span>}
                </p>
                {leg.label && <span className="route-leg-sub">{leg.label}</span>}
              </div>
            </>
          )}
          {leg.mode === 'wait' && (
            <>
              <span className="route-leg-icon"><Clock size={18} /></span>
              <div className="route-leg-body">
                <p>
                  {isFirstWait && firstTiming?.source === 'realtime'
                    ? `버스 도착까지 ${formatRemaining(firstTiming.busArrivalSeconds)}`
                    : `${leg.stop?.name}에서 ${formatDuration(leg.seconds)} 대기`}
                  <span className="route-leg-sub-inline">
                    {' '}({leg.source === 'realtime' ? '실시간' : '배차 기준'})
                  </span>
                </p>
                {isFirstWait && firstTiming?.source === 'realtime' && (
                  <span className="route-leg-sub route-leg-wait-breakdown">
                    도보 {formatRemaining(firstTiming.accessWalkSeconds)} · 정류장 도착 후{' '}
                    {formatRemaining(firstTiming.stationWaitSeconds)} 대기
                  </span>
                )}
                {leg.missedCount > 0 && (
                  <span className="route-leg-warning">
                    ⚠️ {leg.missedCount}대는 걸어서 도착하면 이미 떠난 뒤예요 — 다음 차를 기준으로 안내해요
                  </span>
                )}
              </div>
            </>
          )}
          {leg.mode === 'bus' && (
            <>
              <span className="route-leg-icon route-leg-icon-bus"><Bus size={18} /></span>
              <div className="route-leg-body">
                <p>
                  <strong>{leg.routeNumber}번</strong> {leg.boardStop?.name} → {leg.alightStop?.name}
                </p>
                <span className="route-leg-sub">
                  {leg.stopCount}개 정류장 · {formatDuration(leg.seconds)}
                  {leg.speedSource !== 'calibrated' && ' (예상)'}
                </span>
              </div>
            </>
          )}
          {leg.mode === 'taxi' && (
            <>
              <span className="route-leg-icon route-leg-icon-taxi"><Car size={18} /></span>
              <div className="route-leg-body">
                <p>
                  택시 {formatDuration(leg.seconds)} · {(leg.meters / 1000).toFixed(1)}km
                </p>
                <span className="route-leg-sub">{formatKrw(leg.fareKrw)}</span>
              </div>
            </>
          )}
        </li>
        );
      })}
      {destination && (
        <li className="route-leg route-leg-point route-leg-destination">
          <span className="route-leg-icon"><MapPin size={18} /></span>
          <div className="route-leg-body">
            <span className="route-leg-kicker">도착</span>
            <p><strong>{destination.name}</strong></p>
          </div>
        </li>
      )}
    </ol>
  );
}

export default RouteLegList;
