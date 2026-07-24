import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, MapPin, Trash2, Globe, CheckCircle } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import './ProfileSubPage.css';

function MyCourses() {
  const navigate = useNavigate();
  const [savedCourses, setSavedCourses] = useState([]);
  const [publishedIds, setPublishedIds] = useState(new Set());
  
  const [modalConfig, setModalConfig] = useState({
    isOpen: false,
    title: '',
    desc: '',
    confirmText: '',
    isDanger: false,
    onConfirm: () => {}
  });

  useEffect(() => {
    // 저장된 코스 불러오기
    try {
      const savedStr = localStorage.getItem('savedCourses');
      if (savedStr) {
        setSavedCourses(JSON.parse(savedStr));
      }
      
      // 이미 퍼블리싱된 코스 ID 목록 불러오기
      const pubStr = localStorage.getItem('publishedCourses');
      if (pubStr) {
        const pubs = JSON.parse(pubStr);
        setPublishedIds(new Set(pubs.map(p => p.id)));
      }
    } catch (e) {
      console.error('Failed to load courses', e);
    }
  }, []);

  const handleDelete = (id) => {
    setModalConfig({
      isOpen: true,
      title: '코스 삭제',
      desc: '이 코스를 삭제하시겠습니까? 삭제된 코스는 복구할 수 없습니다.',
      confirmText: '삭제하기',
      isDanger: true,
      onConfirm: () => {
        const updated = savedCourses.filter(c => c.id !== id);
        setSavedCourses(updated);
        localStorage.setItem('savedCourses', JSON.stringify(updated));
      }
    });
  };

  const handlePublish = (course) => {
    if (publishedIds.has(course.id)) return;
    
    setModalConfig({
      isOpen: true,
      title: '코스 공개하기',
      desc: '이 코스를 커뮤니티에 공개하시겠습니까? 다른 유저들이 볼 수 있게 됩니다.',
      confirmText: '공개하기',
      isDanger: false,
      onConfirm: () => {
        try {
          const pubStr = localStorage.getItem('publishedCourses');
          const pubs = pubStr ? JSON.parse(pubStr) : [];
          
          // 퍼블리싱을 위해 필요한 메타데이터 추가 (유저 정보 등)
          const publishedCourse = {
            ...course,
            author: '나 (뚜벅이 여행자)', // 임시 로그인 유저 정보
            authorAvatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&q=80&w=150', // 임시 아바타
            createdAt: '방금 전',
            description: '내가 직접 만든 코스입니다.',
            walking: '보통',
            difficulty: '보통',
            tags: ['내코스', '뚜벅포항'],
            spotsCount: course.spots,
            likes: 0,
            comments: 0
          };

          pubs.unshift(publishedCourse);
          localStorage.setItem('publishedCourses', JSON.stringify(pubs));
          
          setPublishedIds(prev => {
            const newSet = new Set(prev);
            newSet.add(course.id);
            return newSet;
          });
          
          alert('코스가 성공적으로 공개되었습니다!');
        } catch (e) {
          console.error('Failed to publish', e);
          alert('코스 공개에 실패했습니다.');
        }
      }
    });
  };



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
        {savedCourses.length === 0 ? (
          <div className="empty-state">
            <p className="empty-icon">📍</p>
            <p className="empty-title">아직 담은 코스가 없어요</p>
            <p className="empty-desc">지도에서 나만의 코스를 저장해 보세요</p>
            <button className="empty-cta" onClick={() => navigate('/map')}>
              지도 열기
            </button>
          </div>
        ) : (
          <div className="saved-courses-list">
            <p className="saved-count">{savedCourses.length}개의 저장된 코스</p>
            {savedCourses.map((course) => (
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
                  <div className="saved-course-actions">
                    {publishedIds.has(course.id) ? (
                      <span className="published-badge">
                        <CheckCircle size={14} /> 공개 완료
                      </span>
                    ) : (
                      <button className="publish-btn" onClick={() => handlePublish(course)}>
                        <Globe size={14} /> 커뮤니티에 공개하기
                      </button>
                    )}
                  </div>
                </div>
                <button className="saved-course-delete" onClick={() => handleDelete(course.id)}>
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 커스텀 확인 모달 */}
      <ConfirmModal 
        {...modalConfig} 
        onClose={() => setModalConfig(prev => ({ ...prev, isOpen: false }))} 
      />
    </div>
  );
}

export default MyCourses;
