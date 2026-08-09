import { WALK_PROFILES } from '../../lib/routing/geo.js';
import './route.css';

const OPTIONS = [
  { key: 'slow', label: '느림', hint: '3.3km/h' },
  { key: 'normal', label: '보통', hint: '4.0km/h' },
  { key: 'fast', label: '빠름', hint: '4.8km/h' },
];

/** 1km를 몇 분에 걷는지 사람이 이해할 수 있는 문장으로 보여준다. */
function minutesPerKm(walkSpeedKey) {
  const metersPerMinute = WALK_PROFILES[walkSpeedKey] ?? WALK_PROFILES.normal;
  return Math.round(1000 / metersPerMinute);
}

function WalkSpeedSetting({ value, onChange }) {
  return (
    <div className="walk-speed-setting">
      <div className="walk-speed-options">
        {OPTIONS.map((option) => (
          <button
            key={option.key}
            type="button"
            className={`walk-speed-option ${value === option.key ? 'active' : ''}`}
            onClick={() => onChange(option.key)}
          >
            <strong>{option.label}</strong>
            <span>{option.hint}</span>
          </button>
        ))}
      </div>
      <p className="walk-speed-hint">1km를 {minutesPerKm(value)}분에 걸어요</p>
    </div>
  );
}

export default WalkSpeedSetting;
