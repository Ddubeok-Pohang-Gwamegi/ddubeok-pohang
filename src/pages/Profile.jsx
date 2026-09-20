import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserCircle,
  ChevronRight,
  BookMarked,
  Sliders,
  Shield,
  FileText,
  HelpCircle,
  LogIn,
  LockKeyhole,
} from 'lucide-react';
import { useAuth } from '../state/AuthProvider';
import { useSpotDiscovery } from '../state/spotDiscoveryContext';
import { LEVEL_THRESHOLDS, levelSummary } from '../features/spotDiscovery/domain/level-policy.js';
import './Profile.css';

const LEVEL_VISUALS = [
  { icon: '🥚', desc: '포항 탐험을 시작할 준비가 된 단계예요.' },
  { icon: '🐣', desc: '서로 다른 스팟 3곳을 발견했어요.' },
  { icon: '🐥', desc: '동네 곳곳의 스팟 10곳을 발견했어요.' },
  { icon: '👟', desc: '숨은 장소를 찾아다니는 탐험가예요.' },
  { icon: '🎒', desc: '포항의 다양한 장소를 꾸준히 발견하고 있어요.' },
  { icon: '🌊', desc: '포항 곳곳의 스팟 90곳을 경험했어요.' },
  { icon: '⚓', desc: '포항 스팟 150곳을 발견한 탐험대장이에요.' },
  { icon: '👑', desc: '250곳 이상을 발견한 뚜벅 포항 마스터예요.' },
];

const WALKER_LEVELS = LEVEL_THRESHOLDS.map((level, index) => ({
  ...level,
  ...LEVEL_VISUALS[index],
}));

function Profile() {
  const navigate = useNavigate();
  const { isLoggedIn, displayName, avatarUrl, email, profile } = useAuth();
  const { summary, refreshSummary } = useSpotDiscovery();
  const [showLevelModal, setShowLevelModal] = useState(false);
  const totalXp = summary?.totalXp ?? profile?.experience_point ?? 0;
  const xpSummary = levelSummary(totalXp);
  const currentLevel = WALKER_LEVELS.find((item) => item.level === xpSummary.level) ?? WALKER_LEVELS[0];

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
      label: '도움말',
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

        {/* 비로그인 상태에도 레벨 기능을 발견할 수 있도록 잠긴 카드를 유지한다. */}
        <div className="traveler-badge-section">
          <button
            type="button"
            className={`traveler-badge ${isLoggedIn ? 'clickable' : 'disabled'}`}
            disabled={!isLoggedIn}
            onClick={() => {
              refreshSummary();
              setShowLevelModal(true);
            }}
          >
            <div className="badge-icon" aria-hidden="true">{currentLevel.icon}</div>
            <div className="badge-info">
              <p className="badge-title">
                뚜벅이 레벨{isLoggedIn && <>: <strong>{currentLevel.name}</strong></>}
              </p>
              {isLoggedIn ? (
                <>
                  <p className="badge-desc">
                    인증 스팟 {summary?.uniqueVisitedSpotCount ?? 0}곳 · {totalXp.toLocaleString('ko-KR')} XP
                  </p>
                  <div className="badge-xp-track" aria-label={`레벨 진행률 ${Math.round(xpSummary.progress * 100)}%`}>
                    <span style={{ width: `${xpSummary.progress * 100}%` }} />
                  </div>
                  <p className="badge-xp-next">
                    {xpSummary.isMaxLevel
                      ? '최고 레벨 · 경험치는 계속 누적됩니다'
                      : `다음 레벨까지 ${Math.ceil(xpSummary.xpToNextLevel / 20)}곳`}
                  </p>
                </>
              ) : (
                <>
                  <p className="badge-desc">로그인하면 스팟 방문 XP와 레벨을 이용할 수 있어요.</p>
                  <div className="badge-xp-track" aria-hidden="true"><span style={{ width: 0 }} /></div>
                  <p className="badge-xp-next">로그인 후 이용 가능</p>
                </>
              )}
            </div>
            <div className="badge-stars" aria-hidden="true">
              {isLoggedIn
                ? <ChevronRight size={20} color="#cbd5e1" />
                : <LockKeyhole size={18} />}
            </div>
          </button>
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
      {isLoggedIn && showLevelModal && (
        <div className="level-modal-overlay" onClick={() => setShowLevelModal(false)}>
          <div className="level-modal" onClick={(e) => e.stopPropagation()}>
            <div className="level-modal-header">
              <h3>뚜벅이 레벨 안내</h3>
              <button className="level-modal-close" onClick={() => setShowLevelModal(false)}>✕</button>
            </div>
            <div className="level-modal-body">
              <p className="level-modal-intro">
                포항의 서로 다른 스팟 가까이 방문해 인증하고,<br/>
                진정한 <strong>뚜벅 포항 마스터</strong>에 도전해 보세요.<br/>
                <span>최초 인증 스팟마다 20 XP를 받아요.</span>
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
                      <p className="level-requirement">{item.requiredXp.toLocaleString('ko-KR')} XP · 스팟 {item.requiredSpots}곳</p>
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
