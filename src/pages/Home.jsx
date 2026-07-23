import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ALL_SPOTS, getSpotById } from '../data/spots';
import { ALL_COURSES } from '../data/courses';
import './Home.css';

function Home() {
  const [activeCourseIndex, setActiveCourseIndex] = useState(0);

  const scrollCourse = (direction) => {
    if (direction === 'left') {
      setActiveCourseIndex((prev) => (prev - 1 + ALL_COURSES.length) % ALL_COURSES.length);
    } else {
      setActiveCourseIndex((prev) => (prev + 1) % ALL_COURSES.length);
    }
  };

  // 관광지(tourist_spot), 스팟(spot) 등 메인 명소 위주로 상위 10개 추출
  const topSpots = ALL_SPOTS.filter(s => s.type !== 'bus_stop' && s.type !== 'transport_hub').slice(0, 10);

  return (
    <div className="home-page">
      <header className="hero-section">
        <div className="top-bar">
          <img src="/2_포항시CI_국문조합형.png" alt="포항시 로고" className="city-logo" />
        </div>
        <div className="hero-content">
          <h1>Ddubeok<br/>Pohang</h1>
          <p>차 없이 즐기는 포항 감성 여행</p>
          <Link to="/conditions" className="btn start-btn mascot-btn">
            <img src="/6_포항시_캐릭터_기본형.png" alt="포항시 캐릭터" className="mascot-inline-img" />
            <span>나만의 코스 추천받기</span>
          </Link>
        </div>
      </header>
      
      <section className="recommendation-section">
        <h2>🔥 뚜벅이 추천 대표 코스</h2>
        <div className="carousel-wrapper">
          <button className="carousel-nav-btn left" onClick={() => scrollCourse('left')} aria-label="이전 코스">
            <ChevronLeft size={32} strokeWidth={2.5} />
          </button>
          <div className="course-carousel coverflow">
            {ALL_COURSES.map((course, idx) => {
              const spotCount = course.steps.length;

              let diff = idx - activeCourseIndex;
              if (diff > ALL_COURSES.length / 2) diff -= ALL_COURSES.length;
              if (diff < -ALL_COURSES.length / 2) diff += ALL_COURSES.length;

              let offsetClass = 'offset-hidden';
              if (diff === 0)  offsetClass = 'offset-0';
              else if (diff === 1)  offsetClass = 'offset-pos1';
              else if (diff === -1) offsetClass = 'offset-neg1';
              else if (diff === 2)  offsetClass = 'offset-pos2';
              else if (diff === -2) offsetClass = 'offset-neg2';

              return (
                <Link 
                  to={`/course/${course.id}`} 
                  key={course.id} 
                  className={`course-card-mini coverflow-item ${offsetClass}`}
                >
                  <div 
                    className="card-img" 
                    style={{ background: `linear-gradient(to top, rgba(0,0,0,0.3), transparent), url('${course.coverImage}') center/cover` }}
                  ></div>
                  <div className="card-info">
                    <h3>{course.title}</h3>
                    <div className="card-meta">
                      <span className="spot-count-badge">스팟 {spotCount}개</span>
                      {course.tags.slice(0, 2).map((tag) => (
                        <span key={tag} className="tag">#{tag}</span>
                      ))}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
          <button className="carousel-nav-btn right" onClick={() => scrollCourse('right')} aria-label="다음 코스">
            <ChevronRight size={32} strokeWidth={2.5} />
          </button>
        </div>
      </section>

      <section className="recommendation-section popular-spots-section">
        <h2>⭐ 인기 스팟 Top 10</h2>
        <p className="section-desc">뚜벅이 여행자들이 가장 많이 찾은 명소</p>
        <div className="spot-carousel">
          {topSpots.map((spot, idx) => (
            <Link to={`/map?spotId=${spot.id}`} key={spot.id} className="spot-card-mini">
              <div 
                className="spot-card-img" 
                style={{ background: `linear-gradient(to top, rgba(0,0,0,0.4), transparent), url('${spot.image}') center/cover` }}
              >
                <div className="spot-rank">{idx + 1}</div>
              </div>
              <div className="spot-card-info">
                <h3>{spot.name}</h3>
                <p>{spot.tags.slice(0, 2).map(tag => `#${tag}`).join(' ')}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}

export default Home;
