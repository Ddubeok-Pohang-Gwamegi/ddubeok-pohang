import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Clock, Footprints } from 'lucide-react';
import PreferencesReady from '../components/PreferencesReady';
import { usePreferences } from '../state/PreferencesProvider';
import { goBackOr } from '../lib/navigation';
import './Conditions.css';

function ConditionsForm() {
  const navigate = useNavigate();
  const { courseConditions, saveTravelStyle, saving, storage } = usePreferences();
  const [saveError, setSaveError] = useState('');
  const [step, setStep] = useState(1);
  const [isTransitioning, setIsTransitioning] = useState(false);
  // 이전에 답한 조건이 있으면 채워 두어 "조건 바꾸기"로 돌아왔을 때 처음부터 고르지 않게 한다.
  const [conditions, setConditions] = useState(() => courseConditions ?? {
    duration: '',
    walkingPreference: '',
    taxiPreference: false,
    atmosphere: []
  });

  const totalSteps = 3;

  const handleNextStep = async () => {
    if (isTransitioning || saving) return;
    if (step < totalSteps) {
      setIsTransitioning(true);
      setTimeout(() => {
        setStep(prev => prev + 1);

        setIsTransitioning(false);
      }, 300);
    } else {
      setSaveError('');
      try {
        await saveTravelStyle(conditions);
        navigate('/courses');
      } catch (error) { setSaveError(error.message); }
    }
  };

  const handlePrevStep = () => {
    if (step > 1) {
      setIsTransitioning(true);
      setTimeout(() => {
        setStep(prev => prev - 1);
        setIsTransitioning(false);
      }, 300);
    } else {
      goBackOr(navigate, '/');
    }
  };

  // 선택 후 다음 버튼으로 이동해 빠른 연속 탭의 중복 전환을 방지한다.
  const handleSingleSelect = (key, value) => {
    setConditions(prev => ({ ...prev, [key]: value }));
    // Advance explicitly with Next so rapid taps cannot queue duplicate transitions.
  };

  const toggleAtmosphere = (tag) => {
    setConditions(prev => {
      const newAtmo = prev.atmosphere.includes(tag)
        ? prev.atmosphere.filter(t => t !== tag)
        : [...prev.atmosphere, tag];
      return { ...prev, atmosphere: newAtmo };
    });
  };

  return (
    <div className="conditions-page">
      {/* 상단 네비게이션 */}
      <div className="wizard-nav">
        <button className="wizard-back-btn" onClick={handlePrevStep} disabled={saving || isTransitioning}>
          <ChevronLeft size={24} />
        </button>
        <div className="wizard-progress">
          <div className="progress-bar-bg">
            <div 
              className="progress-bar-fill" 
              style={{ width: `${(step / totalSteps) * 100}%` }}
            >
              <div className="progress-icon">👟</div>
            </div>
          </div>
          <span className="progress-text">{step} / {totalSteps}</span>
        </div>
      </div>
      
      {/* 콘텐츠 영역 */}
      <fieldset className="wizard-content-wrapper" disabled={saving || isTransitioning}>
        <div className={`wizard-step-container ${isTransitioning ? 'fade-out' : 'fade-in'}`}>
          
          {step === 1 && (
            <div className="wizard-step">
              <div className="step-header">
                <span className="step-badge">Step 1</span>
                <h2>여행 시간이 얼마나 되나요?</h2>
                <p>여유 시간에 맞는 코스를 짜드릴게요.</p>
              </div>
              <div className="options-list">
                {[
                  { label: '짧게 둘러보기 (약 2~4시간)', icon: <Clock size={20} />, desc: '가볍게 알짜배기만' },
                  { label: '여유롭게 즐기기 (약 4~6시간)', icon: <Clock size={20} />, desc: '하루를 알차게 채워서' },
                  { label: '1박 2일로 즐기기', icon: <CalendarIcon />, desc: '여유롭게 구석구석' }
                ].map(opt => (
                  <button 
                    key={opt.label}
                    className={`wizard-option-btn ${conditions.duration === opt.label ? 'selected' : ''}`}
                    onClick={() => handleSingleSelect('duration', opt.label)}
                  >
                    <div className="option-icon">{opt.icon}</div>
                    <div className="option-text">
                      <strong>{opt.label}</strong>
                      <span>{opt.desc}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="wizard-step">
              <div className="step-header">
                <span className="step-badge">Step 2</span>
                <p>뚜벅이 여행의 핵심, 걷기 성향을 알려주세요.</p>
              </div>
              <div className="options-list mb-4">
                {[
                  { label: '많이 걷기', icon: <Footprints size={20} />, desc: '골목골목 직접 걸으며 느낄래요' },
                  { label: '적당히 걷기', icon: <Footprints size={20} />, desc: '버스와 도보를 적절히 섞을래요' },
                  { label: '최소 걷기', icon: <Footprints size={20} />, desc: '이동 피로도를 줄이고 싶어요' }
                ].map(opt => (
                  <button 
                    key={opt.label}
                    className={`wizard-option-btn ${conditions.walkingPreference === opt.label ? 'selected' : ''}`}
                    onClick={() => setConditions({...conditions, walkingPreference: opt.label})}
                  >
                    <div className="option-icon">{opt.icon}</div>
                    <div className="option-text">
                      <strong>{opt.label}</strong>
                      <span>{opt.desc}</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="taxi-toggle-card">
                <div className="taxi-toggle-info">
                  <strong>🚕 택시를 가끔 이용할까요?</strong>
                  <span>버스로 가기 힘든 구간만 최소한으로 제안해드려요.</span>
                </div>
                <label className="toggle-switch">
                  <input 
                    type="checkbox" 
                    checked={conditions.taxiPreference}
                    onChange={(e) => setConditions({...conditions, taxiPreference: e.target.checked})}
                  />
                  <span className="slider round"></span>
                </label>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="wizard-step">
              <div className="step-header">
                <span className="step-badge">Step 3</span>
                <h2>어떤 분위기를 원하시나요?</h2>
                <p>원하는 테마를 모두 선택해주세요.</p>
              </div>
              <div className="tags-grid-large">
                {[
                  { id: '바다', emoji: '🌊' },
                  { id: '시장', emoji: '🦑' },
                  { id: '야경', emoji: '✨' },
                  { id: '골목', emoji: '🏘️' },
                  { id: '힐링', emoji: '🍃' },
                  { id: '사진', emoji: '📸' }
                ].map(tag => (
                  <button 
                    key={tag.id}
                    className={`wizard-tag-btn ${conditions.atmosphere.includes(tag.id) ? 'selected' : ''}`}
                    onClick={() => toggleAtmosphere(tag.id)}
                  >
                    <span className="tag-emoji">{tag.emoji}</span>
                    <span className="tag-label">{tag.id}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </fieldset>

      {/* 하단 버튼 (수동 진행 시 노출) */}
      <div className="wizard-footer">
        {saveError && <p role="alert" className="settings-error">{saveError}</p>}
        {step === totalSteps && <p>{storage === 'account' ? '선호 정보를 계정에 저장하고 추천합니다.' : '선호 정보를 이 기기에 저장하고 추천합니다.'}</p>}
        <button 
          className="btn btn-primary btn-full wizard-next-btn" 
          onClick={handleNextStep}
          disabled={
            saving || isTransitioning ||
            (step === 1 && !conditions.duration) ||
            (step === 2 && !conditions.walkingPreference) ||
            (step === 3 && conditions.atmosphere.length === 0)
          }
        >
          {saving ? '저장 중…' : step === totalSteps ? '내 맞춤 코스 보기' : '다음'}
        </button>
      </div>
    </div>
  );
}

// 아이콘 컴포넌트 헬퍼 (lucide-react 대체)
function CalendarIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>; }

export default function Conditions() {
  return <PreferencesReady><ConditionsForm /></PreferencesReady>;
}
