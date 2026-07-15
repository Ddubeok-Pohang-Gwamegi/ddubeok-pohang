import { Link } from 'react-router-dom';
import { Navigation, Bus, Footprints, Info } from 'lucide-react';
import './MapView.css';

function MapView() {
  return (
    <div className="map-page">
      <div className="map-left-pane">
        <div className="map-header">
          <div className="map-title">
            <h1>포항 바다 감성 뚜벅이 코스</h1>
            <p>총 5시간 소요 · 약 3,000원</p>
          </div>
        </div>

        <div className="map-area">
          {/* Placeholder for actual map */}
          <div className="map-placeholder">
          <div className="map-marker" style={{ top: '30%', left: '40%' }}>1</div>
          <div className="map-marker" style={{ top: '45%', left: '50%' }}>2</div>
          <div className="map-marker" style={{ top: '60%', left: '70%' }}>3</div>
          <div className="map-marker" style={{ top: '20%', left: '80%' }}>4</div>
          
          <svg className="map-path">
            <path d="M 40% 30% L 50% 45% L 70% 60% L 80% 20%" stroke="#0066cc" strokeWidth="3" fill="none" strokeDasharray="5,5" />
          </svg>
        </div>
      </div>
      </div>

      <div className="timeline-container">
        <h2>코스 일정</h2>
        
        <div className="timeline">
          <div className="timeline-item">
            <div className="timeline-marker">1</div>
            <div className="timeline-content">
              <Link to="/poi/1" className="poi-link">
                <h3>포항역</h3>
                <Info size={16} />
              </Link>
              <p className="time-spent">출발</p>
            </div>
          </div>

          <div className="timeline-transit bus">
            <Bus size={20} />
            <div className="transit-info">
              <p><strong>9000번 버스</strong> (약 30분)</p>
              <p className="transit-cost">1,500원</p>
            </div>
          </div>

          <div className="timeline-item">
            <div className="timeline-marker">2</div>
            <div className="timeline-content">
              <Link to="/poi/2" className="poi-link">
                <h3>죽도시장</h3>
                <Info size={16} />
              </Link>
              <p className="time-spent">1시간 30분 소요 (식사 및 구경)</p>
            </div>
          </div>

          <div className="timeline-transit bus">
            <Bus size={20} />
            <div className="transit-info">
              <p><strong>207번 버스</strong> (약 20분)</p>
              <p className="transit-cost">1,500원</p>
            </div>
          </div>

          <div className="timeline-item">
            <div className="timeline-marker">3</div>
            <div className="timeline-content">
              <Link to="/poi/3" className="poi-link">
                <h3>영일대 해수욕장</h3>
                <Info size={16} />
              </Link>
              <p className="time-spent">1시간 소요 (바다 산책)</p>
            </div>
          </div>

          <div className="timeline-transit walk">
            <Footprints size={20} />
            <div className="transit-info">
              <p><strong>해안길 도보 이동</strong> (약 25분)</p>
              <p className="transit-cost">무료</p>
            </div>
          </div>

          <div className="timeline-item">
            <div className="timeline-marker">4</div>
            <div className="timeline-content">
              <Link to="/poi/4" className="poi-link">
                <h3>환호공원 스페이스워크</h3>
                <Info size={16} />
              </Link>
              <p className="time-spent">1시간 소요 (야경 감상)</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MapView;
