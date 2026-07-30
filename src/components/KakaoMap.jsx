import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadKakaoMaps } from '../lib/kakaoMaps';

const DEFAULT_CENTER = { lat: 36.035, lng: 129.36 };
const CLUSTER_DISTANCE_PX = 64;
const CLUSTER_MIN_SIZE = 2;
// 호출부가 markers/paths를 안 넘기는 경우의 기본값. 매 렌더 새 배열 리터럴이면
// 이걸 참조하는 useMemo/useEffect가 매번 재실행된다 — 반드시 모듈 스코프 상수로 둔다.
const EMPTY_ARRAY = [];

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

function createClusterElement({ count, title, onClick }) {
  const cluster = document.createElement('button');
  cluster.type = 'button';
  cluster.className = [
    'custom-marker',
    'custom-marker-cluster',
    count >= 10 ? 'cluster-medium' : '',
    count >= 30 ? 'cluster-large' : '',
  ].filter(Boolean).join(' ');
  cluster.title = title;
  cluster.setAttribute('aria-label', `${count}개 장소 묶음 보기`);

  const body = document.createElement('span');
  body.className = 'cluster-body';
  body.textContent = String(count);

  const tip = document.createElement('span');
  tip.className = 'cluster-tip';

  cluster.append(body, tip);
  cluster.addEventListener('click', onClick);

  return { marker: cluster, cleanup: () => cluster.removeEventListener('click', onClick) };
}

function canCluster(entry, expandedClusterIds) {
  return !entry.active && entry.variant !== 'course' && !expandedClusterIds.has(entry.spot.id);
}

function KakaoMap({
  markers = EMPTY_ARRAY,
  polylineCoordinates = EMPTY_ARRAY,
  paths = EMPTY_ARRAY,
  fitBounds = null,
  flyTarget = null,
  onMarkerClick = () => {},
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const kakaoRef = useRef(null);
  const overlaysRef = useRef([]);
  const polylinesRef = useRef([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [mapRevision, setMapRevision] = useState(0);
  const [expandedClusterIds, setExpandedClusterIds] = useState(() => new Set());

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
          draggable: true,
          scrollwheel: true,
        });
        mapRef.current.setDraggable(true);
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
      polylinesRef.current.forEach((line) => line.setMap(null));
      polylinesRef.current = [];
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (status !== 'ready' || !mapRef.current || !kakaoRef.current) return undefined;

    const kakao = kakaoRef.current;
    const map = mapRef.current;
    const rerenderMarkers = () => setMapRevision((value) => value + 1);
    kakao.maps.event.addListener(map, 'idle', rerenderMarkers);

    return () => {
      kakao.maps.event.removeListener(map, 'idle', rerenderMarkers);
    };
  }, [status]);

  useEffect(() => {
    setExpandedClusterIds(new Set());
  }, [validMarkers]);

  const getMarkerGroups = useCallback(() => {
    if (!mapRef.current || !kakaoRef.current) {
      return validMarkers.map((entry) => ({ type: 'marker', entries: [entry] }));
    }

    const kakao = kakaoRef.current;
    const projection = mapRef.current.getProjection();
    const groups = [];
    const clusterGroups = [];

    validMarkers.forEach((entry) => {
      if (!canCluster(entry, expandedClusterIds)) {
        groups.push({ type: 'marker', entries: [entry] });
        return;
      }

      const position = new kakao.maps.LatLng(entry.spot.lat, entry.spot.lng);
      const point = projection.containerPointFromCoords(position);
      const matchedGroup = clusterGroups.find((group) => (
        Math.hypot(group.centerPoint.x - point.x, group.centerPoint.y - point.y) <= CLUSTER_DISTANCE_PX
      ));

      if (matchedGroup) {
        matchedGroup.entries.push(entry);
        matchedGroup.centerPoint = {
          x: matchedGroup.entries.reduce((sum, item) => (
            sum + projection.containerPointFromCoords(
              new kakao.maps.LatLng(item.spot.lat, item.spot.lng),
            ).x
          ), 0) / matchedGroup.entries.length,
          y: matchedGroup.entries.reduce((sum, item) => (
            sum + projection.containerPointFromCoords(
              new kakao.maps.LatLng(item.spot.lat, item.spot.lng),
            ).y
          ), 0) / matchedGroup.entries.length,
        };
        return;
      }

      clusterGroups.push({
        type: 'cluster',
        entries: [entry],
        centerPoint: point,
      });
    });

    clusterGroups.forEach((group) => {
      if (group.entries.length >= CLUSTER_MIN_SIZE) {
        groups.push(group);
      } else {
        groups.push({ type: 'marker', entries: group.entries });
      }
    });

    return groups;
  }, [expandedClusterIds, validMarkers]);

  const zoomIntoCluster = useCallback((entries, event) => {
    event?.preventDefault();
    event?.stopPropagation();
    if (!mapRef.current || !kakaoRef.current || entries.length === 0) return;

    const kakao = kakaoRef.current;
    
    // 1. 중심 좌표 계산
    const centerLat = entries.reduce((sum, item) => sum + parseFloat(item.spot.lat), 0) / entries.length;
    const centerLng = entries.reduce((sum, item) => sum + parseFloat(item.spot.lng), 0) / entries.length;
    const centerLatLng = new kakao.maps.LatLng(centerLat, centerLng);
    const currentLevel = mapRef.current.getLevel();
    
    // 2. 중심점으로 부드럽게 이동 (panTo)
    mapRef.current.panTo(centerLatLng);
    
    // 3. 이동이 끝날 즈음(300ms) 클러스터를 풀고 확대 (setLevel) 시작
    setTimeout(() => {
      if (mapRef.current) {
        mapRef.current.setLevel(Math.max(1, currentLevel - 2), { animate: true });
        setExpandedClusterIds(new Set(entries.map((entry) => entry.spot.id)));
      }
    }, 300);
  }, []);

  useEffect(() => {
    if (status !== 'ready' || !mapRef.current || !kakaoRef.current) return undefined;
    const kakao = kakaoRef.current;
    const markerGroups = getMarkerGroups();

    overlaysRef.current.forEach(({ overlay, cleanup }) => {
      cleanup();
      overlay.setMap(null);
    });

    overlaysRef.current = markerGroups.map((group) => {
      const isCluster = group.type === 'cluster';
      const entry = group.entries[0];
      const center = group.entries.reduce(
        (acc, item) => ({
          lat: acc.lat + parseFloat(item.spot.lat),
          lng: acc.lng + parseFloat(item.spot.lng),
        }),
        { lat: 0, lng: 0 },
      );
      const position = new kakao.maps.LatLng(
        center.lat / group.entries.length,
        center.lng / group.entries.length,
      );
      const { marker, cleanup } = isCluster
        ? createClusterElement({
            count: group.entries.length,
            title: group.entries.map((item) => item.spot.name).join(', '),
            onClick: (event) => zoomIntoCluster(group.entries, event),
          })
        : createMarkerElement({
            label: String(entry.label),
            type: entry.spot.type,
            variant: entry.variant,
            active: entry.active,
            dimmed: entry.dimmed,
            title: entry.spot.name,
            onClick: () => onMarkerClick(entry),
          });
      const overlay = new kakao.maps.CustomOverlay({
        position,
        content: marker,
        xAnchor: 0.5,
        yAnchor: 0.935, /* tip 하단(58px) / 전체 높이(62px) */
        zIndex: isCluster ? 3 : entry.active ? 5 : 2,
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
  }, [getMarkerGroups, mapRevision, onMarkerClick, status, zoomIntoCluster]);

  // `paths`가 비어 있으면 기존 `polylineCoordinates`를 지금과 똑같은 스타일로 그린다.
  // → MapView.jsx는 이 prop을 그대로 계속 쓰고, 새 화면(RoutePlanner)만 `paths`를 쓴다.
  const resolvedPaths = useMemo(() => {
    if (paths.length > 0) return paths;
    if (polylineCoordinates.length < 2) return [];
    return [{
      id: 'legacy',
      coordinates: polylineCoordinates,
      strokeWeight: 4,
      strokeColor: '#0055d4',
      strokeOpacity: 0.75,
      strokeStyle: 'shortdash',
    }];
  }, [paths, polylineCoordinates]);

  useEffect(() => {
    if (status !== 'ready' || !mapRef.current || !kakaoRef.current) return;
    const kakao = kakaoRef.current;

    polylinesRef.current.forEach((line) => line.setMap(null));
    polylinesRef.current = resolvedPaths
      .filter((path) => (path.coordinates ?? []).length >= 2)
      .map((path) => {
        const line = new kakao.maps.Polyline({
          path: path.coordinates.map(([lat, lng]) => new kakao.maps.LatLng(lat, lng)),
          strokeWeight: path.strokeWeight ?? 4,
          strokeColor: path.strokeColor ?? '#0055d4',
          strokeOpacity: path.strokeOpacity ?? 0.75,
          strokeStyle: path.strokeStyle ?? 'shortdash',
        });
        line.setMap(mapRef.current);
        return line;
      });
  }, [resolvedPaths, status]);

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

  // 경로 전체를 화면에 담는다. flyTarget은 중심점만 옮기므로 이걸로는 안 된다.
  useEffect(() => {
    if (status !== 'ready' || !fitBounds || fitBounds.length === 0 || !mapRef.current || !kakaoRef.current) return;
    const kakao = kakaoRef.current;
    const bounds = new kakao.maps.LatLngBounds();
    fitBounds.forEach(([lat, lng]) => bounds.extend(new kakao.maps.LatLng(lat, lng)));
    mapRef.current.setBounds(bounds, 48, 48, 48, 48);
  }, [fitBounds, status]);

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
