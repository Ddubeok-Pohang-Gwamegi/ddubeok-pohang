import { Link } from 'react-router-dom';
import './Home.css';

function Home() {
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
        <div className="course-carousel">
          {/* Placeholder for course cards */}
          <div className="course-card-mini">
            <div className="card-img placeholder-bg1"></div>
            <div className="card-info">
              <h3>영일대 야경 코스</h3>
              <p>포항역 → 영일대 → 스페이스워크</p>
              <div className="tags">
                <span className="tag">야경</span>
                <span className="tag">바다</span>
              </div>
            </div>
          </div>
          <div className="course-card-mini">
            <div className="card-img placeholder-bg2"></div>
            <div className="card-info">
              <h3>죽도시장 먹거리 코스</h3>
              <p>시외버스터미널 → 죽도시장 → 중앙상가</p>
              <div className="tags">
                <span className="tag">시장</span>
                <span className="tag">적당히 걷기</span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Home;
