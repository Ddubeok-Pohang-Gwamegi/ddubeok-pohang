import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, Clock, Footprints, MapPin, Share2, Navigation, Heart, Check, Bookmark } from 'lucide-react';
import { getSpotById } from '../data/spots';
import { loadTourSpots } from '../services/tourSpots';
import { isEditorialCourse } from '../lib/courseIdentity';
import { getEditorialCover } from '../lib/editorialCourses';
import { getCourseStayDuration } from '../lib/editorialCourseTime.js';
import { buildCourseBookmark, courseBookmarkId } from '../lib/savedCourseItems';
import { useSavedCourses } from '../state/SavedCoursesProvider';
import { useSharedCourses } from '../state/SharedCoursesProvider';
import './CourseDetail.css';

const DEFAULT_COURSE_IMAGE = '/images/course-placeholder.svg';
const DEFAULT_AVATAR = '/favicon.svg';

function CourseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { courses, editorialCourses, status, refresh, toggleLike, busyIds } = useSharedCourses();
  const [toastMessage, setToastMessage] = useState('');
  const [tourSpots, setTourSpots] = useState([]);
  const { isSaved, saveCourse, removeCourse } = useSavedCourses();

  const course = courses.find((item) => String(item.id) === id)
    || editorialCourses.find((item) => String(item.id) === id || String(item.legacyId) === id);
  const isLiked = Boolean(course?.isLiked);

  // ── 투어 스팟 로드 ──
  useEffect(() => {
    if (!course?.steps?.length) return undefined;
    let cancelled = false;
    loadTourSpots()
      .then((payload) => { if (!cancelled) setTourSpots(payload.spots ?? []); })
      .catch(() => { if (!cancelled) setTourSpots([]); });
    return () => { cancelled = true; };
  }, [course?.id, course?.steps?.length]);

  // ── 스팟이 붙은 steps ──
  const resolvedSteps = useMemo(() => {
    if (!course?.steps) return [];
    return course.steps.map((step) => ({
      ...step,
      spot: step.spot || tourSpots.find((s) => s.id === step.spotId) || getSpotById(step.spotId),
    })).filter((s) => s.spot);
  }, [course?.steps, tourSpots]);

  if (!course) {
    return (
      <div className="course-detail-page">
        <button className="cd-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={22} />
        </button>
        <div style={{ padding: '80px 24px', textAlign: 'center', color: 'var(--text-light)' }}>
          {status === 'loading' ? '코스를 불러오는 중…' : status === 'error' ? '코스를 불러오지 못했어요.' : '코스 정보를 찾을 수 없습니다.'}
          {status === 'error' && <button onClick={refresh}>다시 시도</button>}
        </div>
      </div>
    );
  }

  const safeCourse = {
    ...course,
    title: course.title || '나만의 포항 뚜벅이 코스',
    description: course.description || '직접 담은 장소로 만든 코스입니다.',
    coverImage: (isEditorialCourse(course) && getEditorialCover(course, tourSpots))
      || course.coverImage || course.image || DEFAULT_COURSE_IMAGE,
    tags: Array.isArray(course.tags) ? course.tags : ['뚜벅포항'],
    duration: course.duration || '',
    walking: course.walking || '',
    steps: Array.isArray(course.steps) ? course.steps : [],
  };

  const stayDuration = isEditorialCourse(course)
    ? getCourseStayDuration(safeCourse).label
    : safeCourse.duration;
  const displayDuration = stayDuration
    ? (stayDuration.startsWith('약 ') ? stayDuration : `약 ${stayDuration}`)
    : '소요 시간 미등록';

  const isUserCourse = Boolean(course.isShared && !isEditorialCourse(course));
  const showToast = (message) => {
    setToastMessage(message);
    setTimeout(() => setToastMessage((current) => (current === message ? '' : current)), 2500);
  };

  const handleShare = () => {
    const url = `${window.location.origin}/course/${id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => showToast('링크가 클립보드에 복사되었습니다!'));
    } else {
      showToast('링크가 클립보드에 복사되었습니다!');
    }
  };

  const bookmarkId = courseBookmarkId(course.id);
  const saved = isSaved(bookmarkId);

  const handleToggleSave = async () => {
    try {
      if (saved) {
        await removeCourse(bookmarkId);
        showToast('저장한 코스에서 뺐어요');
      } else {
        await saveCourse(buildCourseBookmark(course));
        showToast('내가 담은 코스에 저장했어요');
      }
    } catch (error) {
      console.warn('[course-detail] 코스 저장 실패:', error);
      showToast('저장에 실패했어요. 잠시 후 다시 시도해 주세요.');
    }
  };

  const routeSteps = resolvedSteps;

  return (
    <div className="course-detail-page">
      {/* ── 히어로 이미지 ── */}
      <div
        className="cd-hero"
        style={{ backgroundImage: `url(${safeCourse.coverImage})` }}
      >
        <div className="cd-hero-overlay">
          <button className="cd-back-btn" onClick={() => navigate(-1)}>
            <ArrowLeft size={22} />
          </button>
        </div>
      </div>

      {/* ── 본문 카드 ── */}
      <div className="cd-body">
        {/* 태그 */}
        <div className="cd-hero-badges-inline">
          {safeCourse.tags.map((tag) => (
            <span key={tag} className="cd-tag-inline">#{tag}</span>
          ))}
        </div>

        {/* 작성자 정보 (유저 코스인 경우) */}
        {isUserCourse && (
          <div className="cd-author-row">
            <img src={safeCourse.authorAvatar || DEFAULT_AVATAR} alt={safeCourse.author || '작성자'} className="cd-author-avatar" />
            <div className="cd-author-info">
              <span className="cd-author-name">{safeCourse.author || '뚜벅이 여행자'}</span>
              <span className="cd-author-time">공유한 코스 · {safeCourse.createdAt || safeCourse.savedAt || '방금 전'}</span>
            </div>
            <div className="cd-social-btns">
              <button
                className={`cd-action-btn ${isLiked ? 'liked' : ''}`}
                disabled={busyIds.has(course.id)}
                aria-pressed={isLiked}
                aria-label="좋아요"
                onClick={async () => { try { await toggleLike(course.id); } catch (reason) { showToast(reason.message); } }}
              >
                <Heart size={18} className={isLiked ? 'fill-heart' : ''} />
                <span>{Number(safeCourse.likes ?? 0)}</span>
              </button>
            </div>
          </div>
        )}

        {/* 제목 & 설명 */}
        <h1 className="cd-title">{safeCourse.title}</h1>
        {safeCourse.subtitle && <p className="cd-subtitle">{safeCourse.subtitle}</p>}
        {safeCourse.description && <p className="cd-desc">{safeCourse.description}</p>}

        {/* 메타 정보 */}
        <div className="cd-meta-grid">
          <div className="cd-meta-item">
            <Clock size={18} />
            <span className="cd-meta-label">{isEditorialCourse(course) ? '추천 체류 시간' : '소요 시간'}</span>
            <span className="cd-meta-value">{displayDuration}</span>
          </div>
          {safeCourse.walking && <div className="cd-meta-item">
            <Footprints size={18} />
            <span className="cd-meta-label">걷기 안내</span>
            <span className="cd-meta-value">{safeCourse.walking}</span>
          </div>}
        </div>
        {isEditorialCourse(course) && <p className="cd-duration-notice">※ 장소별 체류시간 기준이며, 이동은 아래 실제 길찾기에서 확인하세요.</p>}

        {/* 검증된 절약 정보 */}
        {safeCourse.savedCost && (
          <div className="cd-saving-badge">
            <span>💡</span>
            <span>{safeCourse.savedCost}</span>
          </div>
        )}

        {/* ── 코스 타임라인 ── */}
        <h2 className="cd-section-title">코스 경로</h2>
        <div className="cd-timeline">
          {routeSteps.map((step, idx) => {
            const spot = step.spot;
            const isLast = idx === routeSteps.length - 1;
            if (!spot) return null;
            const nextSpot = !isLast ? routeSteps[idx + 1]?.spot : null;
            return (
              <div key={step.spotId} className="cd-timeline-item">
                {/* 순서 번호 & 라인 */}
                <div className="cd-timeline-left">
                  <div className="cd-step-num">{step.order}</div>
                  {!isLast && <div className="cd-timeline-line" />}
                </div>

                {/* 스팟 정보 */}
                <div className="cd-step-content">
                  <Link
                    to={`/poi/${spot.id}?name=${encodeURIComponent(spot.name || '')}${spot.lat != null && spot.lng != null && Number.isFinite(spot.lat) && Number.isFinite(spot.lng) ? `&lat=${spot.lat}&lng=${spot.lng}` : ''}`}
                    state={{ spot }}
                    className="cd-spot-card"
                  >
                    {spot.image ? (
                      <img src={spot.image} alt={spot.name} className="cd-spot-img" />
                    ) : (
                      <div className="cd-spot-img cd-spot-img-placeholder">
                        <MapPin size={22} />
                      </div>
                    )}
                    <div className="cd-spot-info">
                      <h3>{spot.name}</h3>
                      <p className="cd-spot-address">
                        <MapPin size={12} />{spot.address}
                      </p>
                      <span className="cd-spot-duration">{step.duration}</span>
                    </div>
                  </Link>

                  {/* 다음 장소까지 실제 길찾기 링크 (이동시간 숫자는 표시하지 않음) */}
                  {!isLast && nextSpot && (
                    <div className="cd-route-link-wrap">
                      <Link
                        to={`/route?from=${encodeURIComponent(spot.id)}&to=${encodeURIComponent(nextSpot.id)}&at=now&returnTo=${encodeURIComponent(`/course/${course.id}`)}`}
                        className="cd-route-link"
                      >
                        다음 장소까지 실제 길찾기 →
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── 하단 고정 바 ── */}
      <div className="cd-sticky-footer">
        <button className="cd-share-btn" onClick={handleShare}>
          <Share2 size={20} />
        </button>
        <button
          className={`cd-save-btn ${saved ? 'saved' : ''}`}
          onClick={handleToggleSave}
          aria-pressed={saved}
          aria-label={saved ? '저장 취소' : '코스 저장'}
        >
          <Bookmark size={20} />
        </button>
        <Link
          to={`/map?courseId=${course.id}`}
          className="cd-start-btn"
        >
          <Navigation size={20} />
          지도에서 코스 보기
        </Link>
      </div>

      {/* 공유 토스트 */}
      <div className={`cd-toast ${toastMessage ? 'show' : ''}`}>
        <Check size={16} />
        <span>{toastMessage}</span>
      </div>
    </div>
  );
}

export default CourseDetail;
