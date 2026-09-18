import { useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, Trash2, Globe, AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../state/AuthProvider';
import { goBackOr } from '../lib/navigation';
import { clearGuestData } from '../lib/guestData';
import './ProfileSubPage.css';

function AccountSettings() {
  const navigate = useNavigate();
  const { isLoggedIn, email, signInWithGoogle, signOut } = useAuth();
  const [authPending, setAuthPending] = useState(false);

  const handleGoogleLogin = async () => {
    setAuthPending(true);
    try {
      // 성공하면 Google 로그인 페이지로 이동하므로 pending을 되돌리지 않는다.
      await signInWithGoogle();
    } catch (error) {
      setAuthPending(false);
      alert(`로그인을 시작하지 못했습니다.\n${error.message}`);
    }
  };

  const handleSignOut = () => {
    setModalConfig({
      isOpen: true,
      title: '로그아웃',
      desc: '로그아웃하시겠습니까?',
      confirmText: '로그아웃',
      isDanger: false,
      onConfirm: async () => {
        try {
          await signOut();
          navigate('/profile');
        } catch (error) {
          alert(`로그아웃에 실패했습니다.\n${error.message}`);
        }
      },
    });
  };

  const [modalConfig, setModalConfig] = useState({
    isOpen: false,
    title: '',
    desc: '',
    confirmText: '',
    isDanger: false,
    onConfirm: () => {}
  });

  const handleClearData = () => {
    setModalConfig({
      isOpen: true,
      title: '비회원 데이터 초기화',
      desc: '저장된 모든 비회원 데이터가 기기에서 삭제됩니다. 이 작업은 되돌릴 수 없습니다. 계속하시겠습니까?',
      confirmText: '초기화',
      isDanger: true,
      onConfirm: () => {
        try {
          clearGuestData(window.localStorage);
          // Remount all providers so stale in-memory data cannot be written back.
          window.location.replace('/profile');
        } catch {
          alert('데이터를 초기화하지 못했습니다. 브라우저의 저장 공간 접근 설정을 확인해 주세요.');
        }
      }
    });
  };

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => goBackOr(navigate, '/profile')}>
          <ArrowLeft size={22} />
        </button>
        <h1>계정 및 보안</h1>
        <div />
      </div>

      <div className="sub-content">
        {!isLoggedIn ? (
          <>
            {/* 비회원 로그인 안내 */}
            <div className="account-section">
              <p className="account-section-title">구글로 로그인 / 가입</p>
              
              <div className="guest-warning-box">
                <AlertTriangle size={18} className="warning-icon" />
                <p>
                  <strong>비회원으로 이용 중입니다.</strong><br />
                  기기 변경이나 앱 삭제 시 내 코스 등 모든 데이터가 유실될 수 있습니다. 
                  안전하게 구글 계정으로 연동해 보세요!
                </p>
              </div>

              <div className="social-login-list">
                <button
                  className="social-login-btn"
                  onClick={handleGoogleLogin}
                  disabled={authPending}
                >
                  <div className="social-icon google">
                    <Globe size={20} />
                  </div>
                  <span>{authPending ? 'Google로 이동 중…' : 'Google로 계속하기'}</span>
                </button>
              </div>
            </div>

            {/* 비회원 위험 영역 */}
            <div className="account-section danger-zone">
              <p className="account-section-title danger">데이터 관리</p>
              <button className="danger-btn delete" onClick={handleClearData}>
                <Trash2 size={16} />
                비회원 데이터 초기화
              </button>
            </div>
          </>
        ) : (
          <>
            {/* 로그인 완료 상태 */}
            <div className="account-section">
              <p className="account-section-title">연결된 계정</p>
              <div className="connected-account-info">
                <div className="social-icon google small">
                  <Globe size={18} />
                </div>
                <div className="account-details">
                  <p className="account-type">Google 계정</p>
                  <p className="account-email">{email}</p>
                </div>
              </div>
            </div>

            {/* 회원 위험 영역 */}
            <div className="account-section danger-zone">
              <p className="account-section-title danger">계정 관리</p>
              <button className="danger-btn" onClick={handleSignOut}>
                <LogOut size={16} />
                로그아웃
              </button>
            </div>
          </>
        )}
      </div>

      <ConfirmModal 
        {...modalConfig} 
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))} 
      />
    </div>
  );
}

export default AccountSettings;
