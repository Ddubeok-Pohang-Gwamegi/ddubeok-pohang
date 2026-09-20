import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MapPin, Clock, Footprints, ChevronRight, Heart, Plus, Bookmark, SlidersHorizontal, Sparkles } from 'lucide-react';
import { getSpotById } from '../data/spots';
import { loadTourSpots } from '../services/tourSpots';
import { recommendCourses } from '../lib/courseRecommendation';
import { usePreferences } from '../state/PreferencesProvider';
import { getEditorialCover } from '../lib/editorialCourses';
import { getCourseStayDuration } from '../lib/editorialCourseTime.js';
import { buildCourseBookmark, courseBookmarkId } from '../lib/savedCourseItems';
import { isEditorialCourse } from '../lib/courseIdentity';
import { useSavedCourses } from '../state/SavedCoursesProvider';
import { useSharedCourses } from '../state/SharedCoursesProvider';
import './Courses.css';

const DEFAULT_COURSE_IMAGE = '/images/course-placeholder.svg';
const DEFAULT_AVATAR = '/favicon.svg';

function getCourseTags(course) {
  return Array.isArray(course?.tags) ? course.tags : ['뚜벅포항'];
}

function getCourseSpotCount(course) {
  return course?.spotsCount ?? course?.spots ?? course?.steps?.length ?? 0;
}

function Courses() {
  const [activeTab, setActiveTab] = useState('recommended');
  const navigate = useNavigate();
  const { courses, editorialCourses, status, error, refresh, toggleLike: persistLike, busyIds } = useSharedCourses();
  const [tourSpots, setTourSpots] = useState([]);
  const { isSaved, saveCourse, removeCourse } = useSavedCourses();
  const { courseConditions: conditions } = usePreferences();

  const userCourses = useMemo(() => courses.filter((course) => !isEditorialCourse(course)), [courses]);
  const recommendations = useMemo(() => (
    conditions
      ? recommendCourses(editorialCourses, conditions)
      : editorialCourses.map((course) => ({ course, score: null, reasons: [] }))
  ), [conditions, editorialCourses]);

  useEffect(() => {
    if (!editorialCourses.length) return undefined;
    let cancelled = false;
    loadTourSpots()
      .then((payload) => { if (!cancelled) setTourSpots(payload.spots ?? []); })
      .catch(() => { if (!cancelled) setTourSpots([]); });
    return () => { cancelled = true; };
  }, [editorialCourses.length]);

  const conditionChips = conditions
    ? [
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
    } catch (err) {
      alert(`코스 저장에 실패했습니다.\n${err.message}`);
    }
  };

  const toggleLike = async (id, e) => {
    e.preventDefault();
    e.stopPropagation();
    try { await persistLike(id); } catch (reason) { alert(reason.message); }
  };

  return (
    <div className="courses-page">
      <div className="courses-header">
        <h1>코스 추천</h1>
        <p>뚜벅포항이 제안하는 맞춤 코스와 유저들의 코스를 만나보세요.</p>
        
        {/* 탭 네비게이션 */}
        <div className="courses-tabs">
          <button 
            className={`tab-btn ${activeTab === 'recommended' ? 'active' : ''}`}
            onClick={() => setActiveTab('recommended')}
          >
            추천 코스
          </button>
          <button 
            className={`tab-btn ${activeTab === 'user' ? 'active' : ''}`}
            onClick={() => setActiveTab('user')}
          >
            유저 코스
          </button>
        </div>
      </div>

      {activeTab === 'recommended' && (
        conditions ? (
          <div className="recommend-summary">
            <div className="recommend-summary-text">
              <p className="recommend-summary-title">
                <Sparkles size={16} /> 선택한 조건을 참고해 정렬했어요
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
                <Sparkles size={16} /> 추천 코스 살펴보기
              </p>
              <p className="recommend-summary-desc">
                여행 시간·걷기 성향·분위기로 맞춤 추천 코스를 둘러보세요.
              </p>
            </div>
            <ChevronRight size={20} />
          </Link>
        )
      )}

      {activeTab === 'user' && <div className="user-courses-state" role="status">
        {status === 'loading' && <p>공유 코스를 불러오는 중…</p>}
        {status === 'error' && <p>공유 코스를 불러오지 못했어요. {error} <button onClick={refresh}>다시 시도</button></p>}
        {status === 'ready' && !userCourses.length && (
          <div className="user-course-empty">
            <p>아직 공유된 코스가 없어요. 내 코스를 공유해 첫 번째 여행 이야기를 남겨보세요.</p>
            <button className="share-my-course-btn share-my-course-btn-empty" onClick={() => navigate('/profile/my-courses')}>
              <Plus size={20} /> 내 코스 공유하기
            </button>
          </div>
        )}
        {status === 'ready' && userCourses.length > 0 && (
          <div className="user-courses-toolbar">
            <h2>공유 코스</h2>
            <button className="share-my-course-btn" onClick={() => navigate('/profile/my-courses')}>
              <Plus size={18} /> 내 코스 공유하기
            </button>
          </div>
        )}
      </div>}
      {activeTab === 'recommended' && <div role="status">
        {status === 'error' && <p>등록된 코스를 불러오지 못해 기본 추천 코스를 표시합니다. {error} <button onClick={refresh}>다시 시도</button></p>}
        {conditions && recommendations.isFallback && (
          <div className="recommend-fallback-notice" style={{ padding: '12px 16px', background: '#f8fafc', borderRadius: '12px', border: '1px solid #e2e8f0', color: '#64748b', fontSize: '13px', margin: '8px 0 16px' }}>
            모든 조건을 만족하는 코스가 없어 비슷한 코스를 보여드려요.
          </div>
        )}
      </div>}

      <div className="courses-list">
        {activeTab === 'recommended' ? (
          <>
          {recommendations.map(({ course, reasons }) => {
            const routeText = (course.steps ?? [])
              .map((step) => step.spot?.name || tourSpots.find((spot) => spot.id === step.spotId)?.name || getSpotById(step.spotId)?.name || '장소 정보 확인 중')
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
                    background: `linear-gradient(to bottom, rgba(15,23,42,0.1), rgba(15,23,42,0.65)), url('${getEditorialCover(course, tourSpots)}') center/cover`,
                  }}
                >
                  <div className="course-tags">
                    {getCourseTags(course).map((tag) => (
                      <span key={tag} className="tag">
                        #{tag}
                      </span>
                    ))}
                  </div>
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
                  {reasons.length > 0 && (
                    <div className="match-row">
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
                      <span>{isEditorialCourse(course) ? `체류 ${getCourseStayDuration(course).label}` : course.duration || '소요 시간 미등록'}</span>
                    </div>
                    {course.walking && <div className="detail-item">
                      <Footprints size={16} />
                      <span>{course.walking}</span>
                    </div>}
                  </div>
                </div>
              </Link>
            );
          })}
          </>
        ) : (
          userCourses.map((course) => {
            const isLiked = course.isLiked;
            const likeCount = Number(course.likes ?? 0);
            return (
              <Link to={`/course/${course.id}`} key={course.id} className="course-card user-card-style">
                {/* 작성자 정보 헤더 */}
                <div className="user-card-header">
                  <img src={course.authorAvatar || DEFAULT_AVATAR} alt="작성자" className="author-avatar" />
                  <div className="author-info">
                    <span className="author-name">{course.author || '뚜벅이 여행자'}</span>
                    <span className="author-time">{course.createdAt || course.savedAt || '방금 전'}</span>
                  </div>
                </div>

                {/* 커버 이미지 */}
                <div
                  className="course-img user-course-img"
                  style={{
                    background: `linear-gradient(to bottom, rgba(15,23,42,0), rgba(15,23,42,0.4)), url('${course.coverImage || course.image || DEFAULT_COURSE_IMAGE}') center/cover`,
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
                    disabled={busyIds.has(course.id)} aria-pressed={isLiked} aria-label="좋아요"
                  >
                    <Heart size={20} className={isLiked ? 'fill-heart' : ''} />
                    <span>{likeCount}</span>
                  </button>
                </div>
              </Link>
            );
          })
        )}
      </div>

    </div>
  );
}

export default Courses;
