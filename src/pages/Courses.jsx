import { Link } from 'react-router-dom';
import { MapPin, Clock, CreditCard, Footprints, ChevronRight } from 'lucide-react';
import { ALL_COURSES } from '../data/courses';
import { getSpotById } from '../data/spots';
import './Courses.css';

function Courses() {
  return (
    <div className="courses-page">
      <div className="courses-header">
        <h1>추천 코스</h1>
        <p>사용자님의 조건에 맞는 맞춤형 코스입니다.</p>
      </div>

      <div className="courses-list">
        {ALL_COURSES.map((course) => {
          // 경로 텍스트: step의 spotId로 스팟 이름 조회
          const routeText = course.steps
            .map((step) => getSpotById(step.spotId)?.name ?? '?')
            .join(' → ');

          return (
            <Link
              to={`/map?courseId=${course.id}`}
              key={course.id}
              className="course-card"
            >
              {/* 커버 이미지 */}
              <div
                className="course-img"
                style={{
                  background: `linear-gradient(to bottom, rgba(15,23,42,0.1), rgba(15,23,42,0.65)), url('${course.coverImage}') center/cover`,
                }}
              >
                <div className="course-tags">
                  {course.tags.map((tag) => (
                    <span key={tag} className="tag">
                      #{tag}
                    </span>
                  ))}
                </div>
                <span className={`difficulty-badge diff-${course.difficulty}`}>
                  {course.difficulty}
                </span>
              </div>

              {/* 코스 정보 */}
              <div className="course-content">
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
      </div>
    </div>
  );
}

export default Courses;
