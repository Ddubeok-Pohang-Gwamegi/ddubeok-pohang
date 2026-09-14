import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Clock, CreditCard, Footprints, ChevronRight, Heart, MessageCircle, MoreHorizontal, X, Plus, Bookmark, SlidersHorizontal, Sparkles } from 'lucide-react';
import { ALL_COURSES, getAllUserCourses } from '../data/courses';
import { getSpotById } from '../data/spots';
import { loadWalkingCourses } from '../services/supplementaryApis';
import { readCourseConditions, recommendCourses } from '../lib/courseRecommendation';
import { buildCourseBookmark, courseBookmarkId } from '../lib/savedCourseItems';
import { useSavedCourses } from '../state/SavedCoursesProvider';
import './Courses.css';

const DEFAULT_COURSE_IMAGE = 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=800';
const DEFAULT_AVATAR = 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=150';

function getCourseTags(course) {
  return Array.isArray(course?.tags) ? course.tags : ['뚜벅포항'];
}

function getCourseCover(course) {
  return course?.coverImage || course?.image || DEFAULT_COURSE_IMAGE;
}

function getCourseSpotCount(course) {
  return course?.spotsCount ?? course?.spots ?? course?.steps?.length ?? 0;
}

function Courses() {
  const [activeTab, setActiveTab] = useState('ai');
  const [likedCourses, setLikedCourses] = useState({});
  const [showCommentModal, setShowCommentModal] = useState(false);
  const [walkingCourses, setWalkingCourses] = useState([]);
  const [walkingStatus, setWalkingStatus] = useState('loading');
  const { isSaved, saveCourse, removeCourse } = useSavedCourses();
  const [conditions] = useState(readCourseConditions);

  const recommendations = useMemo(() => (
    conditions
      ? recommendCourses(ALL_COURSES, conditions)
      : ALL_COURSES.map((course) => ({ course, score: null, reasons: [] }))
  ), [conditions]);

  const conditionChips = conditions
    ? [
      conditions.startPoint,
      conditions.duration,
      conditions.walkingPreference,
      ...conditions.atmosphere.map((tag) => `#${tag}`),
    ].filter(Boolean)
    : [];

  const toggleSave = async (course, e) => {
    e.preventDefault();
    e.stopPropagation();
    const bookmarkId = courseBookmarkId(course.id);
    try {
      if (isSaved(bookmarkId)) await removeCourse(bookmarkId);
      else await saveCourse(buildCourseBookmark(course));
    } catch (error) {
      alert(`코스 저장에 실패했습니다.\n${error.message}`);
    }
  };

  useEffect(() => {
    let cancelled = false;
    loadWalkingCourses()
      .then((payload) => {
        if (cancelled) return;
        setWalkingCourses(payload.courses ?? []);
        setWalkingStatus('ready');
      })
      .catch(() => {
        if (!cancelled) setWalkingStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const toggleLike = (id, e) => {
    e.preventDefault();
    setLikedCourses(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const openComments = (id, e) => {
    e.preventDefault();
    setShowCommentModal(true);
  };
  return (
    <div className="courses-page">
      <div className="courses-header">
        <h1>코스 추천</h1>
        <p>포항과메기가 제안하는 맞춤 코스와 유저들의 코스를 만나보세요.</p>
        
        {/* 탭 네비게이션 */}
        <div className="courses-tabs">
          <button 
            className={`tab-btn ${activeTab === 'ai' ? 'active' : ''}`}
            onClick={() => setActiveTab('ai')}
          >
            🤖 AI 맞춤 추천
          </button>
          <button 
            className={`tab-btn ${activeTab === 'user' ? 'active' : ''}`}
            onClick={() => setActiveTab('user')}
          >
            👥 유저 공유 코스
          </button>
        </div>
      </div>

      {activeTab === 'ai' && (
        conditions ? (
          <div className="recommend-summary">
            <div className="recommend-summary-text">
              <p className="recommend-summary-title">
                <Sparkles size={16} /> 내 조건에 맞춘 추천 순서예요
              </p>
              <div className="recommend-chips">
                {conditionChips.map((chip) => (
                  <span key={chip} className="recommend-chip">{chip}</span>
                ))}
              </div>
            </div>
            <Link to="/conditions" className="recommend-edit-btn">
              <SlidersHorizontal size={14} /> 조건 바꾸기
            </Link>
          </div>
        ) : (
          <Link to="/conditions" className="recommend-summary recommend-cta">
            <div className="recommend-summary-text">
              <p className="recommend-summary-title">
                <Sparkles size={16} /> 나에게 맞는 코스 찾기
              </p>
              <p className="recommend-summary-desc">
                출발지·여행 시간·걷기 성향·분위기만 고르면 잘 맞는 순서로 추천해 드려요.
              </p>
            </div>
            <ChevronRight size={20} />
          </Link>
        )
      )}

      <div className="courses-list">
        {activeTab === 'ai' ? (
          <>
          {recommendations.map(({ course, score, reasons }, rank) => {
          // 경로 텍스트: step의 spotId로 스팟 이름 조회
          const routeText = course.steps
            .map((step) => getSpotById(step.spotId)?.name ?? '?')
            .join(' → ');
          const saved = isSaved(courseBookmarkId(course.id));

          return (
            <Link
              to={`/course/${course.id}`}
              key={course.id}
              className="course-card"
            >
              {/* 커버 이미지 */}
              <div
                className="course-img"
                style={{
                  background: `linear-gradient(to bottom, rgba(15,23,42,0.1), rgba(15,23,42,0.65)), url('${getCourseCover(course)}') center/cover`,
                }}
              >
                <div className="course-tags">
                  {getCourseTags(course).map((tag) => (
                    <span key={tag} className="tag">
                      #{tag}
                    </span>
                  ))}
                </div>
                <span className={`difficulty-badge diff-${course.difficulty}`}>
                  {course.difficulty}
                </span>
                <button
                  type="button"
                  className={`course-save-btn ${saved ? 'saved' : ''}`}
                  onClick={(e) => toggleSave(course, e)}
                  aria-pressed={saved}
                  aria-label={saved ? '저장 취소' : '코스 저장'}
                >
                  <Bookmark size={18} />
                </button>
              </div>

              {/* 코스 정보 */}
              <div className="course-content">
                {score != null && (
                  <div className="match-row">
                    <span className={`match-score ${rank === 0 ? 'best' : ''}`}>
                      {rank === 0 ? '가장 잘 맞아요 · ' : ''}일치도 {score}%
                    </span>
                    {reasons.map((reason) => (
                      <span key={reason} className="match-reason">{reason}</span>
                    ))}
                  </div>
                )}
                <div className="course-title-row">
                  <h2>{course.title}</h2>
                  <ChevronRight size={20} className="course-arrow" />
                </div>
                <p className="course-subtitle">{course.subtitle}</p>

                <div className="route">
                  <MapPin size={14} />
                  <span className="route-text">{routeText}</span>
                </div>

                {course.savedCost && (
                  <div className="saved-cost-badge">
                    <span className="saved-cost-icon">💡</span>
                    <span className="saved-cost-text">{course.savedCost}</span>
                  </div>
                )}

                <div className="course-details">
                  <div className="detail-item">
                    <Clock size={16} />
                    <span>{course.duration}</span>
                  </div>
                  <div className="detail-item">
                    <CreditCard size={16} />
                    <span>{course.cost}</span>
                  </div>
                  <div className="detail-item">
                    <Footprints size={16} />
                    <span>{course.walking}</span>
                  </div>
                </div>
              </div>
            </Link>
          );
        })}
          <section className="walking-course-section">
            <div className="walking-course-heading">
              <h2>포항 걷기 코스</h2>
              <p>바다를 따라 길게 걷고 싶은 여행자를 위한 코스예요.</p>
            </div>
            {walkingStatus === 'loading' && <p className="walking-course-message">걷기 코스를 불러오는 중입니다.</p>}
            {walkingStatus === 'error' && <p className="walking-course-message">걷기 코스를 불러오지 못했습니다.</p>}
            <div className="walking-course-list">
              {walkingCourses.map((course) => (
                <article key={course.courseId} className="walking-course-card">
                  <div className="walking-course-title-row">
                    <h3>{course.name}</h3>
                    <span>{course.difficultyLevel === 1 ? '가볍게' : course.difficultyLevel === 2 ? '적당히' : '도전'}</span>
                  </div>
                  <p>{course.summary || course.description || '코스 정보를 확인해 보세요.'}</p>
                  <div className="walking-course-meta">
                    <span><MapPin size={14} /> {course.distanceKm}km</span>
                    <span><Clock size={14} /> 약 {Math.round(course.durationMinutes / 60)}시간</span>
                    <span><Footprints size={14} /> 걷기길</span>
                  </div>
                </article>
              ))}
            </div>
          </section>
          </>
        ) : (
          getAllUserCourses().map((course) => {
            const isLiked = likedCourses[course.id];
            const likeCount = Number(course.likes ?? 0);
            const commentCount = Number(course.comments ?? 0);
            return (
              <Link to={`/course/${course.id}`} key={course.id} className="course-card user-card-style">
                {/* 작성자 정보 헤더 */}
                <div className="user-card-header">
                  <img src={course.authorAvatar || DEFAULT_AVATAR} alt="작성자" className="author-avatar" />
                  <div className="author-info">
                    <span className="author-name">{course.author || '뚜벅이 여행자'}</span>
                    <span className="author-time">{course.createdAt || course.savedAt || '방금 전'}</span>
                  </div>
                  <button className="more-btn" onClick={(e) => e.preventDefault()}>
                    <MoreHorizontal size={18} />
                  </button>
                </div>

                {/* 커버 이미지 */}
                <div
                  className="course-img user-course-img"
                  style={{
                    background: `linear-gradient(to bottom, rgba(15,23,42,0), rgba(15,23,42,0.4)), url('${getCourseCover(course)}') center/cover`,
                  }}
                >
                  <div className="course-tags">
                    {getCourseTags(course).map((tag) => (
                      <span key={tag} className="tag">#{tag}</span>
                    ))}
                  </div>
                </div>

                {/* 코스 정보 */}
                <div className="course-content">
                  <h2 className="user-course-title">{course.title || '나만의 포항 뚜벅이 코스'}</h2>
                  <p className="user-course-desc">{course.description || '직접 담은 장소로 만든 코스입니다.'}</p>
                  
                  <div className="user-course-meta">
                    <MapPin size={13} />
                    <span>스팟 {getCourseSpotCount(course)}개 포함</span>
                  </div>
                </div>

                {/* 하단 액션 바 */}
                <div className="user-card-actions">
                  <button 
                    className={`action-btn like-btn ${isLiked ? 'liked' : ''}`}
                    onClick={(e) => toggleLike(course.id, e)}
                  >
                    <Heart size={20} className={isLiked ? 'fill-heart' : ''} />
                    <span>{likeCount + (isLiked ? 1 : 0)}</span>
                  </button>
                  <button 
                    className="action-btn comment-btn"
                    onClick={(e) => openComments(course.id, e)}
                  >
                    <MessageCircle size={20} />
                    <span>{commentCount}</span>
                  </button>
                </div>
              </Link>
            );
          })
        )}
      </div>

      {/* 코스 공유하기 FAB (유저 탭에서만 표시) */}
      {activeTab === 'user' && (
        <button className="fab-create-course">
          <Plus size={24} />
          <span>코스 공유하기</span>
        </button>
      )}

      {/* 댓글 모달 (BottomSheet) */}
      {showCommentModal && (
        <div className="comment-modal-overlay" onClick={() => setShowCommentModal(false)}>
          <div className="comment-modal-sheet" onClick={e => e.stopPropagation()}>
            <div className="comment-modal-header">
              <h3>댓글</h3>
              <button className="close-sheet-btn" onClick={() => setShowCommentModal(false)}>
                <X size={20} />
              </button>
            </div>
            
            <div className="comment-list">
              <div className="comment-item">
                <div className="comment-avatar" style={{ background: '#fef08a' }}>현</div>
                <div className="comment-body">
                  <p className="comment-author">현지인추천 <span className="comment-time">1시간 전</span></p>
                  <p className="comment-text">여기 진짜 로컬 찐맛집 루트네요 ㅋㅋㅋ 저도 맨날 이 코스로 다녀요.</p>
                </div>
              </div>
              <div className="comment-item">
                <div className="comment-avatar" style={{ background: '#bfdbfe' }}>T</div>
                <div className="comment-body">
                  <p className="comment-author">Traveler01 <span className="comment-time">30분 전</span></p>
                  <p className="comment-text">감사합니다! 내일 당장 이렇게 다녀와봐야겠어요.</p>
                </div>
              </div>
            </div>

            <div className="comment-input-area">
              <input type="text" placeholder="댓글을 입력하세요..." className="comment-input" />
              <button className="comment-submit-btn">등록</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default Courses;
