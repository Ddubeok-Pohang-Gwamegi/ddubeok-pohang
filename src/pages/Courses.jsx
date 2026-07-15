import { Link } from 'react-router-dom';
import { MapPin, Clock, CreditCard, Footprints } from 'lucide-react';
import './Courses.css';

function Courses() {
  const recommendedCourses = [
    {
      id: 1,
      title: '포항 바다 감성 뚜벅이 코스',
      route: '포항역 → 죽도시장 → 영일대 → 스페이스워크',
      duration: '5시간',
      cost: '약 3,000원',
      walking: '적당히 걷기',
      taxi: '1회 이하',
      tags: ['바다', '시장', '야경', '사진'],
      imageClass: 'bg-ocean'
    },
    {
      id: 2,
      title: '시장 먹거리와 도심 야경',
      route: '터미널 → 중앙상가 → 죽도시장 → 포항운하',
      duration: '4시간',
      cost: '약 1,500원',
      walking: '많이 걷기',
      taxi: '필요없음',
      tags: ['시장', '야경', '골목'],
      imageClass: 'bg-city'
    }
  ];

  return (
    <div className="courses-page">
      <div className="courses-header">
        <h1>추천 코스</h1>
        <p>사용자님을 위한 맞춤형 코스입니다.</p>
      </div>

      <div className="courses-list">
        {recommendedCourses.map(course => (
          <Link to={`/map?courseId=${course.id}`} key={course.id} className="course-card">
            <div className={`course-img ${course.imageClass}`}>
              <div className="course-tags">
                {course.tags.map(tag => (
                  <span key={tag} className="tag">#{tag}</span>
                ))}
              </div>
            </div>
            <div className="course-content">
              <h2>{course.title}</h2>
              <div className="route">
                <MapPin size={16} />
                <span>{course.route}</span>
              </div>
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
        ))}
      </div>
    </div>
  );
}

export default Courses;
