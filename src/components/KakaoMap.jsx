import { useEffect, useMemo, useRef, useState } from 'react';
import { loadKakaoMaps } from '../lib/kakaoMaps';

const DEFAULT_CENTER = { lat: 36.035, lng: 129.36 };

function zoomToLevel(zoom = 13) {
  return Math.max(1, Math.min(14, 18 - zoom));
}

function createMarkerElement({ label, type, variant, active, dimmed, title, onClick }) {
  const marker = document.createElement('button');
  marker.type = 'button';
  marker.className = [
    'custom-marker',
    `marker-${type}`,
    `marker-variant-${variant ?? 'support'}`,
    active ? 'active' : '',
    dimmed ? 'dimmed' : '',
  ].filter(Boolean).join(' ');
  marker.title = title;
  marker.setAttribute('aria-label', `${title} 지도 마커`);

  const pulse = document.createElement('span');
  pulse.className = `marker-pulse${active ? ' pulse-active' : ''}`;
  const body = document.createElement('span');
  body.className = 'marker-body';
  const order = document.createElement('span');
  order.className = 'marker-order';
  order.textContent = label;
  const tip = document.createElement('span');
  tip.className = 'marker-tip';
  const nameLabel = document.createElement('span');
  nameLabel.className = 'marker-name-label';
  nameLabel.textContent = title;

  body.appendChild(order);
  marker.append(nameLabel, pulse, body, tip);
  marker.addEventListener('click', onClick);

  return { marker, cleanup: () => marker.removeEventListener('click', onClick) };
}

function KakaoMap({ markers, polylineCoordinates, flyTarget, onMarkerClick }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const kakaoRef = useRef(null);
  const overlaysRef = useRef([]);
  const polylineRef = useRef(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');

  const validMarkers = useMemo(
    () => markers.filter(({ spot }) => Number.isFinite(spot.lat) && Number.isFinite(spot.lng)),
    [markers],
  );

  useEffect(() => {
    let cancelled = false;

    loadKakaoMaps()
      .then((kakaoMaps) => {
        if (cancelled || !containerRef.current) return;
        kakaoRef.current = window.kakao;
        mapRef.current = new kakaoMaps.Map(containerRef.current, {
          center: new kakaoMaps.LatLng(DEFAULT_CENTER.lat, DEFAULT_CENTER.lng),
          level: zoomToLevel(13),
        });
        setStatus('ready');
      })
      .catch((loadError) => {
        if (cancelled) return;
        setError(loadError.message);
        setStatus('error');
      });

    return () => {
      cancelled = true;
      overlaysRef.current.forEach(({ overlay, cleanup }) => {
        cleanup();
        overlay.setMap(null);
      });
      overlaysRef.current = [];
      polylineRef.current?.setMap(null);
      polylineRef.current = null;
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (status !== 'ready' || !mapRef.current || !kakaoRef.current) return undefined;
    const kakao = kakaoRef.current;

    overlaysRef.current.forEach(({ overlay, cleanup }) => {
      cleanup();
      overlay.setMap(null);
    });

    overlaysRef.current = validMarkers.map((entry) => {
      const { marker, cleanup } = createMarkerElement({
        label: String(entry.label),
        type: entry.spot.type,
        variant: entry.variant,
        active: entry.active,
        dimmed: entry.dimmed,
        title: entry.spot.name,
        onClick: () => onMarkerClick(entry),
      });
      const overlay = new kakao.maps.CustomOverlay({
        position: new kakao.maps.LatLng(entry.spot.lat, entry.spot.lng),
        content: marker,
        xAnchor: 0.5,
        yAnchor: 1,
        zIndex: entry.active ? 5 : 2,
      });
      overlay.setMap(mapRef.current);
      return { overlay, cleanup };
    });

    return () => {
      overlaysRef.current.forEach(({ overlay, cleanup }) => {
        cleanup();
        overlay.setMap(null);
      });
      overlaysRef.current = [];
    };
  }, [onMarkerClick, status, validMarkers]);

  useEffect(() => {
    if (status !== 'ready' || !mapRef.current || !kakaoRef.current) return;
    polylineRef.current?.setMap(null);
    polylineRef.current = null;

    if (polylineCoordinates.length < 2) return;
    const kakao = kakaoRef.current;
    polylineRef.current = new kakao.maps.Polyline({
      path: polylineCoordinates.map(
        ([lat, lng]) => new kakao.maps.LatLng(lat, lng),
      ),
      strokeWeight: 4,
      strokeColor: '#0055d4',
      strokeOpacity: 0.75,
      strokeStyle: 'shortdash',
    });
    polylineRef.current.setMap(mapRef.current);
  }, [polylineCoordinates, status]);

  useEffect(() => {
    if (status !== 'ready' || !flyTarget || !mapRef.current || !kakaoRef.current) return;
    const kakao = kakaoRef.current;
    const center = flyTarget.center
      ? new kakao.maps.LatLng(flyTarget.center[0], flyTarget.center[1])
      : new kakao.maps.LatLng(flyTarget.lat, flyTarget.lng);
    mapRef.current.panTo(center);
    mapRef.current.setLevel(
      flyTarget.center ? zoomToLevel(flyTarget.zoom ?? 13) : zoomToLevel(15),
      { animate: true },
    );
  }, [flyTarget, status]);

  return (
    <>
      <div ref={containerRef} className="kakao-map-container" aria-label="포항 관광 지도" />
      {status !== 'ready' && (
        <div className={`map-status map-status-${status}`}>
          {status === 'error' ? error : '카카오맵을 불러오는 중입니다.'}
        </div>
      )}
    </>
  );
}

export default KakaoMap;
