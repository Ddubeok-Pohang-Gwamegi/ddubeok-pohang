import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, UserCircle } from 'lucide-react';
import './ProfileSubPage.css';

function ProfileEdit() {
  const navigate = useNavigate();

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={22} />
        </button>
        <h1>프로필 편집</h1>
        <button className="sub-action-btn">저장</button>
      </div>

      <div className="sub-content">
        {/* 프로필 사진 */}
        <div className="edit-avatar-section">
          <div className="edit-avatar">
            <UserCircle size={72} strokeWidth={1.2} />
            <div className="avatar-edit-overlay">
              <Camera size={18} />
            </div>
          </div>
          <p className="edit-avatar-hint">탭하여 사진 변경</p>
        </div>

        {/* 폼 */}
        <div className="form-group">
          <label className="form-label">닉네임</label>
          <input
            type="text"
            className="form-input"
            placeholder="닉네임을 입력하세요"
            defaultValue=""
          />
          <p className="form-hint">최대 10자, 특수문자 불가</p>
        </div>

        <div className="form-group">
          <label className="form-label">자기소개</label>
          <textarea
            className="form-textarea"
            placeholder="간단한 자기소개를 입력하세요 (선택)"
            rows={3}
          />
        </div>

        <div className="form-group">
          <label className="form-label">이메일</label>
          <input
            type="email"
            className="form-input disabled"
            placeholder="이메일"
            defaultValue=""
            disabled
          />
          <p className="form-hint">계정 탭에서 변경할 수 있습니다</p>
        </div>
      </div>
    </div>
  );
}

export default ProfileEdit;
