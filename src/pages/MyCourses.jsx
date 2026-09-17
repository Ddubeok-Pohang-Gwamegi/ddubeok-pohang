import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPin, Trash2, Globe, CheckCircle, ChevronRight, Cloud, Smartphone } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../state/AuthProvider';
import { useSavedCourses } from '../state/SavedCoursesProvider';
import './ProfileSubPage.css';

import { useSharedCourses } from '../state/SharedCoursesProvider';
import { sameCourseStops } from '../lib/courseIdentity';
const CUSTOM_COVER = 'linear-gradient(135deg, #0055d4, #0099ff)';

function getCover(course) {
  if (course.kind === 'course' && course.coverImage) {
    return `linear-gradient(to bottom, rgba(15,23,42,0), rgba(15,23,42,0.55)), url('${course.coverImage}') center/cover`;
  }
  return course.coverColor || CUSTOM_COVER;
}

function MyCourses() {
  const navigate = useNavigate();
  const { isLoggedIn, user } = useAuth();
  const { courses, publish } = useSharedCourses();
  const { savedCourses, removeCourse, storage, syncing } = useSavedCourses();
  const publishedCourses = courses.filter((course) => course.creatorId === user?.id);
  const isPublished = (course) => publishedCourses.some((published) => sameCourseStops(published, course));
  const [publishing, setPublishing] = useState(false);

  const [modalConfig, setModalConfig] = useState({
    isOpen: false,
    title: '',
    desc: '',
    confirmText: '',
    isDanger: false,
    onConfirm: () => {}
  });

  const handleDelete = (course) => {
    const isBookmark = course.kind === 'course';
    setModalConfig({
      isOpen: true,
      title: isBookmark ? '저장 취소' : '코스 삭제',
      desc: isBookmark
        ? '저장 목록에서 뺄까요? 코스 추천 화면에서 언제든 다시 담을 수 있어요.'
        : '개인 저장 목록에서 이 코스를 삭제할까요? 이미 공개한 게시물은 삭제되지 않습니다.',
      confirmText: isBookmark ? '빼기' : '삭제하기',
      isDanger: true,
      onConfirm: async () => {
        try {
          await removeCourse(course.id);
        } catch (error) {
          alert(`삭제하지 못했습니다.\n${error.message}`);
        }
      }
    });
  };

  const handlePublish = (course) => {
    if (isPublished(course) || publishing) return;
    if (!isLoggedIn) { navigate('/profile/account'); return; }

    setModalConfig({
      isOpen: true,
      title: '코스 공개하기',
      desc: '이 코스를 커뮤니티에 공개하시겠습니까? 다른 유저들이 볼 수 있게 됩니다.',
      confirmText: '공개하기',
      isDanger: false,
      onConfirm: async () => {
        setPublishing(true);
        try {
          await publish(course);
          alert('코스가 공개되었습니다!');
        } catch (reason) {
          alert(`코스 공개에 실패했습니다.\n${reason.message}`);
        } finally { setPublishing(false); }
      }
    });
  };

  const storageNote = syncing ? (
    <><Cloud size={14} /> 계정과 동기화하는 중…</>
  ) : storage === 'account' ? (
    <><Cloud size={14} /> 계정에 저장돼요. 다른 기기에서도 볼 수 있어요.</>
  ) : (
    <>
      <Smartphone size={14} /> 이 기기에만 저장돼요.
      {!isLoggedIn && <Link to="/profile/account">로그인하고 계정에 보관하기</Link>}
    </>
  );

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={22} />
        </button>
        <h1>내가 담은 코스</h1>
        <div />
      </div>

      <div className="sub-content">
        <p className={`saved-storage-note ${storage}`}>{storageNote}</p>

        {savedCourses.length === 0 ? (
          <div className="empty-state">
            <p className="empty-icon">📍</p>
            <p className="empty-title">아직 담은 코스가 없어요</p>
            <p className="empty-desc">추천 코스의 저장 버튼을 누르거나, 지도에서 나만의 코스를 만들어 보세요</p>
            <button className="empty-cta" onClick={() => navigate('/courses')}>
              코스 추천 보기
            </button>
            <button className="empty-secondary" onClick={() => navigate('/map')}>
              지도에서 직접 만들기
            </button>
          </div>
        ) : (
          <div className="saved-courses-list">
            <p className="saved-count">{savedCourses.length}개의 저장된 코스</p>
            {savedCourses.map((course) => {
              const isBookmark = course.kind === 'course';
              const content = (
                <>
                  <div className="saved-course-cover" style={{ background: getCover(course) }}>
                    <span className="saved-course-duration">{course.duration}</span>
                  </div>
                  <div className="saved-course-info">
                    <p className="saved-course-title">{course.title}</p>
                    <p className="saved-course-meta">
                      <MapPin size={12} /> {course.spots}개 스팟 · 저장일 {course.savedAt}
                    </p>
                    <div className="saved-course-actions">
                      {isBookmark ? (
                        <span className="saved-kind-badge">추천 코스</span>
                      ) : isPublished(course) ? (
                        <span className="published-badge">
                          <CheckCircle size={14} /> 공개 완료
                        </span>
                      ) : (
                        <button className="publish-btn" disabled={publishing} onClick={() => handlePublish(course)}>
                          <Globe size={14} /> 커뮤니티에 공개하기
                        </button>
                      )}
                      {!isBookmark && (
                        <button type="button" className="publish-btn" onClick={() => navigate(`/map?savedCourseId=${encodeURIComponent(course.id)}`)}>
                          <MapPin size={14} /> 지도에서 보기
                        </button>
                      )}
                    </div>
                  </div>
                  {isBookmark && <ChevronRight size={18} className="saved-course-chevron" />}
                </>
              );

              return (
                <div key={course.id} className="saved-course-card">
                  {isBookmark ? (
                    <Link to={`/course/${course.courseId}`} className="saved-course-link">
                      {content}
                    </Link>
                  ) : (
                    <div className="saved-course-link">{content}</div>
                  )}
                  <button
                    className="saved-course-delete"
                    onClick={() => handleDelete(course)}
                    aria-label={isBookmark ? '저장 취소' : '코스 삭제'}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 커스텀 확인 모달 */}
      <ConfirmModal
        {...modalConfig}
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
}

export default MyCourses;
