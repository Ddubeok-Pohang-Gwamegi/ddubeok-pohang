import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, MapPin, Star, Plus } from 'lucide-react';
import './POIDetail.css';

function POIDetail() {
  const navigate = useNavigate();
  const { id } = useParams();

  // Mock data based on ID
  const poiData = {
    title: id === '2' ? '죽도시장' : '영일대 해수욕장',
    image: id === '2' 
      ? 'https://images.unsplash.com/photo-1517400508447-f8dd518b86db?auto=format&fit=crop&q=80'
      : 'https://images.unsplash.com/photo-1542317148-8b4bdccb33ea?auto=format&fit=crop&q=80',
    address: '경북 포항시 북구 죽도시장13길 13 (죽도시장)',
    description: '동해안 최대 규모의 전통시장. 대게, 과메기 등 싱싱한 해산물과 다양한 길거리 음식을 맛볼 수 있는 포항 여행의 필수 코스입니다. 활기찬 시장의 분위기를 느낄 수 있습니다.',
    accessibility: '뚜벅이 추천',
    accessDesc: '포항역 및 시외버스터미널에서 환승 없이 버스로 바로 접근 가능하며, 정류장에서 시장 내부까지 도보 3분 이내입니다.',
    tags: ['시장', '먹거리', '활기찬']
  };

  return (
    <div className="poi-detail-page">
      <div className="poi-hero" style={{ backgroundImage: `url(${poiData.image})` }}>
        <div className="poi-nav">
          <button className="back-btn" onClick={() => navigate(-1)}>
            <ArrowLeft size={24} />
          </button>
        </div>
      </div>

      <div className="poi-content">
        <div className="poi-header">
          <div className="poi-title-row">
            <h1>{poiData.title}</h1>
            <div className="access-badge badge-good">
              {poiData.accessibility}
            </div>
          </div>
          <p className="poi-address">
            <MapPin size={14} />
            {poiData.address}
          </p>
        </div>

        <div className="poi-tags">
          {poiData.tags.map(tag => (
            <span key={tag} className="tag">#{tag}</span>
          ))}
        </div>

        <div className="poi-section">
          <h2>장소 소개</h2>
          <p className="poi-desc">{poiData.description}</p>
        </div>

        <div className="poi-section access-section">
          <h2>뚜벅이 접근성 정보</h2>
          <p className="poi-desc">{poiData.accessDesc}</p>
        </div>

        <button className="btn btn-primary btn-full add-course-btn">
          <Plus size={20} />
          <span>내 코스에 추가하기</span>
        </button>
      </div>
    </div>
  );
}

export default POIDetail;
