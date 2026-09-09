import { useNavigate } from 'react-router-dom';
import { X, MapPin, Bus, Footprints, Clock, ArrowRight, Plus, Navigation } from 'lucide-react';
import { requiresOriginalImageAspect } from '../services/tourSpots';
import './SpotBottomSheet.css';

function SpotBottomSheet({ spot, onClose, onAddToCourse }) {
  const navigate = useNavigate();

  if (!spot) return null;

  const isLastSpot = !spot.transit;
  const detailUrl = `/poi/${spot.contentId ?? spot.id}`;
  const routeParams = new URLSearchParams();
  if (Number.isFinite(spot.lat) && Number.isFinite(spot.lng)) {
    routeParams.set('to', `${spot.lat},${spot.lng}`);
  }
  routeParams.set('toName', spot.name ?? '');
  const routeUrl = `/route?${routeParams.toString()}`;
  const typeLabel = spot.type === 'bus_stop'
    ? '🚌 버스 정류장'
    : `📍 ${spot.categoryLabel ?? '관광 스팟'}`;

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div 
        className={`spot-bottom-sheet theme-${spot.type}`} 
        onClick={(e) => e.stopPropagation()}
      >
        {/* 드래그 핸들 */}
        <div className="sheet-handle" />

        {/* 닫기 버튼 */}
        <button className="sheet-close-btn" onClick={onClose} aria-label="닫기">
          <X size={20} />
        </button>

        {/* 스팟 이미지 */}
        <div
          className={`sheet-image ${requiresOriginalImageAspect(spot) ? 'preserve-image' : ''}`}
          style={{ backgroundImage: `url(${spot.image})` }}
        >
        <div className="sheet-image-overlay">
            {spot.order && (
              <div className="sheet-order-badge">
                <span>{spot.order}</span>
              </div>
            )}
            <div className={`sheet-type-badge type-${spot.type}`}>
              {spot.type === 'bus_stop' || spot.type === 'transport_hub' ? '🚌 버스/교통' : 
               spot.type === 'food' ? '🍽️ 음식점' : 
               spot.type === 'lodging' ? '🛏️ 숙박시설' : 
               spot.type === 'leisure_facility' ? '🎢 레저/체험' : '📍 관광 스팟'}
            </div>
          </div>
        </div>

        {/* 스팟 정보 */}
        <div className="sheet-body">
          <div className="sheet-header">
            <h2 className="sheet-title">{spot.name}</h2>
            <p className="sheet-address">
              <MapPin size={13} />
              {spot.address}
            </p>
          </div>

          {/* 태그 */}
          <div className="sheet-tags">
            {spot.tags.map((tag) => (
              <span key={tag} className="sheet-tag">
                #{tag}
              </span>
            ))}
          </div>

          {/* 소요 시간 (코스 선택 시만 표시) */}
          {spot.duration && (
            <div className="sheet-meta-row">
              <Clock size={15} />
              <span>{spot.duration}</span>
            </div>
          )}

          {/* 간략 설명 */}
          <p className="sheet-desc">{spot.description}</p>

          {/* 내 코스에 담기 버튼 */}


          {onAddToCourse && spot.type !== 'bus_stop' && (
            <button
              type="button"
              className="sheet-add-course-btn"
              onClick={() => onAddToCourse(spot)}
            >
              <Plus size={18} />
              <span>내 코스에 담기</span>
            </button>
          )}

          {spot.type !== 'bus_stop' && Number.isFinite(spot.lat) && Number.isFinite(spot.lng) && (
            <button
              type="button"
              className="sheet-route-btn"
              onClick={() => navigate(routeUrl)}
            >
              <Navigation size={18} />
              <span>이 장소로 길찾기</span>
              <ArrowRight size={18} />
            </button>
          )}

          {/* 다음 이동 수단 */}
          {!isLastSpot && (
            <div className={`sheet-transit transit-${spot.transit.type}`}>
              <div className="transit-icon">
                {spot.transit.type === 'bus' ? (
                  <Bus size={18} />
                ) : (
                  <Footprints size={18} />
                )}
              </div>
              <div className="transit-detail">
                <p className="transit-label">다음 이동</p>
                <p className="transit-name">
                  <strong>{spot.transit.line}</strong> ({spot.transit.duration})
                </p>
                <p className="transit-stop">{spot.transit.stopName}</p>
              </div>
              <div className="transit-cost-badge">
                {spot.transit.cost}
              </div>
            </div>
          )}

          {/* 상세보기 버튼 */}
{spot.type !== 'bus_stop' ? (
            <a
              href={detailUrl}
              className="sheet-detail-btn"
              onClick={onClose}
            >
              <span>장소 상세 정보 보기</span>
              <ArrowRight size={18} />
            </a>
          ) : (
            <button
              className="sheet-detail-btn"
              onClick={() => navigate(`/poi/${spot.id}`)}
            >
              <span>장소 상세 정보 보기</span>
              <ArrowRight size={18} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default SpotBottomSheet;
