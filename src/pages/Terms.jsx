import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import './ProfileSubPage.css';

const TERMS = [
  {
    id: 'service',
    title: '서비스 이용약관',
    required: true,
    content: `제1조 (목적)\n이 약관은 뚜벅포항 서비스(이하 "서비스")의 이용 조건 및 절차, 회사와 이용자의 권리·의무 및 책임 사항을 규정함을 목적으로 합니다.\n\n제2조 (정의)\n"서비스"란 회사가 제공하는 뚜벅이 여행 코스 추천 서비스를 의미합니다.\n\n[이하 실제 약관 내용으로 대체 예정]`,
  },
  {
    id: 'privacy',
    title: '개인정보처리방침',
    required: true,
    content: `뚜벅포항은 이용자의 개인정보를 중요시하며, 정보통신망 이용촉진 및 정보보호에 관한 법률을 준수합니다.\n\n1. 수집하는 개인정보 항목\n이메일, 닉네임, 서비스 이용 기록 등\n\n[이하 실제 방침으로 대체 예정]`,
  },
  {
    id: 'location',
    title: '위치정보 이용약관',
    required: false,
    content: `위치정보는 주변 스팟 안내 및 코스 추천에만 활용되며, 별도 저장되지 않습니다.\n\n[이하 실제 약관으로 대체 예정]`,
  },
  {
    id: 'marketing',
    title: '마케팅 정보 수신 동의',
    required: false,
    content: `이벤트, 할인 등 마케팅 정보를 이메일 또는 앱 푸시로 받는 것에 동의합니다.`,
  },
];

function Terms() {
  const navigate = useNavigate();
  const [openId, setOpenId] = useState(null);

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={22} />
        </button>
        <h1>약관 및 개인정보</h1>
        <div />
      </div>

      <div className="sub-content">
        <p className="sub-page-desc">
          서비스 이용과 관련된 약관 및 개인정보처리방침입니다.
        </p>
        <div className="terms-list">
          {TERMS.map((term) => (
            <div key={term.id} className="terms-item">
              <button
                className="terms-header"
                onClick={() => setOpenId(openId === term.id ? null : term.id)}
              >
                <div className="terms-title-row">
                  <span className="terms-title">{term.title}</span>
                  {term.required && (
                    <span className="terms-required">필수</span>
                  )}
                  {!term.required && (
                    <span className="terms-optional">선택</span>
                  )}
                </div>
                <ChevronDown
                  size={18}
                  className={`terms-chevron ${openId === term.id ? 'open' : ''}`}
                />
              </button>
              {openId === term.id && (
                <div className="terms-content">
                  <p>{term.content}</p>
                </div>
              )}
            </div>
          ))}
        </div>

        <p className="terms-updated">최종 업데이트: 2026년 7월 17일</p>
      </div>
    </div>
  );
}

export default Terms;
