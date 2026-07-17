import { useNavigate } from 'react-router-dom';
import { ArrowLeft, LogIn, GitBranch, Globe, ChevronRight, LogOut, Trash2 } from 'lucide-react';
import './ProfileSubPage.css';

function AccountSettings() {
  const navigate = useNavigate();

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={22} />
        </button>
        <h1>계정 및 보안</h1>
        <div />
      </div>

      <div className="sub-content">
        {/* 로그인 섹션 */}
        <div className="account-section">
          <p className="account-section-title">로그인 / 회원가입</p>
          <p className="account-section-desc">
            소셜 계정으로 간편하게 로그인하세요. 내 코스 저장과 맞춤 추천 기능을 이용할 수 있어요.
          </p>
          <div className="social-login-list">
            <button className="social-login-btn">
              <div className="social-icon google">
                <Globe size={20} />
              </div>
              <span>Google로 계속하기</span>
              <span className="social-badge coming-soon">준비 중</span>
            </button>
            <button className="social-login-btn">
              <div className="social-icon kakao">
                <span>K</span>
              </div>
              <span>카카오로 계속하기</span>
              <span className="social-badge coming-soon">준비 중</span>
            </button>
            <button className="social-login-btn">
              <div className="social-icon github">
                <GitBranch size={20} />
              </div>
              <span>GitHub로 계속하기</span>
              <span className="social-badge coming-soon">준비 중</span>
            </button>
          </div>
        </div>

        {/* 이메일/비밀번호 */}
        <div className="account-section">
          <p className="account-section-title">이메일 로그인</p>
          <div className="form-group">
            <label className="form-label">이메일</label>
            <input type="email" className="form-input" placeholder="이메일 주소" />
          </div>
          <div className="form-group">
            <label className="form-label">비밀번호</label>
            <input type="password" className="form-input" placeholder="비밀번호" />
          </div>
          <button className="auth-primary-btn">
            <LogIn size={16} />
            로그인
          </button>
          <div className="auth-links">
            <button className="auth-link">비밀번호 찾기</button>
            <span className="auth-divider">·</span>
            <button className="auth-link">이메일로 가입하기</button>
          </div>
        </div>

        {/* 위험 영역 */}
        <div className="account-section danger-zone">
          <p className="account-section-title danger">계정 관리</p>
          <button className="danger-btn">
            <LogOut size={16} />
            로그아웃
          </button>
          <button className="danger-btn delete">
            <Trash2 size={16} />
            계정 삭제
          </button>
        </div>
      </div>
    </div>
  );
}

export default AccountSettings;
