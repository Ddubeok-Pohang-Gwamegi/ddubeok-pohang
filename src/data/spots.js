/**
 * 포항 뚜벅이 스팟 데이터 (코스와 독립)
 * - 실제 로컬 API 캐시 데이터(pohang-tour-spots.json)를 기반으로 동작
 */

import fallbackData from '../../public/data/pohang-tour-spots.json';

function getFallbackImage(usage) {
  switch (usage) {
    case 'food':
      return 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&q=80&w=800';
    case 'lodging':
      return 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&q=80&w=800';
    case 'leisure_facility':
      return 'https://images.unsplash.com/photo-1533560904424-a0c61dc306fc?auto=format&fit=crop&q=80&w=800';
    case 'tourist_spot':
      return 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=800';
    default:
      return 'https://images.unsplash.com/photo-1474487548417-781cb71495f3?auto=format&fit=crop&q=80&w=800';
  }
}

export const ALL_SPOTS = fallbackData.spots
  .filter(s => s.lat && s.lng)
  .map(s => ({
    ...s,
    // fallback data is already normalized by tour-api.mjs, but we can ensure images are present
    image: s.image || getFallbackImage(s.usage),
    description: s.description || `${s.district}에 위치한 ${s.category || '관광지'}입니다.`,
    accessDesc: s.accessDesc || '추후 API 연동 시 상세 정보가 제공될 예정입니다.',
  }));

/** id로 스팟 단건 조회 */
export function getSpotById(id) {
  return ALL_SPOTS.find((s) => String(s.id) === String(id));
}
