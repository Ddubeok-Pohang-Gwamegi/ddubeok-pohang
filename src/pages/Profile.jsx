import { Link, useNavigate } from 'react-router-dom';
import {
  UserCircle,
  ChevronRight,
  BookMarked,
  Sliders,
  Bell,
  Shield,
  FileText,
  HelpCircle,
  LogIn,
  Star,
} from 'lucide-react';
import './Profile.css';

// 임시 목업 유저 상태 (비로그인)
const MOCK_USER = null;
// const MOCK_USER = { name: '홍길동', handle: '@pohang_trekker', avatar: null };

function Profile() {
  const navigate = useNavigate();
  const isLoggedIn = !!MOCK_USER;

  const mainMenus = [
    {
      id: 'my-courses',
      icon: <BookMarked size={20} />,
      label: '내가 담은 코스',
      desc: '저장한 코스와 스팟 목록',
      path: '/profile/my-courses',
      color: '#eef4ff',
      iconColor: 'var(--primary-color)',
    },
    {
      id: 'travel-style',
      icon: <Sliders size={20} />,
      label: '여행 스타일 설정',
      desc: '코스 추천 기본 조건 설정',
      path: '/profile/travel-style',
      color: '#fff0ec',
      iconColor: 'var(--secondary-color)',
    },
    {
      id: 'notifications',
      icon: <Bell size={20} />,
      label: '알림 설정',
      desc: '앱 알림 및 소식 관리',
      path: '/profile/notifications',
      color: '#fef9ee',
      iconColor: '#d97706',
    },
  ];

  const accountMenus = [
    {
      id: 'account',
      icon: <Shield size={20} />,
      label: '계정 및 보안',
      path: '/profile/account',
    },
    {
      id: 'terms',
      icon: <FileText size={20} />,
      label: '약관 및 개인정보처리방침',
      path: '/profile/terms',
    },
    {
      id: 'help',
      icon: <HelpCircle size={20} />,
      label: '도움말 및 피드백',
      path: '/profile/help',
    },
  ];

  return (
    <div className="profile-page">
      {/* 헤더 */}
      <div className="profile-header">
        <h1>마이페이지</h1>
      </div>

      {/* 유저 카드 */}
      {isLoggedIn ? (
        <Link to="/profile/edit" className="user-card logged-in">
          <div className="user-avatar">
            {MOCK_USER.avatar ? (
              <img src={MOCK_USER.avatar} alt="프로필 이미지" />
            ) : (
              <UserCircle size={52} strokeWidth={1.5} />
            )}
          </div>
          <div className="user-info">
            <p className="user-name">{MOCK_USER.name}</p>
            <p className="user-handle">{MOCK_USER.handle}</p>
            <span className="edit-profile-tag">프로필 편집 →</span>
          </div>
        </Link>
      ) : (
        <div className="user-card-guest">
          <div className="guest-avatar">
            <UserCircle size={56} strokeWidth={1.2} />
          </div>
          <div className="guest-info">
            <p className="guest-title">로그인하고 더 많은 기능을 이용하세요</p>
            <p className="guest-desc">내 코스 저장, 맞춤 추천, 여행 기록 등</p>
          </div>
          <button
            className="login-btn"
            onClick={() => navigate('/profile/account')}
          >
            <LogIn size={16} />
            로그인 / 가입
          </button>
        </div>
      )}

      {/* 뚜벅이 레벨 배지 (목업) */}
      <div className="traveler-badge-section">
        <div className="traveler-badge">
          <div className="badge-icon">👟</div>
          <div className="badge-info">
            <p className="badge-title">뚜벅이 레벨: <strong>초보 탐험가</strong></p>
            <p className="badge-desc">코스를 완료하면 레벨이 올라요</p>
          </div>
          <div className="badge-stars">
            {[1,2,3,4,5].map(i => (
              <Star key={i} size={12} className={i <= 1 ? 'filled' : ''} />
            ))}
          </div>
        </div>
      </div>

      {/* 주요 메뉴 */}
      <div className="profile-section">
        <p className="section-label">나의 여행</p>
        <div className="main-menus">
          {mainMenus.map((menu) => (
            <Link key={menu.id} to={menu.path} className="main-menu-item">
              <div className="menu-icon-wrap" style={{ backgroundColor: menu.color }}>
                <span style={{ color: menu.iconColor }}>{menu.icon}</span>
              </div>
              <div className="menu-text">
                <p className="menu-label">{menu.label}</p>
                <p className="menu-desc">{menu.desc}</p>
              </div>
              <ChevronRight size={18} className="menu-chevron" />
            </Link>
          ))}
        </div>
      </div>

      {/* 계정 / 지원 메뉴 */}
      <div className="profile-section">
        <p className="section-label">계정 및 지원</p>
        <div className="account-menus">
          {accountMenus.map((menu) => (
            <Link key={menu.id} to={menu.path} className="account-menu-item">
              <span className="account-menu-icon">{menu.icon}</span>
              <span className="account-menu-label">{menu.label}</span>
              <ChevronRight size={16} className="menu-chevron" />
            </Link>
          ))}
        </div>
      </div>

      {/* 앱 버전 */}
      <p className="app-version">뚜벅포항 v0.1.0 (프로토타입)</p>
    </div>
  );
}

export default Profile;
