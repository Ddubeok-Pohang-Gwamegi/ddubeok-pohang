import { useNavigate } from 'react-router-dom';
import { goBackOr } from '../lib/navigation';
import { ArrowLeft } from 'lucide-react';
import './ProfileSubPage.css';

function Help() {
  const navigate = useNavigate();

  const faqs = [
    { q: '코스 추천은 어떻게 받나요?', a: '홈 화면에서 "내 코스 추천받기"를 탭하면 조건 입력 후 맞춤 코스를 추천받을 수 있어요.' },
    { q: '오프라인에서도 코스를 볼 수 있나요?', a: '현재는 인터넷 연결이 필요합니다. 오프라인 저장 기능은 추후 지원할 예정이에요.' },
    { q: '코스에 내가 원하는 스팟을 추가할 수 있나요?', a: '지도 페이지에서 편집 모드를 활성화하면 코스를 직접 수정할 수 있어요.' },
    { q: '계정 없이도 서비스를 이용할 수 있나요?', a: '로그인 없이 코스를 추천받고 이 기기에 저장할 수 있어요. 계정 동기화, 코스 공개, 좋아요, 스팟 방문 인증과 경험치는 로그인이 필요해요.' },
  ];

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => goBackOr(navigate, '/profile')}>
          <ArrowLeft size={22} />
        </button>
        <h1>도움말</h1>
        <div />
      </div>

      <div className="sub-content">
        {/* FAQ */}
        <div className="help-section">
          <p className="account-section-title">자주 묻는 질문</p>
          <div className="faq-list">
            {faqs.map((faq, i) => (
              <div key={i} className="faq-item">
                <p className="faq-q">Q. {faq.q}</p>
                <p className="faq-a">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="app-version-detail">
          뚜벅포항 v0.1.0 · 프로토타입<br />
          © 2026 포항과메기. All rights reserved.
        </p>
      </div>
    </div>
  );
}

export default Help;
