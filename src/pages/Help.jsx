import { useNavigate } from 'react-router-dom';
import { ArrowLeft, MessageSquare, Star, ExternalLink } from 'lucide-react';
import './ProfileSubPage.css';

function Help() {
  const navigate = useNavigate();

  const faqs = [
    { q: '코스 추천은 어떻게 받나요?', a: '홈 화면에서 "내 코스 추천받기"를 탭하면 조건 입력 후 맞춤 코스를 추천받을 수 있어요.' },
    { q: '오프라인에서도 코스를 볼 수 있나요?', a: '현재는 인터넷 연결이 필요합니다. 오프라인 저장 기능은 추후 지원할 예정이에요.' },
    { q: '코스에 내가 원하는 스팟을 추가할 수 있나요?', a: '지도 페이지에서 편집 모드를 활성화하면 코스를 직접 수정할 수 있어요.' },
    { q: '계정 없이도 서비스를 이용할 수 있나요?', a: '네! 로그인 없이도 코스 추천을 받을 수 있어요. 단, 코스 저장 등은 로그인이 필요합니다.' },
  ];

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={22} />
        </button>
        <h1>도움말 및 피드백</h1>
        <div />
      </div>

      <div className="sub-content">
        {/* 빠른 피드백 */}
        <div className="help-feedback-card">
          <Star size={24} className="feedback-star" />
          <div>
            <p className="feedback-title">앱이 마음에 드셨나요?</p>
            <p className="feedback-desc">소중한 피드백이 서비스를 발전시켜요</p>
          </div>
          <button className="feedback-btn">별점 남기기</button>
        </div>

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

        {/* 문의하기 */}
        <div className="help-section">
          <p className="account-section-title">문의하기</p>
          <button className="contact-btn">
            <MessageSquare size={18} />
            <div>
              <p>1:1 문의하기</p>
              <p className="contact-btn-desc">운영 시간: 평일 10:00 ~ 18:00</p>
            </div>
            <ExternalLink size={16} />
          </button>
        </div>

        <p className="app-version-detail">
          뚜벅포항 v0.1.0 · 빌드 20260717<br />
          © 2026 포항과메기. All rights reserved.
        </p>
      </div>
    </div>
  );
}

export default Help;
