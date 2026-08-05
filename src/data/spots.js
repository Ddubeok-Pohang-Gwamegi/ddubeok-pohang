/**
 * 포항 뚜벅이 스팟 데이터 (코스와 독립)
 * - 실제 로컬 API 캐시 데이터(pohang-tour-spots.json)를 기반으로 동작
 */

import fallbackData from './pohang-tour-spots-copy.json';

export const ALL_SPOTS = fallbackData.spots
  .filter(s => s.lat && s.lng)
  .map(s => ({
    ...s,
    image: s.image || '',
    description: s.description || '',
    accessDesc: s.accessDesc || '',
  }));

/** id로 스팟 단건 조회 */
export function getSpotById(id) {
  return ALL_SPOTS.find((s) => String(s.id) === String(id));
}
