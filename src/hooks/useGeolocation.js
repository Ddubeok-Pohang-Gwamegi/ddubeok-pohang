import { useCallback, useState } from 'react';

/** 포항역. 위치를 못 구했을 때의 폴백 좌표. */
export const POHANG_STATION_FALLBACK = { lat: 36.0179, lng: 129.3435, name: '포항역' };

/**
 * 현재 위치 조회.
 *
 * ⚠️ 비보안 오리진 주의: geolocation은 https 또는 localhost에서만 동작한다.
 * 폰으로 LAN(`http://192.168.x.x`)에 접속하면 `navigator.geolocation` 호출 자체가
 * 조용히 실패(또는 아예 존재하지 않음)한다. 데모 준비 중 실제 폰 + LAN 환경에서
 * 반드시 확인할 것 (TODO.md "데모 전 필수 확인" 참고).
 *
 * 실패 시 조용히 포항역으로 넘어가지 않는다 — status로 폴백 여부를 알려줘서
 * 화면이 "왜 포항역인지" 눈에 보이게 안내할 수 있게 한다.
 */
export function useGeolocation() {
  const [status, setStatus] = useState('idle'); // idle | loading | ready | fallback | unsupported
  const [position, setPosition] = useState(null);
  const [errorMessage, setErrorMessage] = useState('');

  const request = useCallback(() => {
    if (typeof window === 'undefined' || !window.isSecureContext || !navigator.geolocation) {
      setStatus('unsupported');
      setPosition(POHANG_STATION_FALLBACK);
      setErrorMessage(
        !window?.isSecureContext
          ? 'https 또는 localhost가 아니면 위치 정보를 쓸 수 없어요. 포항역을 기준으로 안내할게요.'
          : '이 브라우저는 위치 정보를 지원하지 않아요. 포항역을 기준으로 안내할게요.',
      );
      return;
    }

    setStatus('loading');
    navigator.geolocation.getCurrentPosition(
      (result) => {
        setPosition({
          lat: result.coords.latitude,
          lng: result.coords.longitude,
          name: '현재 위치',
        });
        setStatus('ready');
        setErrorMessage('');
      },
      (error) => {
        setStatus('fallback');
        setPosition(POHANG_STATION_FALLBACK);
        setErrorMessage(
          error.code === error.PERMISSION_DENIED
            ? '위치 권한이 거부되어 포항역을 기준으로 안내할게요.'
            : '위치를 확인할 수 없어 포항역을 기준으로 안내할게요.',
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 60_000 },
    );
  }, []);

  return { status, position, errorMessage, request };
}
