import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { goBackOr } from '../lib/navigation';
import { ArrowLeft, Footprints, Clock, Sparkles, Check } from 'lucide-react';
import { defaultConditions } from '../lib/travelPreferences';
import PreferencesReady from '../components/PreferencesReady';
import { usePreferences } from '../state/PreferencesProvider';
import './ProfileSubPage.css';

function TravelStyleForm() {
  const navigate = useNavigate();
  const { preferences, courseConditions, saveTravelStyle, saving, storage } = usePreferences();
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [error, setError] = useState('');

  // 저장되어 있던 코스 조건 또는 전역 선호도를 기본값으로 로드
  const [form, setForm] = useState(() => {
    const saved = courseConditions ?? defaultConditions(preferences);
    return {
      duration: saved?.duration || '여유롭게 즐기기 (약 4~6시간)',
      walkingPreference:
        saved?.walkingPreference ||
        '적당히 걷기',
      taxiPreference: saved?.taxiPreference ?? (preferences.taxiMode === 'allowed'),
      atmosphere: saved?.atmosphere?.length
        ? saved.atmosphere
        : ['바다', '시장'],
    };
  });

  const atmosphereOptions = [
    { id: '바다', emoji: '🌊' },
    { id: '시장', emoji: '🦑' },
    { id: '야경', emoji: '✨' },
    { id: '골목', emoji: '🏘️' },
    { id: '힐링', emoji: '🍃' },
    { id: '사진', emoji: '📸' },
  ];

  const toggleAtmosphere = (val) => {
    setForm((prev) => {
      const exists = prev.atmosphere.includes(val);
      if (exists && prev.atmosphere.length === 1) {
        // 최소 1개는 유지
        return prev;
      }
      return {
        ...prev,
        atmosphere: exists
          ? prev.atmosphere.filter((v) => v !== val)
          : [...prev.atmosphere, val],
      };
    });
  };

  const handleSave = async () => {
    setError('');
    setSavedSuccess(false);
    try {
      await saveTravelStyle(form);
      setSavedSuccess(true);
    } catch (reason) { setError(reason.message); }
  };

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => goBackOr(navigate, '/profile')} aria-label="뒤로가기">
          <ArrowLeft size={22} />
        </button>
        <h1>여행 스타일 설정</h1>
        <button
          className="sub-action-btn"
          onClick={handleSave}
          disabled={saving}
          style={savedSuccess ? { color: '#087f5b', fontWeight: 800 } : {}}
        >
          {savedSuccess ? (
            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Check size={16} /> 저장됨
            </span>
          ) : (
            saving ? '저장 중…' : '저장'
          )}
        </button>
      </div>

      <div className="sub-content">
        {error && <p role="alert" className="settings-error">{error}</p>}
        {savedSuccess && <p role="status">{storage === 'account' ? '계정에 저장했습니다.' : '이 기기에 저장했습니다.'}</p>}
        <p className="sub-page-desc">
          여기서 설정한 값이 맞춤 코스 추천과 길찾기의 기본 조건으로 적용됩니다.
          {storage === 'account' ? ' 저장하면 다른 기기에서도 사용할 수 있습니다.' : ' 이 브라우저에 저장됩니다.'}
        </p>

        <fieldset className="settings-fields" disabled={saving} onChange={() => setSavedSuccess(false)} onClick={() => setSavedSuccess(false)}>

        {/* 선호 여행 시간 */}
        <div className="style-section">
          <div className="style-section-header">
            <Clock size={18} />
            <p className="style-section-title">선호 여행 시간</p>
          </div>
          <div className="radio-group" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            {[
              { val: '짧게 둘러보기 (약 2~4시간)', label: '짧게 둘러보기', desc: '약 2~4시간' },
              { val: '여유롭게 즐기기 (약 4~6시간)', label: '여유롭게 즐기기', desc: '약 4~6시간' },
              { val: '1박 2일로 즐기기', label: '1박 2일', desc: '2일 코스' },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                className={`radio-card ${form.duration === opt.val ? 'selected' : ''}`}
                onClick={() => setForm((p) => ({ ...p, duration: opt.val }))}
              >
                <p className="radio-label">{opt.label}</p>
                <p className="radio-desc">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* 도보 선호도 */}
        <div className="style-section">
          <div className="style-section-header">
            <Footprints size={18} />
            <p className="style-section-title">도보 선호도</p>
          </div>
          <div className="radio-group" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            {[
              { val: '많이 걷기', label: '많이 걷기', desc: '도보 탐방 선호' },
              { val: '적당히 걷기', label: '적당히 걷기', desc: '버스 + 도보 균형' },
              { val: '최소 걷기', label: '최소 걷기', desc: '이동 피로 최소화' },
            ].map((opt) => (
              <button
                key={opt.val}
                type="button"
                className={`radio-card ${form.walkingPreference === opt.val ? 'selected' : ''}`}
                onClick={() => setForm((p) => ({ ...p, walkingPreference: opt.val }))}
              >
                <p className="radio-label">{opt.label}</p>
                <p className="radio-desc">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* 택시 이용 옵션 */}
        <div className="style-section">
          <div className="notif-row" style={{ margin: 0, padding: 0, border: 'none', background: 'transparent' }}>
            <div className="notif-text">
              <p className="notif-label">🚕 택시를 가끔 이용할까요?</p>
              <p className="notif-desc">버스로 가기 힘든 구간만 최소한으로 제안해드려요.</p>
            </div>
            <button
              type="button"
              className={`toggle-switch ${form.taxiPreference ? 'on' : ''}`}
              onClick={() => setForm((p) => ({ ...p, taxiPreference: !p.taxiPreference }))}
              aria-label="택시 이용 여부 토글"
            >
              <div className="toggle-thumb" />
            </button>
          </div>
        </div>

        {/* 분위기 선호 */}
        <div className="style-section">
          <div className="style-section-header">
            <Sparkles size={18} />
            <p className="style-section-title">선호 분위기 (복수 선택)</p>
          </div>
          <div className="chip-group">
            {atmosphereOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`chip ${form.atmosphere.includes(opt.id) ? 'selected' : ''}`}
                onClick={() => toggleAtmosphere(opt.id)}
              >
                {opt.emoji} {opt.id}
              </button>
            ))}
          </div>
        </div>
        </fieldset>
      </div>
    </div>
  );
}

export default function TravelStyle() {
  return <PreferencesReady><TravelStyleForm /></PreferencesReady>;
}
