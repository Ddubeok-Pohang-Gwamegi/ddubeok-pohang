import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, UserCircle } from 'lucide-react';
import { useAuth } from '../state/AuthProvider';
import { goBackOr } from '../lib/navigation';
import './ProfileSubPage.css';

function NicknameForm() {
  const navigate = useNavigate();
  const { profile, avatarUrl, email, saveNickname } = useAuth();
  const [nickname, setNickname] = useState(profile.nickname);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const lock = useRef(false);

  const save = async (event) => {
    event.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setError('');
    setMessage('');
    try {
      await saveNickname(nickname);
      setMessage('닉네임을 저장했습니다.');
    } catch (reason) { setError(reason.message); }
    finally { lock.current = false; setPending(false); }
  };

  return (
    <form className="sub-page" onSubmit={save}>
      <div className="sub-header">
        <button type="button" className="sub-back-btn" onClick={() => goBackOr(navigate, '/profile')} aria-label="뒤로가기"><ArrowLeft size={22} /></button>
        <h1>프로필 편집</h1>
        <button type="submit" className="sub-action-btn" disabled={pending}>{pending ? '저장 중…' : '저장'}</button>
      </div>
      <div className="sub-content">
        <div className="edit-avatar-section">
          <div className="edit-avatar">
            {avatarUrl ? <img src={avatarUrl} alt="Google 프로필 사진" referrerPolicy="no-referrer" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }} /> : <UserCircle size={72} strokeWidth={1.2} />}
          </div>
          <p className="edit-avatar-hint">사진과 이메일은 연결된 Google 계정 정보를 사용합니다.</p>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="profile-nickname">닉네임</label>
          <input id="profile-nickname" className="form-input" value={nickname} maxLength={10} required disabled={pending}
            onChange={(event) => { setNickname(event.target.value); setMessage(''); setError(''); }} aria-describedby="nickname-hint" />
          <p id="nickname-hint" className="form-hint">한글·영문·숫자·공백, 최대 10자. 공개 코스의 작성자 이름에도 표시됩니다.</p>
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="profile-email">이메일</label>
          <input id="profile-email" type="email" className="form-input disabled" value={email} readOnly />
        </div>
        {error && <p role="alert" className="settings-error">{error}</p>}
        {message && <p role="status">{message}</p>}
      </div>
    </form>
  );
}

export default function ProfileEdit() {
  const { user, loading, profile, profileStatus, refreshProfile } = useAuth();
  if (loading || (user && (profileStatus === 'loading' || profileStatus === 'idle'))) {
    return <div className="sub-page"><p role="status">프로필을 불러오는 중이에요…</p></div>;
  }
  if (!user) return <div className="sub-page"><p>로그인 후 프로필을 수정할 수 있어요.</p><Link to="/profile/account" className="btn btn-primary">로그인하기</Link></div>;
  if (!profile) return <div className="sub-page"><p role="alert">프로필을 불러오지 못했습니다.</p><button type="button" className="btn btn-outline" onClick={refreshProfile}>다시 시도</button><Link to="/profile">마이페이지</Link></div>;
  return <NicknameForm key={user.id} />;
}
