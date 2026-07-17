import { useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPin, Trash2 } from 'lucide-react';
import './ProfileSubPage.css';

// 임시 목업 데이터
const MOCK_COURSES = [
  {
    id: 1,
    title: '포항 바다 감성 뚜벅이 코스',
    savedAt: '2026-07-15',
    spots: 4,
    duration: '5시간',
    coverColor: 'linear-gradient(135deg, #0055d4, #0099ff)',
  },
  {
    id: 2,
    title: '시장 먹거리와 도심 야경 코스',
    savedAt: '2026-07-10',
    spots: 4,
    duration: '4시간',
    coverColor: 'linear-gradient(135deg, #ff5d38, #ff8c6a)',
  },
];

function MyCourses() {
  const navigate = useNavigate();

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
        {MOCK_COURSES.length === 0 ? (
          <div className="empty-state">
            <p className="empty-icon">📍</p>
            <p className="empty-title">아직 담은 코스가 없어요</p>
            <p className="empty-desc">마음에 드는 코스를 저장해 보세요</p>
            <button className="empty-cta" onClick={() => navigate('/courses')}>
              코스 둘러보기
            </button>
          </div>
        ) : (
          <div className="saved-courses-list">
            <p className="saved-count">{MOCK_COURSES.length}개의 저장된 코스</p>
            {MOCK_COURSES.map((course) => (
              <div key={course.id} className="saved-course-card">
                <div
                  className="saved-course-cover"
                  style={{ background: course.coverColor }}
                >
                  <span className="saved-course-duration">{course.duration}</span>
                </div>
                <div className="saved-course-info">
                  <p className="saved-course-title">{course.title}</p>
                  <p className="saved-course-meta">
                    <MapPin size={12} /> {course.spots}개 스팟 · 저장일 {course.savedAt}
                  </p>
                </div>
                <button className="saved-course-delete">
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default MyCourses;
