import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import './Conditions.css';

function Conditions() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [conditions, setConditions] = useState({
    startPoint: '',
    duration: '',
    walkingPreference: '',
    taxiPreference: false,
    atmosphere: []
  });

  const nextStep = () => setStep(prev => prev + 1);
  const prevStep = () => setStep(prev => prev - 1);

  const handleComplete = () => {
    navigate('/courses');
  };

  return (
    <div className="conditions-page">
      <div className="progress-bar">
        <div className="progress" style={{ width: `${(step / 4) * 100}%` }}></div>
      </div>
      
      <div className="step-container">
        {step === 1 && (
          <div className="step">
            <h2>어디서 출발하시나요?</h2>
            <div className="options">
              {['포항역', '시외버스터미널', '숙소 위치', '현재 위치'].map(opt => (
                <button 
                  key={opt}
                  className={`option-btn ${conditions.startPoint === opt ? 'selected' : ''}`}
                  onClick={() => setConditions({...conditions, startPoint: opt})}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="step">
            <h2>여행 시간이 얼마나 되나요?</h2>
            <div className="options">
              {['당일 (반나절)', '당일 (하루 종일)', '1박 2일 이상'].map(opt => (
                <button 
                  key={opt}
                  className={`option-btn ${conditions.duration === opt ? 'selected' : ''}`}
                  onClick={() => setConditions({...conditions, duration: opt})}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="step">
            <h2>걷기 선호도와 택시 이용</h2>
            <p>얼마나 걷고 싶으신가요?</p>
            <div className="options mb-3">
              {['많이 걷기', '적당히 걷기', '최소 걷기'].map(opt => (
                <button 
                  key={opt}
                  className={`option-btn ${conditions.walkingPreference === opt ? 'selected' : ''}`}
                  onClick={() => setConditions({...conditions, walkingPreference: opt})}
                >
                  {opt}
                </button>
              ))}
            </div>
            <label className="checkbox-label">
              <input 
                type="checkbox" 
                checked={conditions.taxiPreference}
                onChange={(e) => setConditions({...conditions, taxiPreference: e.target.checked})}
              />
              필요할 땐 택시를 이용할게요 (택시 최소화)
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="step">
            <h2>원하는 여행 분위기를 선택하세요 (다중선택)</h2>
            <div className="tags-grid">
              {['바다', '시장', '야경', '골목', '힐링', '사진'].map(tag => (
                <button 
                  key={tag}
                  className={`tag-btn ${conditions.atmosphere.includes(tag) ? 'selected' : ''}`}
                  onClick={() => {
                    const newAtmo = conditions.atmosphere.includes(tag)
                      ? conditions.atmosphere.filter(t => t !== tag)
                      : [...conditions.atmosphere, tag];
                    setConditions({...conditions, atmosphere: newAtmo});
                  }}
                >
                  #{tag}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="navigation-buttons">
          {step > 1 && (
            <button className="btn btn-outline" onClick={prevStep}>이전</button>
          )}
          {step < 4 ? (
            <button className="btn btn-primary" onClick={nextStep}>다음</button>
          ) : (
            <button className="btn btn-secondary" onClick={handleComplete}>코스 추천받기</button>
          )}
        </div>
      </div>
    </div>
  );
}

export default Conditions;
