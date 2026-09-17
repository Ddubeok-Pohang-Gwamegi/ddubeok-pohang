import { useCallback, useEffect, useRef, useState } from 'react';

export function useLiveLocation() {
  const watcher = useRef(null);
  const generation = useRef(0);
  const [position, setPosition] = useState(null);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const clear = useCallback(() => {
    generation.current++;
    if (watcher.current !== null) navigator.geolocation.clearWatch(watcher.current);
    watcher.current = null;
  }, []);
  const stop = useCallback(() => { clear(); setPosition(null); setError(''); setStatus('idle'); }, [clear]);
  const start = useCallback(() => {
    clear();
    setPosition(null);
    setError('');
    if (!window.isSecureContext || !navigator.geolocation) {
      setStatus('error');
      setError('위치 확인은 HTTPS 또는 localhost에서 지원되는 브라우저로 이용해 주세요.');
      return;
    }
    setStatus('loading');
    const version = generation.current;
    watcher.current = navigator.geolocation.watchPosition((result) => {
      if (version !== generation.current) return;
      setPosition({ lat: result.coords.latitude, lng: result.coords.longitude,
        accuracy: result.coords.accuracy, updatedAt: result.timestamp });
      setStatus('tracking');
      setError('');
    }, (reason) => {
      if (version !== generation.current) return;
      if (reason.code === 1) clear();
      setPosition(null);
      setStatus(reason.code === 1 ? 'error' : 'waiting');
      setError(reason.code === 1 ? '위치 권한이 거부됐어요. 브라우저 설정에서 허용 후 다시 눌러 주세요.'
        : '위치 신호를 기다리고 있어요. GPS와 네트워크를 확인해 주세요.');
    }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  }, [clear]);
  useEffect(() => {
    const onVisibility = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => { clear(); document.removeEventListener('visibilitychange', onVisibility); };
  }, [clear, stop]);
  return { position, status, error, start, stop };
}
