let kakaoMapsPromise;

export function loadKakaoMaps() {
  if (window.kakao?.maps) {
    return Promise.resolve(window.kakao.maps);
  }

  if (kakaoMapsPromise) return kakaoMapsPromise;

  kakaoMapsPromise = new Promise((resolve, reject) => {
    const appKey = import.meta.env.VITE_KAKAO_MAP_APP_KEY?.trim();
    if (!appKey) {
      reject(new Error('카카오맵 JavaScript 키가 설정되지 않았습니다.'));
      return;
    }

    const existingScript = document.querySelector('script[data-ddubeok-kakao-map]');
    const script = existingScript ?? document.createElement('script');

    const handleLoad = () => {
      if (!window.kakao?.maps) {
        reject(new Error('카카오맵 SDK를 불러오지 못했습니다.'));
        return;
      }
      window.kakao.maps.load(() => resolve(window.kakao.maps));
    };

    script.addEventListener('load', handleLoad, { once: true });
    script.addEventListener(
      'error',
      () => reject(new Error('카카오맵 SDK 연결에 실패했습니다.')),
      { once: true },
    );

    if (!existingScript) {
      script.src = `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false`;
      script.async = true;
      script.dataset.ddubeokKakaoMap = 'true';
      document.head.appendChild(script);
    }
  }).catch((error) => {
    kakaoMapsPromise = undefined;
    throw error;
  });

  return kakaoMapsPromise;
}
