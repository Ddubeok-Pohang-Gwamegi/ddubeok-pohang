import { useNavigate } from 'react-router-dom';
import { X, MapPin, Clock, ArrowRight, Plus, Navigation } from 'lucide-react';
import { requiresOriginalImageAspect, rememberSpot } from '../services/tourSpots';
import './SpotBottomSheet.css';

function SpotBottomSheet({ spot, onClose, onAddToCourse }) {
  const navigate = useNavigate();

  if (!spot) return null;

  const detailParams = new URLSearchParams();
  if (spot.name) detailParams.set('name', spot.name);
  if (spot.lat != null && spot.lng != null && Number.isFinite(spot.lat) && Number.isFinite(spot.lng)) {
    detailParams.set('lat', String(spot.lat));
    detailParams.set('lng', String(spot.lng));
  }
  const detailQuery = detailParams.toString();
  const detailPath = `/poi/${spot.id}${detailQuery ? `?${detailQuery}` : ''}`;

  const routeParams = new URLSearchParams();
  if (Number.isFinite(spot.lat) && Number.isFinite(spot.lng)) {
    routeParams.set('to', `${spot.lat},${spot.lng}`);
  }
  routeParams.set('toName', spot.name ?? '');
  const routeUrl = `/route?${routeParams.toString()}`;

  const handleOpenDetail = (e) => {
    e?.preventDefault?.();
    rememberSpot(spot);
    onClose?.();
    navigate(detailPath, { state: { spot } });
  };

  const typeBadgeText = spot.type === 'bus_stop' || spot.type === 'transport_hub'
    ? '🚌 버스/교통'
    : spot.type === 'food'
      ? '🍽️ 음식점'
      : spot.type === 'lodging'
        ? '🛏️ 숙박시설'
        : spot.type === 'leisure_facility'
          ? '🎢 레저/체험'
          : spot.source === 'kakao' || spot.type === 'general_spot'
            ? `📍 ${spot.categoryLabel || '일반 장소'}`
            : '📍 관광 스팟';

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
              {typeBadgeText}
            </div>
          </div>
        </div>

        {/* 스팟 정보 */}
        <div className="sheet-body">
          <div className="sheet-header">
            <h2 className="sheet-title">{spot.name}</h2>
            {spot.address && (
              <p className="sheet-address">
                <MapPin size={13} />
                {spot.address}
              </p>
            )}
          </div>

          {/* 태그 */}
          <div className="sheet-tags">
            {(Array.isArray(spot.tags) ? spot.tags : []).map((tag) => (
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
          {spot.description && <p className="sheet-desc">{spot.description}</p>}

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

          <div className="sheet-action-row">
            {spot.type !== 'bus_stop' && Number.isFinite(spot.lat) && Number.isFinite(spot.lng) && (
              <button type="button" className="sheet-route-btn" onClick={() => navigate(routeUrl)}>
                <Navigation size={17} />
                <span>이 장소로 길찾기</span>
                <ArrowRight size={17} />
              </button>
            )}
            <button type="button" className="sheet-detail-btn" onClick={handleOpenDetail}>
              <span>상세 정보</span>
              <ArrowRight size={17} />
            </button>
          </div>

        </div>
      </div>
    </div>
  );
}

export default SpotBottomSheet;
