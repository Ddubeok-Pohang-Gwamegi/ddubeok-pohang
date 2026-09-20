import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPin, Trash2, CheckCircle, ChevronRight, Cloud, Smartphone } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../state/AuthProvider';
import { useSavedCourses } from '../state/SavedCoursesProvider';
import './ProfileSubPage.css';

import { useSharedCourses } from '../state/SharedCoursesProvider';
import { goBackOr } from '../lib/navigation';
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
  const { courses, refresh: refreshSharedCourses } = useSharedCourses();
  const { savedCourses, removeCourse, storage, syncing, error: storageError, retry } = useSavedCourses();
  const publishedCourseFor = (course) => courses.find((published) => (
    published.creatorId === user?.id && published.sourceKey === course.id
  )) ?? null;
  const isPublished = (course) => Boolean(publishedCourseFor(course));

  const [modalConfig, setModalConfig] = useState({
    isOpen: false,
    title: '',
    desc: '',
    confirmText: '',
    isDanger: false,
    onConfirm: () => {}
  });

  const handleDelete = (course, event) => {
    event?.stopPropagation();
    const isBookmark = course.kind === 'course';
    setModalConfig({
      isOpen: true,
      title: isBookmark ? '저장 취소' : '코스 삭제',
      desc: isBookmark
        ? '저장 목록에서 뺄까요? 코스 추천 화면에서 언제든 다시 담을 수 있어요.'
        : isPublished(course)
          ? '이 코스를 삭제하면 커뮤니티에 공개한 코스도 함께 삭제됩니다.\n받은 좋아요와 공개 정보도 함께 삭제되며 복구할 수 없습니다.'
          : '이 코스를 삭제할까요? 삭제한 코스는 복구할 수 없습니다.',
      confirmText: isBookmark ? '빼기' : '삭제하기',
      isDanger: true,
      onConfirm: async () => {
        try {
          await removeCourse(course.id);
          if (!isBookmark) await refreshSharedCourses();
        } catch (error) {
          alert(`삭제하지 못했습니다.\n${error.message}`);
        }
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

  const openSavedCourse = (course) => {
    const publication = publishedCourseFor(course);
    navigate(publication
      ? `/course/${encodeURIComponent(publication.id)}`
      : `/profile/my-courses/${encodeURIComponent(course.id)}`);
  };

  const goBack = () => {
    goBackOr(navigate, '/profile');
  };

  return (
    <div className="sub-page">
      <div className="sub-header">
        <button className="sub-back-btn" onClick={goBack} aria-label="뒤로가기">
          <ArrowLeft size={22} />
        </button>
        <h1>내가 담은 코스</h1>
        <div />
      </div>

      <div className="sub-content">
        <p className={`saved-storage-note ${storage}`}>{storageNote}</p>

        {storageError ? (
          <div className="empty-state" role="alert">
            <p>저장한 코스를 불러오지 못했어요.</p>
            <p>{storageError}</p>
            <button className="empty-cta" onClick={retry}>다시 불러오기</button>
          </div>
        ) : syncing ? <p role="status">저장한 코스를 불러오는 중이에요…</p> : savedCourses.length === 0 ? (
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
                        <span className="saved-kind-badge">직접 만든 코스</span>
                      )}
                    </div>
                  </div>
                  <ChevronRight size={18} className="saved-course-chevron" />
                </>
              );

              return (
                <div key={course.id} className={`saved-course-card ${isBookmark ? '' : 'is-openable'}`}>
                  {isBookmark ? (
                    <Link to={`/course/${course.courseId}`} className="saved-course-link">
                      {content}
                    </Link>
                  ) : (
                    <div
                      className="saved-course-link"
                      role="link"
                      tabIndex={0}
                      onClick={() => openSavedCourse(course)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault();
                          openSavedCourse(course);
                        }
                      }}
                    >
                      {content}
                    </div>
                  )}
                  <button
                    className="saved-course-delete"
                    onClick={(event) => handleDelete(course, event)}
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
