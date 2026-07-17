import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Clock, Tag, Footprints, Plus, Check, X } from 'lucide-react';
import { getSpotById } from '../data/spots';
import './POIDetail.css';

function POIDetail() {
  const navigate = useNavigate();
  const { id } = useParams();
  const [showToast, setShowToast] = useState(false);
  const [showGalleryModal, setShowGalleryModal] = useState(false);

  const handleAddToCourse = () => {
    setShowToast(true);
    setTimeout(() => {
      setShowToast(false);
    }, 2500);
  };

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

        {/* 갤러리 (2x2 그리드) */}
        <div className="poi-gallery-wrapper">
          <div className="poi-gallery-header">
            <h3>사진</h3>
            <button className="see-all-photos-btn" onClick={() => setShowGalleryModal(true)}>모두 보기</button>
          </div>
          <div className="poi-gallery-grid">
            {Array.from({ length: 4 }).map((_, index) => {
              const galleryImages = spot.gallery || [
                spot.image,
                'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&q=80&w=400',
                'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&q=80&w=400',
                'https://images.unsplash.com/photo-1578662996442-48f60103fc96?auto=format&fit=crop&q=80&w=400',
                'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=400'
              ];
              const imgUrl = galleryImages[index];
              return (
                <div key={index} className={`grid-gallery-item ${!imgUrl ? 'empty' : ''}`} onClick={() => imgUrl && setShowGalleryModal(true)}>
                  {imgUrl ? (
                    <img src={imgUrl} alt={`${spot.name} 사진 ${index + 1}`} />
                  ) : (
                    <div className="empty-placeholder"></div>
                  )}
                </div>
              );
            })}
          </div>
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
          <div className="access-header">
            <h2>뚜벅이 접근성</h2>
            <div className="access-rating">
              {[...Array(3)].map((_, i) => (
                <Footprints 
                  key={i} 
                  size={18} 
                  className={i < (spot.accessibilityRating || 2) ? 'active' : 'inactive'} 
                />
              ))}
            </div>
          </div>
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

        {/* 하단 버튼 2개 */}
        <div className="poi-action-buttons">
          <button
            className="btn btn-outline back-to-map-btn"
            onClick={() => navigate('/map')}
          >
            지도로 돌아가기
          </button>
          <button
            className="btn btn-primary add-to-course-btn"
            onClick={handleAddToCourse}
          >
            <Plus size={18} />
            내 코스에 담기
          </button>
        </div>
      </div>

      {/* 토스트 메시지 (시각적 피드백 목업) */}
      <div className={`toast-message ${showToast ? 'show' : ''}`}>
        <div className="toast-icon">
          <Check size={16} />
        </div>
        <span>코스에 스팟이 추가되었습니다!</span>
      </div>

      {/* 전체 사진 모달 */}
      {showGalleryModal && (
        <div className="gallery-modal-overlay">
          <div className="gallery-modal">
            <div className="gallery-modal-header">
              <h2>사진 모두 보기</h2>
              <button className="close-modal-btn" onClick={() => setShowGalleryModal(false)}>
                <X size={24} />
              </button>
            </div>
            <div className="gallery-modal-content">
              {(spot.gallery || [
                spot.image,
                'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&q=80&w=800',
                'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&q=80&w=800',
                'https://images.unsplash.com/photo-1578662996442-48f60103fc96?auto=format&fit=crop&q=80&w=800',
                'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=800',
                'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=800'
              ]).map((imgUrl, index) => (
                <div key={index} className="modal-gallery-item">
                  <img src={imgUrl} alt={`${spot.name} 상세 사진 ${index + 1}`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default POIDetail;
