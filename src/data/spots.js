/**
 * 포항 뚜벅이 스팟 데이터 (코스와 독립)
 * - 각 스팟의 고유 정보(좌표, 설명, 이미지 등)를 관리
 * - 코스 순서/이동수단은 courses.js에서 정의
 */

import integratedSpotsData from './pohang-tour-spots-integrated.json';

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

const API_SPOTS = integratedSpotsData.spots
  .filter(s => s.lat && s.lng)
  .map(s => ({
    id: s.id,
    name: s.name,
    type: s.usage, // 'food', 'lodging', 'tourist_spot', 'transport_hub', etc.
    lat: s.lat,
    lng: s.lng,
    tags: [s.category, s.district].filter(Boolean),
    address: s.address || s.district,
    description: `${s.district}에 위치한 ${s.category}입니다.`,
    accessDesc: '추후 API 연동 시 상세 정보가 제공될 예정입니다.',
    accessibilityRating: 2,
    image: getFallbackImage(s.usage),
  }));

export const ALL_SPOTS = [
  {
    id: 1,
    name: '포항역',
    type: 'bus_stop',
    lat: 36.0190,
    lng: 129.3435,
    tags: ['교통', '시작점', 'KTX'],
    address: '경북 포항시 남구 상도동 290',
    description:
      'KTX 포항역. 전국에서 뚜벅이로 포항에 도착하는 가장 편리한 관문입니다. 역 앞 버스 정류장에서 시내 주요 명소로 이동할 수 있습니다.',
    accessDesc:
      '역 앞 1번 출구 바로 옆 버스 정류장에서 각 노선 탑승 가능. 편의점, 코인라커 완비.',
    accessibilityRating: 3,
    image:
      'https://images.unsplash.com/photo-1474487548417-781cb71495f3?auto=format&fit=crop&q=80&w=800',
  },
  {
    id: 2,
    name: '죽도시장',
    type: 'spot',
    lat: 36.0326,
    lng: 129.3648,
    tags: ['시장', '먹거리', '과메기', '활기찬'],
    address: '경북 포항시 북구 죽도시장13길 13',
    description:
      '동해안 최대 규모의 전통시장. 대게, 과메기 등 싱싱한 해산물과 다양한 길거리 음식을 맛볼 수 있는 포항 여행의 필수 코스. 특히 포항 과메기는 이곳에서 꼭 드셔보세요.',
    accessDesc:
      '포항역에서 9000번 버스 탑승 후 약 30분. 정류장 하차 후 도보 3분이면 시장 중심부에 도달합니다.',
    accessibilityRating: 3,
    image:
      'https://images.unsplash.com/photo-1578662996442-48f60103fc96?auto=format&fit=crop&q=80&w=800',
  },
  {
    id: 3,
    name: '영일대 해수욕장',
    type: 'spot',
    lat: 36.0553,
    lng: 129.3797,
    tags: ['바다', '해수욕장', '야경', '산책'],
    address: '경북 포항시 북구 두호동 산1-1',
    description:
      '포항의 대표 해수욕장이자 영일대 해상누각이 있는 곳. 깨끗한 백사장과 드라마틱한 일몰이 유명합니다. 해상 누각 위에서 바라보는 동해 경관은 압도적입니다.',
    accessDesc:
      '죽도시장에서 207번 버스 탑승 후 약 20분. 정류장 하차 후 바로 해변 접근 가능. 주변 카페 및 편의시설 다수.',
    accessibilityRating: 2,
    image:
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&q=80&w=800',
  },
  {
    id: 4,
    name: '환호공원 스페이스워크',
    type: 'spot',
    lat: 36.0628,
    lng: 129.3867,
    tags: ['공원', '야경', '스페이스워크', '인스타감성'],
    address: '경북 포항시 북구 환호공원길 30',
    description:
      '포항 환호공원 내 설치된 333m 길이의 스테인리스 구조물 스페이스워크. 국내 최장 규모의 보행 조형물로, 밤에는 야간 조명이 켜져 환상적인 야경을 만들어냅니다.',
    accessDesc:
      '영일대 해수욕장에서 해안로를 따라 도보 약 25분. 공원 내 무료 입장, 스페이스워크 탑승 무료.',
    accessibilityRating: 1,
    image:
      'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&q=80&w=800',
  },
  {
    id: 5,
    name: '포항 버스터미널',
    type: 'bus_stop',
    lat: 36.0102,
    lng: 129.3437,
    tags: ['교통', '시작점', '고속버스'],
    address: '경북 포항시 남구 중흥로 75',
    description:
      '포항 고속버스 및 시외버스 터미널. 서울, 부산 등 전국 각지에서 뚜벅이로 포항에 오는 또 하나의 관문. 터미널 앞에서 시내버스 환승이 바로 가능합니다.',
    accessDesc:
      '터미널 1번 출구 앞 버스 정류장에서 노선버스 이용 가능. 인근 편의점 및 식당 다수.',
    accessibilityRating: 3,
    image:
      'https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&q=80&w=800',
  },
  {
    id: 6,
    name: '중앙상가',
    type: 'spot',
    lat: 36.0195,
    lng: 129.3503,
    tags: ['쇼핑', '도심', '골목'],
    address: '경북 포항시 북구 중앙상가1길',
    description:
      '포항 도심의 오래된 상점가. 레트로 감성의 골목과 로컬 맛집, 개성 있는 소품 가게들이 모여 있어 여유롭게 걷기 좋은 코스입니다.',
    accessDesc: '포항버스터미널에서 도보 10분 거리. 전체 구간 도보 이동 가능.',
    accessibilityRating: 2,
    image:
      'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=800',
  },
  {
    id: 7,
    name: '포항 운하',
    type: 'spot',
    lat: 36.0249,
    lng: 129.3596,
    tags: ['운하', '야경', '크루즈', '산책'],
    address: '경북 포항시 북구 흥해읍 초곡리',
    description:
      '동빈내항과 형산강을 연결하는 인공 운하. 산책로와 야간 조명이 잘 갖춰져 있어 저녁 산책 코스로 인기가 높습니다. 운하 크루즈도 운영 중.',
    accessDesc:
      '중앙상가에서 도보 약 15분. 전 구간 평탄한 산책로로 구성되어 있어 편하게 이동 가능.',
    accessibilityRating: 2,
    image:
      'https://images.unsplash.com/photo-1530023367847-a683933f4172?auto=format&fit=crop&q=80&w=800',
  },
  ...API_SPOTS,
];

/** id로 스팟 단건 조회 */
export function getSpotById(id) {
  return ALL_SPOTS.find((s) => String(s.id) === String(id));
}
