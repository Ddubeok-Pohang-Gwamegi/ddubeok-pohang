import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Navigation } from 'lucide-react';
import { ALL_SPOTS, getSpotById } from '../data/spots';
import { ALL_COURSES } from '../data/courses';
import { loadTourSpotDetail, loadTourSpots } from '../services/tourSpots';
import { loadPhotoCandidates } from '../services/supplementaryApis';
import './Home.css';

const NORTH_DISTRICT = '\uBD81\uAD6C';
const SOUTH_DISTRICT = '\uB0A8\uAD6C';

function getSpotImage(spot) {
  return spot.image || spot.thumbnail || '';
}

function checkImageUrl(url, timeoutMs = 5000) {
  return new Promise((resolve) => {
    if (!url) {
      resolve(false);
      return;
    }

    const image = new Image();
    const timeoutId = window.setTimeout(() => {
      image.onload = null;
      image.onerror = null;
      resolve(false);
    }, timeoutMs);

    image.onload = () => {
      window.clearTimeout(timeoutId);
      resolve(true);
    };
    image.onerror = () => {
      window.clearTimeout(timeoutId);
      resolve(false);
    };
    image.src = url;
  });
}

async function findFirstWorkingImage(urls) {
  const candidates = urls
    .filter(Boolean)
    .filter((url, index, all) => all.indexOf(url) === index)
    .slice(0, 30);
  const results = await Promise.all(candidates.map(async (url) => ({
    url,
    works: await checkImageUrl(url),
  })));
  return results.find((result) => result.works)?.url ?? '';
}

async function resolveMissingSpotImage(spot) {
  const detailCandidates = [];

  if (/^\d+$/.test(String(spot.contentId ?? ''))) {
    try {
      const detailPayload = await loadTourSpotDetail(spot.contentId);
      detailCandidates.push(
        detailPayload.spot?.image,
        ...(detailPayload.spot?.gallery ?? []),
      );
    } catch {
      // PhotoGallery aliases below remain available when detail lookup fails.
    }
  }

  try {
    const photoPayload = await loadPhotoCandidates(spot.name);
    detailCandidates.push(
      ...(photoPayload.photos ?? []).map((photo) => photo.imageUrl),
    );
  } catch {
    // The common fallback image remains available when every API lookup fails.
  }

  return findFirstWorkingImage(detailCandidates);
}

function getDistrictTopSpots(spots, districtKeyword) {
  return spots
    .filter((spot) => (
      spot.spotRole === 'hub_spot'
      && spot.usage === 'tourist_spot'
      && String(spot.district ?? spot.address ?? '').includes(districtKeyword)
    ))
    .sort((a, b) => (
      (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER)
      || (a.sourceRank ?? Number.MAX_SAFE_INTEGER) - (b.sourceRank ?? Number.MAX_SAFE_INTEGER)
      || String(a.name).localeCompare(String(b.name), 'ko')
    ))
    .slice(0, 10);
}

function PopularSpotsSection({ title, spots, status }) {
  return (
    <section className="recommendation-section popular-spots-section">
      <h2>⭐ {title} 인기 스팟 Top 10</h2>
      {status === 'loading' && <p className="section-loading">데이터를 불러오는 중입니다.</p>}
      {status === 'error' && <p className="section-loading">데이터를 불러오지 못했습니다.</p>}
      <div className="spot-carousel">
        {spots.map((spot, idx) => {
          const imageUrl = getSpotImage(spot);
          return (
            <Link
              to={`/poi/${spot.contentId ?? spot.id}`}
              key={spot.id}
              className="spot-card-mini"
            >
              <div
                className={`spot-card-img ${imageUrl ? '' : 'no-image'}`}
                style={imageUrl ? {
                  background: `linear-gradient(to top, rgba(0,0,0,0.4), transparent), url('${imageUrl}') center/cover`,
                } : undefined}
              >
                {!imageUrl && <span className="spot-image-pending">사진 준비 중</span>}
                <div className="spot-rank">{idx + 1}</div>
              </div>
              <div className="spot-card-info">
                <h3>{spot.name}</h3>
                <p>{(spot.tags ?? [spot.categoryLabel, spot.district]).filter(Boolean).slice(0, 2).map(tag => `#${tag}`).join(' ')}</p>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function Home() {
  const [activeCourseIndex, setActiveCourseIndex] = useState(0);
  const [tourSpots, setTourSpots] = useState([]);
  const [tourSpotsStatus, setTourSpotsStatus] = useState('loading');

  const scrollCourse = (direction) => {
    if (direction === 'left') {
      setActiveCourseIndex((prev) => (prev - 1 + ALL_COURSES.length) % ALL_COURSES.length);
    } else {
      setActiveCourseIndex((prev) => (prev + 1) % ALL_COURSES.length);
    }
  };

  useEffect(() => {
    let cancelled = false;

    loadTourSpots()
      .then((payload) => {
        if (cancelled) return;
        const rankedSpots = [
          ...getDistrictTopSpots(payload.spots ?? [], NORTH_DISTRICT),
          ...getDistrictTopSpots(payload.spots ?? [], SOUTH_DISTRICT),
        ];

        setTourSpots(rankedSpots);
        setTourSpotsStatus('ready');

        rankedSpots
          .filter((spot) => !spot.image && !spot.thumbnail)
          .forEach((spot) => {
            resolveMissingSpotImage(spot)
              .then((imageUrl) => {
                if (cancelled) return;
                if (!imageUrl) return;
                setTourSpots((current) => current.map((item) => (
                  item.id === spot.id ? { ...item, image: imageUrl, thumbnail: imageUrl } : item
                )));
              })
              .catch(() => {});
          });
      })
      .catch(() => {
        if (!cancelled) {
          setTourSpots([]);
          setTourSpotsStatus('error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const northTopSpots = useMemo(() => (
    tourSpots.filter((spot) => String(spot.district ?? spot.address ?? '').includes(NORTH_DISTRICT)).slice(0, 10)
  ), [tourSpots]);
  const southTopSpots = useMemo(() => (
    tourSpots.filter((spot) => String(spot.district ?? spot.address ?? '').includes(SOUTH_DISTRICT)).slice(0, 10)
  ), [tourSpots]);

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
          <Link to="/route" className="home-route-link">
            <Navigation size={15} />
            <span>목적지 하나만 정했다면, 바로 길찾기</span>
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

      <PopularSpotsSection title="북구" spots={northTopSpots} status={tourSpotsStatus} />
      <PopularSpotsSection title="남구" spots={southTopSpots} status={tourSpotsStatus} />
    </div>
  );
}

export default Home;
