import { useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { ArrowLeft, Clock, CreditCard, Footprints, MapPin, Share2, Navigation, Heart, MessageCircle, Bus, PersonStanding, Check } from 'lucide-react';
import { getCourseById } from '../data/courses';
import { getSpotById } from '../data/spots';
import './CourseDetail.css';

const TRANSIT_ICON = {
  bus: <Bus size={14} />,
  walk: <PersonStanding size={14} />,
};

function CourseDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [isLiked, setIsLiked] = useState(false);
  const [showShareToast, setShowShareToast] = useState(false);

  const course = getCourseById(id);

  if (!course) {
    return (
      <div className="course-detail-page">
        <button className="cd-back-btn" onClick={() => navigate(-1)}>
          <ArrowLeft size={22} />
        </button>
        <div style={{ padding: '80px 24px', textAlign: 'center', color: 'var(--text-light)' }}>
          코스 정보를 찾을 수 없습니다.
        </div>
      </div>
    );
  }

  const isUserCourse = course.id >= 100;
  const difficultyColor = {
    '쉬움': '#10b981',
    '보통': '#f59e0b',
    '어려움': '#ef4444',
  }[course.difficulty] ?? '#64748b';

  const handleShare = () => {
    const url = `${window.location.origin}/course/${id}`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(() => {
        setShowShareToast(true);
        setTimeout(() => setShowShareToast(false), 2500);
      });
    } else {
      setShowShareToast(true);
      setTimeout(() => setShowShareToast(false), 2500);
    }
  };

  const routeSteps = course.steps ?? [];

  return (
    <div className="course-detail-page">
      {/* ── 히어로 이미지 ── */}
      <div
        className="cd-hero"
        style={{ backgroundImage: `url(${course.coverImage})` }}
      >
        <div className="cd-hero-overlay">
          <button className="cd-back-btn" onClick={() => navigate(-1)}>
            <ArrowLeft size={22} />
          </button>
        </div>
      </div>

      {/* ── 본문 카드 ── */}
      <div className="cd-body">
        {/* 태그 및 난이도 배지 (body 상단으로 이동) */}
        <div className="cd-hero-badges-inline">
          {course.tags?.map(tag => (
            <span key={tag} className="cd-tag-inline">#{tag}</span>
          ))}
          <span className="cd-difficulty-badge-inline" style={{ background: difficultyColor }}>
            {course.difficulty}
          </span>
        </div>
        {/* 작성자 정보 (유저 코스인 경우) */}
        {isUserCourse && course.author && (
          <div className="cd-author-row">
            <img src={course.authorAvatar} alt={course.author} className="cd-author-avatar" />
            <div className="cd-author-info">
              <span className="cd-author-name">{course.author}</span>
              <span className="cd-author-time">공유한 코스 · {course.createdAt}</span>
            </div>
            <div className="cd-social-btns">
              <button
                className={`cd-action-btn ${isLiked ? 'liked' : ''}`}
                onClick={() => setIsLiked(v => !v)}
              >
                <Heart size={18} className={isLiked ? 'fill-heart' : ''} />
                <span>{(course.likes ?? 0) + (isLiked ? 1 : 0)}</span>
              </button>
              <Link to="#" className="cd-action-btn">
                <MessageCircle size={18} />
                <span>{course.comments ?? 0}</span>
              </Link>
            </div>
          </div>
        )}

        {/* 제목 & 설명 */}
        <h1 className="cd-title">{course.title}</h1>
        {course.subtitle && <p className="cd-subtitle">{course.subtitle}</p>}
        {course.description && <p className="cd-desc">{course.description}</p>}

        {/* 메타 정보 */}
        <div className="cd-meta-grid">
          <div className="cd-meta-item">
            <Clock size={18} />
            <span className="cd-meta-label">소요 시간</span>
            <span className="cd-meta-value">{course.duration}</span>
          </div>
          <div className="cd-meta-item">
            <CreditCard size={18} />
            <span className="cd-meta-label">예상 비용</span>
            <span className="cd-meta-value">{course.cost}</span>
          </div>
          <div className="cd-meta-item">
            <Footprints size={18} />
            <span className="cd-meta-label">도보 난이도</span>
            <span className="cd-meta-value">{course.walking}</span>
          </div>
        </div>

        {/* 절약 배지 (AI 코스인 경우) */}
        {course.savedCost && (
          <div className="cd-saving-badge">
            <span>💡</span>
            <span>{course.savedCost}</span>
          </div>
        )}

        {/* ── 코스 타임라인 ── */}
        <h2 className="cd-section-title">코스 경로</h2>
        <div className="cd-timeline">
          {routeSteps.map((step, idx) => {
            const spot = getSpotById(step.spotId);
            const isLast = idx === routeSteps.length - 1;
            if (!spot) return null;
            return (
              <div key={step.spotId} className="cd-timeline-item">
                {/* 순서 번호 & 라인 */}
                <div className="cd-timeline-left">
                  <div className="cd-step-num">{step.order}</div>
                  {!isLast && <div className="cd-timeline-line" />}
                </div>

                {/* 스팟 정보 */}
                <div className="cd-step-content">
                  <Link to={`/poi/${spot.id}`} className="cd-spot-card">
                    <img src={spot.image} alt={spot.name} className="cd-spot-img" />
                    <div className="cd-spot-info">
                      <h3>{spot.name}</h3>
                      <p className="cd-spot-address">
                        <MapPin size={12} />{spot.address}
                      </p>
                      <span className="cd-spot-duration">{step.duration}</span>
                    </div>
                  </Link>

                  {/* 이동 수단 (마지막이 아니면 표시) */}
                  {!isLast && step.transit && (
                    <div className="cd-transit-row">
                      {TRANSIT_ICON[step.transit.type] ?? <MapPin size={14} />}
                      <span>{step.transit.line ?? (step.transit.type === 'bus' ? '버스' : '도보')} · {step.transit.duration}</span>
                      {step.transit.cost && <span className="cd-transit-cost">{step.transit.cost}</span>}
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
        <Link
          to={`/map?courseId=${course.id}&mode=navigation`}
          className="cd-start-btn"
        >
          <Navigation size={20} />
          지도에서 길안내 시작
        </Link>
      </div>

      {/* 공유 토스트 */}
      <div className={`cd-toast ${showShareToast ? 'show' : ''}`}>
        <Check size={16} />
        <span>링크가 클립보드에 복사되었습니다!</span>
      </div>
    </div>
  );
}

export default CourseDetail;
