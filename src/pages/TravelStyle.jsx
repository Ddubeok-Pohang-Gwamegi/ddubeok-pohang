import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Footprints, Clock, Wallet, Wind } from 'lucide-react';
import './ProfileSubPage.css';

function TravelStyle() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    walkingLevel: 'moderate',
    duration: '5h',
    budget: 'low',
    atmosphere: [],
  });

  const atmosphereOptions = ['바다', '시장', '야경', '공원', '골목', '역사'];

  const toggle = (key, val) => {
    setForm((prev) => ({
      ...prev,
      atmosphere: prev.atmosphere.includes(val)
        ? prev.atmosphere.filter((v) => v !== val)
        : [...prev.atmosphere, val],
    }));
  };

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={22} />
        </button>
        <h1>여행 스타일 설정</h1>
        <button className="sub-action-btn">저장</button>
      </div>

      <div className="sub-content">
        <p className="sub-page-desc">
          여기서 설정한 값이 코스 추천 시 기본값으로 적용됩니다.
        </p>

        {/* 도보 선호도 */}
        <div className="style-section">
          <div className="style-section-header">
            <Footprints size={18} />
            <p className="style-section-title">도보 선호도</p>
          </div>
          <div className="radio-group">
            {[
              { val: 'low', label: '적게 걷기', desc: '대중교통 위주' },
              { val: 'moderate', label: '적당히', desc: '버스 + 도보 균형' },
              { val: 'high', label: '많이 걷기', desc: '도보 이동 선호' },
            ].map((opt) => (
              <button
                key={opt.val}
                className={`radio-card ${form.walkingLevel === opt.val ? 'selected' : ''}`}
                onClick={() => setForm((p) => ({ ...p, walkingLevel: opt.val }))}
              >
                <p className="radio-label">{opt.label}</p>
                <p className="radio-desc">{opt.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* 선호 여행 시간 */}
        <div className="style-section">
          <div className="style-section-header">
            <Clock size={18} />
            <p className="style-section-title">선호 여행 시간</p>
          </div>
          <div className="radio-group">
            {[
              { val: '3h', label: '3시간 이하' },
              { val: '5h', label: '반나절 (5시간)' },
              { val: 'full', label: '하루 종일' },
            ].map((opt) => (
              <button
                key={opt.val}
                className={`radio-card ${form.duration === opt.val ? 'selected' : ''}`}
                onClick={() => setForm((p) => ({ ...p, duration: opt.val }))}
              >
                <p className="radio-label">{opt.label}</p>
              </button>
            ))}
          </div>
        </div>

        {/* 예산 선호 */}
        <div className="style-section">
          <div className="style-section-header">
            <Wallet size={18} />
            <p className="style-section-title">교통비 예산</p>
          </div>
          <div className="radio-group">
            {[
              { val: 'free', label: '최대한 절약', desc: '도보 위주' },
              { val: 'low', label: '합리적', desc: '버스 이용 OK' },
              { val: 'any', label: '상관없음', desc: '편의 우선' },
            ].map((opt) => (
              <button
                key={opt.val}
                className={`radio-card ${form.budget === opt.val ? 'selected' : ''}`}
                onClick={() => setForm((p) => ({ ...p, budget: opt.val }))}
              >
                <p className="radio-label">{opt.label}</p>
                {opt.desc && <p className="radio-desc">{opt.desc}</p>}
              </button>
            ))}
          </div>
        </div>

        {/* 분위기 선호 */}
        <div className="style-section">
          <div className="style-section-header">
            <Wind size={18} />
            <p className="style-section-title">선호 분위기</p>
          </div>
          <div className="chip-group">
            {atmosphereOptions.map((opt) => (
              <button
                key={opt}
                className={`chip ${form.atmosphere.includes(opt) ? 'selected' : ''}`}
                onClick={() => toggle('atmosphere', opt)}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default TravelStyle;
