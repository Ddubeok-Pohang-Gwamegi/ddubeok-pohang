import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPin, Trash2, Globe, CheckCircle, ChevronRight, Cloud, Smartphone } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../state/AuthProvider';
import { useSavedCourses } from '../state/SavedCoursesProvider';
import './ProfileSubPage.css';

const DEFAULT_AUTHOR_AVATAR = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=150';
const CUSTOM_COVER = 'linear-gradient(135deg, #0055d4, #0099ff)';

function readPublishedIds() {
  try {
    const pubs = JSON.parse(localStorage.getItem('publishedCourses') || '[]');
    // 이전 버전은 숫자 id로 공개했으므로 custom- 접두 형태도 함께 등록한다.
    return new Set(pubs.flatMap((p) => [String(p.id), `custom-${p.id}`]));
  } catch {
    return new Set();
  }
}

function getCover(course) {
  if (course.kind === 'course' && course.coverImage) {
    return `linear-gradient(to bottom, rgba(15,23,42,0), rgba(15,23,42,0.55)), url('${course.coverImage}') center/cover`;
  }
  return course.coverColor || CUSTOM_COVER;
}

function MyCourses() {
  const navigate = useNavigate();
  const { isLoggedIn, displayName, avatarUrl } = useAuth();
  const { savedCourses, removeCourse, storage, syncing } = useSavedCourses();
  const [publishedIds, setPublishedIds] = useState(readPublishedIds);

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
        : '이 코스를 삭제하시겠습니까? 삭제된 코스는 복구할 수 없습니다.',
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
    if (publishedIds.has(course.id)) return;

    setModalConfig({
      isOpen: true,
      title: '코스 공개하기',
      desc: '이 코스를 커뮤니티에 공개하시겠습니까? 다른 유저들이 볼 수 있게 됩니다.',
      confirmText: '공개하기',
      isDanger: false,
      onConfirm: () => {
        try {
          const pubStr = localStorage.getItem('publishedCourses');
          const pubs = pubStr ? JSON.parse(pubStr) : [];

          // 퍼블리싱을 위해 필요한 메타데이터 추가 (유저 정보 등)
          const publishedCourse = {
            ...course,
            author: isLoggedIn ? displayName : '나 (뚜벅이 여행자)',
            authorAvatar: avatarUrl || DEFAULT_AUTHOR_AVATAR,
            createdAt: '방금 전',
            description: '내가 직접 만든 코스입니다.',
            walking: '보통',
            difficulty: '보통',
            tags: ['내코스', '뚜벅포항'],
            spotsCount: course.spots,
            likes: 0,
            comments: 0
          };

          pubs.unshift(publishedCourse);
          localStorage.setItem('publishedCourses', JSON.stringify(pubs));

          setPublishedIds(prev => {
            const newSet = new Set(prev);
            newSet.add(course.id);
            return newSet;
          });

          alert('코스가 성공적으로 공개되었습니다!');
        } catch (e) {
          console.error('Failed to publish', e);
          alert('코스 공개에 실패했습니다.');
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
                      ) : publishedIds.has(course.id) ? (
                        <span className="published-badge">
                          <CheckCircle size={14} /> 공개 완료
                        </span>
                      ) : (
                        <button className="publish-btn" onClick={() => handlePublish(course)}>
                          <Globe size={14} /> 커뮤니티에 공개하기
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
