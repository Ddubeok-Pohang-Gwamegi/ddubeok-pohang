import { useState } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../state/AuthProvider';
import './Profile.css';

function Profile() {
  const navigate = useNavigate();
  const { isLoggedIn, displayName, avatarUrl, email, profile } = useAuth();
  const [showLevelModal, setShowLevelModal] = useState(false);

  const WALKER_LEVELS = [
    { level: 1, name: '방구석 탈출러', icon: '🥚', desc: '이제 막 밖으로 나온 걷기 초보. 첫걸음을 내디뎠어요!' },
    { level: 2, name: '집 앞 산책러', icon: '🐣', desc: '가벼운 산책이 익숙해지는 중. 조금씩 걷기의 재미를 느껴요.' },
    { level: 3, name: '동네 한바퀴', icon: '🐥', desc: '포항의 맑은 공기를 마시며 동네 곳곳을 걷는 것을 즐겨요.' },
    { level: 4, name: '골목 탐험가', icon: '👟', desc: '나만의 숨겨진 명소와 맛집을 찾아다니는 호기심 많은 탐험가!' },
    { level: 5, name: '뚜벅이 여행자', icon: '🎒', desc: '두 발로 포항의 아름다움을 온전히 느끼기 시작한 진정한 여행자.' },
    { level: 6, name: '바닷바람을 즐기는 자', icon: '🌊', desc: '포항 바다를 곁에 둔 해안 둘레길을 섭렵한 고수!' },
    { level: 7, name: '포항 탐험대장', icon: '⚓', desc: '영일만 일대의 모든 코스를 개척하고 안내할 수 있는 대장급 뚜벅이.' },
    { level: 8, name: '뚜벅 포항 마스터', icon: '👑', desc: '걷기의 신이자 포항 홍보대사 그 자체. 당신의 두 발이 곧 포항의 지도입니다.' },
  ];

  const currentLevel = WALKER_LEVELS.find((item) => item.level === profile?.level) ?? WALKER_LEVELS[0];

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

      <div className="profile-top-grid">
        {/* 유저 카드 */}
        {isLoggedIn ? (
          <Link to="/profile/edit" className="user-card logged-in">
            <div className="user-avatar">
              {avatarUrl ? (
                <img src={avatarUrl} alt="프로필 이미지" referrerPolicy="no-referrer" />
              ) : (
                <UserCircle size={52} strokeWidth={1.5} />
              )}
            </div>
            <div className="user-info">
              <p className="user-name">{displayName}</p>
              <p className="user-handle">{email}</p>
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

        {/* 뚜벅이 레벨 배지 */}
        <div className="traveler-badge-section">
          <div className="traveler-badge clickable" onClick={() => setShowLevelModal(true)}>
            <div className="badge-icon">{currentLevel.icon}</div>
            <div className="badge-info">
              <p className="badge-title">뚜벅이 레벨: <strong>{currentLevel.name}</strong></p>
              <p className="badge-desc">코스를 완료하면 레벨이 올라요</p>
            </div>
            <div className="badge-stars">
              <ChevronRight size={20} color="#cbd5e1" />
            </div>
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

      {/* ── 레벨 정보 모달 ── */}
      {showLevelModal && (
        <div className="level-modal-overlay" onClick={() => setShowLevelModal(false)}>
          <div className="level-modal" onClick={(e) => e.stopPropagation()}>
            <div className="level-modal-header">
              <h3>뚜벅이 레벨 안내</h3>
              <button className="level-modal-close" onClick={() => setShowLevelModal(false)}>✕</button>
            </div>
            <div className="level-modal-body">
              <p className="level-modal-intro">
                포항 곳곳을 누비며 코스를 완료하고,<br/>
                진정한 <strong>뚜벅 포항 마스터</strong>에 도전해 보세요!
              </p>
              <div className="level-list">
                {WALKER_LEVELS.map((item) => (
                  <div key={item.level} className={`level-item ${item.level === currentLevel.level ? 'current' : ''}`}>
                    <div className="level-icon">{item.icon}</div>
                    <div className="level-info-content">
                      <div className="level-name-row">
                        <span className="level-num">Lv.{item.level}</span>
                        <span className="level-name">{item.name}</span>
                        {item.level === currentLevel.level && <span className="level-current-badge">현재 레벨</span>}
                      </div>
                      <p className="level-desc">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Profile;
