import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Clock, Tag } from 'lucide-react';
import { getSpotById } from '../data/spots';
import './POIDetail.css';

function POIDetail() {
  const navigate = useNavigate();
  const { id } = useParams();

  // spots.js 데이터 활용
  const spot = getSpotById(id);

  // 데이터가 없을 경우 fallback
  if (!spot) {
    return (
      <div className="poi-detail-page">
        <div className="poi-nav-bar">
          <button className="back-btn" onClick={() => navigate(-1)} aria-label="뒤로가기">
            <ArrowLeft size={24} />
          </button>
        </div>
        <div className="poi-content" style={{ padding: '40px 24px', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-light)' }}>장소 정보를 찾을 수 없습니다.</p>
        </div>
      </div>
    );
  }

  const typeLabel = spot.type === 'bus_stop' ? '🚌 버스 정류장' : '📍 관광 스팟';
  const typeBadgeClass = spot.type === 'bus_stop' ? 'badge-bus' : 'badge-spot';

  return (
    <div className="poi-detail-page">
      {/* 히어로 이미지 */}
      <div
        className="poi-hero"
        style={{ backgroundImage: `url(${spot.image})` }}
      >
        <div className="poi-hero-overlay">
          <button className="back-btn" onClick={() => navigate(-1)} aria-label="뒤로가기">
            <ArrowLeft size={24} />
          </button>
        </div>


      </div>

      <div className="poi-content">
        {/* 헤더 */}
        <div className="poi-header">
          <div className="poi-title-row">
            <h1>{spot.name}</h1>
            <span className={`access-badge ${typeBadgeClass}`}>{typeLabel}</span>
          </div>
          <p className="poi-address">
            <MapPin size={14} />
            {spot.address}
          </p>
        </div>

        {/* 소요 시간 */}
        <div className="poi-duration-row">
          <Clock size={15} />
          <span>{spot.duration}</span>
        </div>

        {/* 태그 */}
        <div className="poi-tags">
          {spot.tags.map((tag) => (
            <span key={tag} className="tag">
              #{tag}
            </span>
          ))}
        </div>

        {/* 장소 소개 */}
        <div className="poi-section">
          <h2>장소 소개</h2>
          <p className="poi-desc">{spot.description}</p>
        </div>

        {/* 뚜벅이 접근성 */}
        <div className="poi-section access-section">
          <h2>🚌 뚜벅이 접근성 정보</h2>
          <p className="poi-desc">{spot.accessDesc}</p>
        </div>

        {/* 다음 이동 수단 */}
        {spot.transit && (
          <div className="poi-section transit-section">
            <h2>다음 이동 수단</h2>
            <div className={`transit-card transit-${spot.transit.type}`}>
              <div className="transit-card-header">
                <strong>{spot.transit.line}</strong>
                <span className="transit-card-cost">{spot.transit.cost}</span>
              </div>
              <p className="transit-card-detail">
                소요 시간: {spot.transit.duration}
              </p>
              <p className="transit-card-stop">{spot.transit.stopName}</p>
            </div>
          </div>
        )}

        {/* 코스로 돌아가기 버튼 */}
        <button
          className="btn btn-primary btn-full back-to-course-btn"
          onClick={() => navigate('/map')}
        >
          코스로 돌아가기
        </button>
      </div>
    </div>
  );
}

export default POIDetail;
