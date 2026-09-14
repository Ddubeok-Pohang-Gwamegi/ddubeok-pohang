import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, MapPin, Clock, Footprints } from 'lucide-react';
import { readCourseConditions, saveCourseConditions } from '../lib/courseRecommendation';
import { usePreferences } from '../state/PreferencesProvider';
import './Conditions.css';

// 조건 화면 라벨 → PreferencesProvider enum (/route 경로 추천도 같은 성향을 쓰도록)
const WALKING_TO_PREFERENCE = {
  '많이 걷기': 'high',
  '적당히 걷기': 'moderate',
  '최소 걷기': 'low',
};

function Conditions() {
  const navigate = useNavigate();
  const { preferences, updatePreferences } = usePreferences();
  const [step, setStep] = useState(1);
  const [isTransitioning, setIsTransitioning] = useState(false);
  // 이전에 답한 조건이 있으면 채워 두어 "조건 바꾸기"로 돌아왔을 때 처음부터 고르지 않게 한다.
  const [conditions, setConditions] = useState(() => readCourseConditions() ?? {
    startPoint: '',
    duration: '',
    walkingPreference: '',
    taxiPreference: false,
    atmosphere: []
  });

  const totalSteps = 4;

  const handleNextStep = () => {
    if (step < totalSteps) {
      setIsTransitioning(true);
      setTimeout(() => {
        setStep(prev => prev + 1);
        setIsTransitioning(false);
      }, 300);
    } else {
      saveCourseConditions(conditions);
      updatePreferences({
        walkingPreference: WALKING_TO_PREFERENCE[conditions.walkingPreference],
        taxiMode: conditions.taxiPreference
          ? 'allowed'
          : preferences.taxiMode === 'allowed' ? 'discouraged' : preferences.taxiMode,
      });
      navigate('/courses');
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
      navigate(-1);
    }
  };

  // 자동 다음 단계 넘어가기 (옵션 1개 선택 시)
  const handleSingleSelect = (key, value) => {
    setConditions(prev => ({ ...prev, [key]: value }));
    // 체크박스 있는 3단계는 자동 넘어가기 방지
    if (step !== 3 && step !== 4) {
      setTimeout(handleNextStep, 400);
    }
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
        <button className="wizard-back-btn" onClick={handlePrevStep}>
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
      <div className="wizard-content-wrapper">
        <div className={`wizard-step-container ${isTransitioning ? 'fade-out' : 'fade-in'}`}>
          
          {step === 1 && (
            <div className="wizard-step">
              <div className="step-header">
                <span className="step-badge">Step 1</span>
                <h2>어디서 출발하시나요?</h2>
                <p>여행을 시작할 위치를 알려주세요.</p>
              </div>
              <div className="options-list">
                {[
                  { label: '포항역', icon: <MapPin size={20} />, desc: 'KTX로 도착했어요' },
                  { label: '시외버스터미널', icon: <BusIcon />, desc: '버스로 도착했어요' },
                  { label: '숙소 위치', icon: <HouseIcon />, desc: '이미 포항에 있어요' },
                  { label: '현재 위치', icon: <TargetIcon />, desc: '내 위치 기준' }
                ].map(opt => (
                  <button 
                    key={opt.label}
                    className={`wizard-option-btn ${conditions.startPoint === opt.label ? 'selected' : ''}`}
                    onClick={() => handleSingleSelect('startPoint', opt.label)}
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
                <h2>여행 시간이 얼마나 되나요?</h2>
                <p>여유 시간에 맞는 코스를 짜드릴게요.</p>
              </div>
              <div className="options-list">
                {[
                  { label: '당일 (반나절)', icon: <Clock size={20} />, desc: '가볍게 알짜배기만' },
                  { label: '당일 (하루 종일)', icon: <Clock size={20} />, desc: '하루를 꽉 채워서' },
                  { label: '1박 2일 이상', icon: <CalendarIcon />, desc: '여유롭게 구석구석' }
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

          {step === 3 && (
            <div className="wizard-step">
              <div className="step-header">
                <span className="step-badge">Step 3</span>
                <h2>어떻게 이동할까요?</h2>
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

          {step === 4 && (
            <div className="wizard-step">
              <div className="step-header">
                <span className="step-badge">Step 4</span>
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
      </div>

      {/* 하단 버튼 (수동 진행 시 노출) */}
      <div className="wizard-footer">
        <button 
          className="btn btn-primary btn-full wizard-next-btn" 
          onClick={handleNextStep}
          disabled={
            (step === 1 && !conditions.startPoint) ||
            (step === 2 && !conditions.duration) ||
            (step === 3 && !conditions.walkingPreference) ||
            (step === 4 && conditions.atmosphere.length === 0)
          }
        >
          {step === totalSteps ? '내 맞춤 코스 보기' : '다음'}
        </button>
      </div>
    </div>
  );
}

// 아이콘 컴포넌트 헬퍼 (lucide-react 대체)
function BusIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 6v6"/><path d="M15 6v6"/><path d="M2 12h19.6"/><path d="M18 18h3s.5-1.7.8-2.8c.1-.4.2-.8.2-1.2 0-.4-.1-.8-.2-1.2l-1.4-5C20.1 6.8 19.1 6 18 6H4a2 2 0 0 0-2 2v10h3"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/></svg>; }
function HouseIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>; }
function TargetIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2"/></svg>; }
function CalendarIcon() { return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><line x1="16" x2="16" y1="2" y2="6"/><line x1="8" x2="8" y1="2" y2="6"/><line x1="3" x2="21" y1="10" y2="10"/></svg>; }

export default Conditions;
