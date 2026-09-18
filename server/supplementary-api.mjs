import { getVerifiedOpenLicenseImage } from '../src/data/verifiedOpenLicenseImages.js';
import {
  calculateHaeparangOverlapRatio,
  parseGpxCoordinates,
} from '../src/lib/routing/haeparang.js';

const PHOTO_GALLERY_BASE = 'https://apis.data.go.kr/B551011/PhotoGalleryService1';
const KOR_SERVICE_BASE = 'https://apis.data.go.kr/B551011/KorService2';
const DURUNUBI_BASE = 'https://apis.data.go.kr/B551011/Durunubi';
const RELATED_TOUR_BASE = 'https://apis.data.go.kr/B551011/TarRlteTarService1';
const BUS_STATION_BASE = 'https://apis.data.go.kr/1613000/BusSttnInfoInqireService';
const BUS_ROUTE_BASE = 'https://apis.data.go.kr/1613000/BusRouteInfoInqireService';
const BUS_ARRIVAL_BASE = 'https://apis.data.go.kr/1613000/ArvlInfoInqireService';
const BUS_LOCATION_BASE = 'https://apis.data.go.kr/1613000/BusLcInfoInqireService';
const KAKAO_LOCAL_BASE = 'https://dapi.kakao.com/v2/local/search/keyword.json';
const KAKAO_WALK_BASE = 'https://dapi.kakao.com/v2/routing/walk';

const POHANG_CITY_CODE = '37010';
const POHANG_DISTRICT_CODES = ['47111', '47113'];
const HAEPAARANG_ROUTE_ID = 'T_THEME_MNG0000011235';
const VERIFIED_PHOTO_SEARCH_ALIASES = new Map([
  ['죽도시장', ['포항 죽도시장']],
  ['영일대해수욕장', ['영일대', '영일정', '포항 영일대해수욕장']],
  ['환호공원스페이스워크', ['환호공원', '스페이스워크', '포항 스페이스워크']],
  ['환호공원', ['스페이스워크', '포항 환호공원']],
  ['해상스카이워크', ['포항 해상스카이워크', '여남 스카이워크', '여남동 해상스카이워크']],
  ['화진해수욕장', ['포항 화진해수욕장', '화진']],
  ['이가리닻전망대', ['포항 이가리닻전망대', '이가리 닻 전망대']],
  ['오도1리해수욕장', ['오도리해수욕장', '오도해수욕장']],
  ['구룡포일본인가옥거리', ['구룡포 일본인 가옥거리', '구룡포 근대문화역사거리']],
]);
const VERIFIED_KOR_IMAGE_SEARCH_ALIASES = new Map([
  ['죽도시장', ['포항 죽도시장']],
  ['영일대해수욕장', ['포항 영일대해수욕장']],
  ['환호공원스페이스워크', ['환호공원', '포항 스페이스워크']],
  ['해상스카이워크', ['포항 해상스카이워크']],
  ['구룡포일본인가옥거리', ['구룡포 일본인 가옥거리']],
  ['구룡포시장', ['구룡포장 (3, 8일)', '구룡포장 (3,8일)']],
].map(([spotName, aliases]) => [normalizeSearchName(spotName), aliases]));
const VERIFIED_OPEN_LICENSE_IMAGES = new Map([
  ['송도해수욕장', {
    title: 'POSCO viewed at Songdo beach',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/POSCO.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:POSCO.jpg',
    author: 'Narnars0',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  }],
  ['영일민속박물관', {
    title: '영일민속박물관',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/%EC%98%81%EC%9D%BC%EB%AF%BC%EC%86%8D%EB%B0%95%EB%AC%BC%EA%B4%80.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:%EC%98%81%EC%9D%BC%EB%AF%BC%EC%86%8D%EB%B0%95%EB%AC%BC%EA%B4%80.jpg',
    author: '문화포털',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  }],
  ['영일대공원', {
    title: 'Yeongildae Pavilion on September 19th, 2016',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Yeongildae_Pavilion_on_September_19th%2C_2016.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Yeongildae_Pavilion_on_September_19th,_2016.jpg',
    author: 'Choi2451',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  }],
  ['환호공원스페이스워크', {
    title: 'SpaceWalk (walkable sculpture, Pohang 2021) Mutter Genth 01',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/SpaceWalk_%28walkable_sculpture%2C_Pohang_2021%29_Mutter_Genth_01.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:SpaceWalk_(walkable_sculpture,_Pohang_2021)_Mutter_Genth_01.jpg',
    author: 'Fixateur',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  }],
  ['상생의손', {
    title: 'Pohang Homigot2',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pohang_Homigot2.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pohang_Homigot2.jpg',
    author: 'Lswhandsome',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  }],
  ['오어사', {
    title: '오어사 전경',
    imageUrl: 'https://www.pohang.go.kr/phtour/data/board/7/904/202210261047_BI5ya10.JPG',
    sourceUrl: 'https://www.pohang.go.kr/phtour/board/view.do?menu_idx=106&board_idx=904&manage_idx=7',
    author: '경상북도 포항시',
    license: '공공누리 출처표시',
    licenseUrl: 'https://www.kogl.or.kr/info/licenseType1.do',
  }],
  ['포항시외버스터미널', {
    title: 'Pohang Bus Terminal',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pohang_Bus_Terminal.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pohang_Bus_Terminal.jpg',
    author: 'SuperSean219',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  }],
  ['포항고속버스터미널', {
    title: 'Pohang express bus terminal 20170429',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pohang_express_bus_terminal_20170429.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pohang_express_bus_terminal_20170429.jpg',
    author: '커뷰',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
  }],
  ['영일만항', {
    title: 'Pohang Yeongil New Port View1',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pohang_Yeongil_New_Port_View1.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pohang_Yeongil_New_Port_View1.jpg',
    author: 'Wtbnt',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  }],
  ['포항영일신항만', {
    title: 'Pohang Yeongil New Port Gate',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pohang_Yeongil_New_Port_Gate.png?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pohang_Yeongil_New_Port_Gate.png',
    author: 'Wtbnt',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  }],
  ['영일대전망대', {
    title: 'Yeongildae Pavilion on September 19th, 2016',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Yeongildae_Pavilion_on_September_19th%2C_2016.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Yeongildae_Pavilion_on_September_19th,_2016.jpg',
    author: 'Choi2451',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  }],
  ['국립등대박물관', {
    title: 'Marine Museum Homigot',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Marine_Museum_Homigot.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Marine_Museum_Homigot.jpg',
    author: 'Paul Bailey',
    license: 'CC BY-SA 2.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/2.0/',
  }],
  ['보경사12폭포', {
    title: 'Waterfalls in South Korea',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Waterfalls_in_South_Korea.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Waterfalls_in_South_Korea.jpg',
    author: 'Heather Carreiro',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  }],
  ['포항역', {
    title: 'Pohang Station 20150505 121051',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pohang_Station_20150505_121051.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pohang_Station_20150505_121051.jpg',
    author: '안우석',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  }],
  ['포항경주공항', {
    title: 'Pohang Airport 20090502',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pohang_Airport_20090502.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pohang_Airport_20090502.jpg',
    author: 'nsq',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  }],
  ['포항운하', {
    title: 'Pohang canal',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pohang_canal.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pohang_canal.jpg',
    author: 'Dlcl5213',
    license: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  }],
  ['화진해수욕장', {
    title: 'Hwajin Beach, Pohang',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Hwajin_Beach%2C_Pohang.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Hwajin_Beach,_Pohang.jpg',
    author: 'Choi2451',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  }],
  ['죽천해수욕장', {
    title: 'Pohang Jukcheon Beach',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Pohang_Jukcheon_Beach.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pohang_Jukcheon_Beach.jpg',
    author: 'Roadgo',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  }],
  ['죽도어시장', {
    title: '죽도어시장내부181115',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/%EC%A3%BD%EB%8F%84%EC%96%B4%EC%8B%9C%EC%9E%A5%EB%82%B4%EB%B6%80181115.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:%EC%A3%BD%EB%8F%84%EC%96%B4%EC%8B%9C%EC%9E%A5%EB%82%B4%EB%B6%80181115.jpg',
    author: 'Cramk777',
    license: 'CC BY-SA 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
  }],
  ['포항흥해향교이팝나무군락', {
    title: '포항 흥해향교 이팝나무 군락',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/%ED%8F%AC%ED%95%AD_%ED%9D%A5%ED%95%B4%ED%96%A5%EA%B5%90_%EC%9D%B4%ED%8C%9D%EB%82%98%EB%AC%B4_%EA%B5%B0%EB%9D%BD.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:%ED%8F%AC%ED%95%AD_%ED%9D%A5%ED%95%B4%ED%96%A5%EA%B5%90_%EC%9D%B4%ED%8C%9D%EB%82%98%EB%AC%B4_%EA%B5%B0%EB%9D%BD.jpg',
    author: '국가유산청(구 문화재청)',
    license: '공공누리 제1유형',
    licenseUrl: 'https://www.kogl.or.kr/info/licenseType1.do',
  }],
  ['구룡포일본인가옥거리', {
    title: 'Guryongpo Japanese House Street 20240113 001',
    imageUrl: 'https://commons.wikimedia.org/wiki/Special:Redirect/file/Guryongpo_Japanese_House_Street_20240113_001.jpg?width=1280',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Guryongpo_Japanese_House_Street_20240113_001.jpg',
    author: 'Mobius6',
    license: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  }],
].map(([spotName, image]) => [normalizeSearchName(spotName), image]));

export class SupplementaryApiError extends Error {
  constructor(message, { code = 'UPSTREAM_ERROR', status = 502 } = {}) {
    super(message);
    this.name = 'SupplementaryApiError';
    this.code = code;
    this.status = status;
  }
}

function requireText(value, label, maxLength = 100) {
  const normalized = String(value ?? '').trim();
  if (!normalized || normalized.length > maxLength) {
    throw new SupplementaryApiError(`${label}이(가) 올바르지 않습니다.`, {
      code: 'INVALID_PARAMETER',
      status: 400,
    });
  }
  return normalized;
}

function requireIdentifier(value, label) {
  const normalized = requireText(value, label, 100);
  if (!/^[0-9A-Za-z_-]+$/.test(normalized)) {
    throw new SupplementaryApiError(`${label}이(가) 올바르지 않습니다.`, {
      code: 'INVALID_PARAMETER',
      status: 400,
    });
  }
  return normalized;
}

function requireCoordinate(value, label, min, max) {
  const coordinate = Number(value);
  if (!Number.isFinite(coordinate) || coordinate < min || coordinate > max) {
    throw new SupplementaryApiError(`${label}이(가) 올바르지 않습니다.`, {
      code: 'INVALID_PARAMETER',
      status: 400,
    });
  }
  return coordinate;
}

function getKtoKey() {
  const key = process.env.KTO_TOUR_API_KEY?.trim();
  if (!key) {
    throw new SupplementaryApiError('관광공사 API 인증키가 설정되지 않았습니다.', {
      code: 'CONFIG_ERROR',
      status: 500,
    });
  }
  return key;
}

function getTagoKey() {
  const key = process.env.TAGO_API_KEY?.trim() || process.env.KTO_TOUR_API_KEY?.trim();
  if (!key) {
    throw new SupplementaryApiError('버스 API 인증키가 설정되지 않았습니다.', {
      code: 'CONFIG_ERROR',
      status: 500,
    });
  }
  return key;
}

function getKakaoRestKey() {
  const key = process.env.KAKAO_REST_API_KEY?.trim();
  if (!key) {
    throw new SupplementaryApiError('카카오 REST API 키가 설정되지 않았습니다.', {
      code: 'CONFIG_ERROR',
      status: 500,
    });
  }
  return key;
}

function normalizeHttps(url) {
  if (!url) return '';
  return String(url).replace(/^http:\/\//i, 'https://');
}

function normalizeSearchName(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase('ko-KR')
    .replace(/[^0-9a-z가-힣]/g, '');
}

function buildPhotoSearchTerms(keyword) {
  const withoutParentheses = keyword.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').trim();
  const splitTerms = withoutParentheses
    .split(/[/·,&+]/)
    .map((term) => term.trim())
    .filter((term) => term.length >= 2);
  const aliases = VERIFIED_PHOTO_SEARCH_ALIASES.get(normalizeSearchName(keyword)) ?? [];
  const baseTerms = [keyword, withoutParentheses, ...splitTerms, ...aliases].filter(Boolean);
  const pohangTerms = baseTerms
    .filter((term) => !/^포항(?:시|\s)/.test(term))
    .map((term) => `포항 ${term}`);

  return [...baseTerms, ...pohangTerms]
    .map((term) => term.replace(/\s+/g, ' ').trim())
    .filter((term, index, all) => term.length >= 2 && all.indexOf(term) === index)
    .slice(0, 10);
}

function getPhotoRelevanceScore(keyword, searchTerms, candidate) {
  const target = normalizeSearchName(keyword);
  const title = normalizeSearchName(candidate.title);
  const combined = normalizeSearchName(
    `${candidate.title} ${candidate.location} ${candidate.searchKeywords}`,
  );
  const aliases = searchTerms
    .map(normalizeSearchName)
    .map((term) => term.replace(/^포항시?/, ''))
    .filter((term, index, all) => (
      term.length >= 2
      && term !== '포항'
      && all.indexOf(term) === index
    ));

  if (title === target) return 100;
  if (title.includes(target) || (target.includes(title) && title.length >= 4)) return 90;
  if (combined.includes(target)) return 80;

  const titleAliasMatches = aliases.filter((alias) => (
    title === alias || title.includes(alias) || (alias.includes(title) && title.length >= 4)
  )).length;
  const combinedAliasMatches = aliases.filter((alias) => combined.includes(alias)).length;

  if (titleAliasMatches >= 2) return 70 + Math.min(titleAliasMatches, 9);
  if (titleAliasMatches === 1 && combinedAliasMatches >= 2) return 65;
  if (combinedAliasMatches >= 2) return 60 + Math.min(combinedAliasMatches, 9);
  if (titleAliasMatches === 1) return 55;
  if (combinedAliasMatches === 1 && aliases.length === 1) return 50;
  return 0;
}

function stripHtml(value) {
  if (!value) return '';
  return String(value)
    .replace(/<br\s*\/?\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .trim();
}

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function distanceInMeters(from, to) {
  const toRadians = (degrees) => degrees * (Math.PI / 180);
  const latitudeDelta = toRadians(to.lat - from.lat);
  const longitudeDelta = toRadians(to.lng - from.lng);
  const fromLatitude = toRadians(from.lat);
  const toLatitude = toRadians(to.lat);
  const haversine = (
    Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(fromLatitude) * Math.cos(toLatitude) * Math.sin(longitudeDelta / 2) ** 2
  );
  return 6371000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function getItems(payload) {
  const item = payload?.response?.body?.items?.item;
  if (!item) return [];
  return Array.isArray(item) ? item : [item];
}

function getTotalCount(payload) {
  return Number(payload?.response?.body?.totalCount ?? getItems(payload).length);
}

async function requestDataGo(baseUrl, endpoint, params, serviceKey, successCodes) {
  const searchParams = new URLSearchParams({
    serviceKey,
    _type: 'json',
    pageNo: '1',
    ...Object.fromEntries(
      Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== null && value !== '')
        .map(([key, value]) => [key, String(value)]),
    ),
  });

  let response;
  try {
    response = await fetch(`${baseUrl}/${endpoint}?${searchParams}`);
  } catch {
    throw new SupplementaryApiError('외부 데이터 API에 연결할 수 없습니다.');
  }

  if (!response.ok) {
    throw new SupplementaryApiError(`외부 데이터 API가 HTTP ${response.status}로 응답했습니다.`);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new SupplementaryApiError('외부 데이터 API 응답을 해석할 수 없습니다.');
  }

  const code = String(payload?.response?.header?.resultCode ?? payload?.resultCode ?? '');
  if (!successCodes.includes(code)) {
    throw new SupplementaryApiError(`외부 데이터 API 오류가 발생했습니다. (${code || 'UNKNOWN'})`);
  }

  return payload;
}

function requestKto(baseUrl, endpoint, params) {
  return requestDataGo(baseUrl, endpoint, {
    MobileOS: 'ETC',
    MobileApp: 'DdubeokPohang',
    ...params,
  }, getKtoKey(), ['0000']);
}

function requestTago(baseUrl, endpoint, params) {
  return requestDataGo(baseUrl, endpoint, params, getTagoKey(), ['00']);
}

function previousYearMonth(date = new Date()) {
  const previousMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1));
  return `${previousMonth.getUTCFullYear()}${String(previousMonth.getUTCMonth() + 1).padStart(2, '0')}`;
}

export async function getPhotoCandidates(keywordValue) {
  const keyword = requireText(keywordValue, '검색어');
  const searchTerms = buildPhotoSearchTerms(keyword);
  const successfulResults = [];
  let firstSearchError;
  for (const searchTerm of searchTerms) {
    try {
      const payload = await requestKto(PHOTO_GALLERY_BASE, 'gallerySearchList1', {
        keyword: searchTerm,
        arrange: 'A',
        numOfRows: '200',
      });
      successfulResults.push({
        searchTerm,
        upstreamTotalCount: getTotalCount(payload),
        items: getItems(payload),
      });
    } catch (error) {
      firstSearchError ??= error;
    }
  }

  if (successfulResults.length === 0) {
    throw firstSearchError ?? new SupplementaryApiError('사진 API 검색에 실패했습니다.');
  }

  const candidates = successfulResults
    .flatMap(({ searchTerm, items }) => items.map((item) => {
      const title = item.galTitle ?? '';
      const location = item.galPhotographyLocation ?? '';
      const searchKeywords = item.galSearchKeyword ?? '';
      const candidate = {
        photoId: String(item.galContentId ?? ''),
        title,
        imageUrl: normalizeHttps(item.galWebImageUrl),
        photographyMonth: String(item.galPhotographyMonth ?? ''),
        location,
        photographer: item.galPhotographer ?? '',
        searchKeywords,
        matchedKeyword: searchTerm,
        isPohang: /포항/.test(`${title} ${location} ${searchKeywords}`),
        modifiedAt: String(item.galModifiedtime ?? ''),
      };
      return {
        ...candidate,
        relevanceScore: getPhotoRelevanceScore(keyword, searchTerms, candidate),
      };
    }))
    .filter((candidate) => (
      candidate.isPohang
      && candidate.imageUrl
      && candidate.relevanceScore > 0
    ))
    .filter((candidate, index, all) => (
      all.findIndex((item) => item.imageUrl === candidate.imageUrl) === index
    ))
    .sort((a, b) => b.relevanceScore - a.relevanceScore);

  return {
    source: 'live',
    provider: '한국관광공사 PhotoGalleryService1',
    fetchedAt: new Date().toISOString(),
    keyword,
    searchTerms,
    upstreamTotalCount: successfulResults.reduce(
      (total, result) => total + result.upstreamTotalCount,
      0,
    ),
    totalCount: candidates.length,
    photos: candidates,
  };
}

export async function getTourSpotImageMatch(options = {}) {
  const name = requireText(options.name, '장소명');
  const district = requireText(options.district, '행정구역', 30);
  const lat = requireCoordinate(options.lat, '위도', -90, 90);
  const lng = requireCoordinate(options.lng, '경도', -180, 180);
  const districtKeyword = /남구/.test(district) ? '남구' : (/북구/.test(district) ? '북구' : '');
  if (!districtKeyword) {
    throw new SupplementaryApiError('행정구역이 올바르지 않습니다.', {
      code: 'INVALID_PARAMETER',
      status: 400,
    });
  }

  const verifiedOpenImage = getVerifiedOpenLicenseImage(name)
    ?? VERIFIED_OPEN_LICENSE_IMAGES.get(normalizeSearchName(name));
  if (verifiedOpenImage) {
    return {
      source: 'verified-open-license',
      provider: verifiedOpenImage.provider ?? 'Wikimedia Commons',
      fetchedAt: new Date().toISOString(),
      match: {
        name,
        distanceMeters: 0,
      },
      images: verifiedOpenImage.images ?? [verifiedOpenImage.imageUrl],
      credits: {
        title: verifiedOpenImage.title,
        sourceUrl: verifiedOpenImage.sourceUrl,
        author: verifiedOpenImage.author,
        license: verifiedOpenImage.license,
        licenseUrl: verifiedOpenImage.licenseUrl,
      },
    };
  }

  const aliases = VERIFIED_KOR_IMAGE_SEARCH_ALIASES.get(normalizeSearchName(name)) ?? [];
  const searchTerms = [name, ...aliases]
    .filter((term, index, all) => term && all.indexOf(term) === index);
  const acceptedNames = new Set(searchTerms.map(normalizeSearchName));
  const successfulResults = [];
  let firstSearchError;
  for (const keyword of searchTerms) {
    try {
      const payload = await requestKto(KOR_SERVICE_BASE, 'searchKeyword2', {
        keyword,
        areaCode: '35',
        sigunguCode: '23',
        arrange: 'O',
        numOfRows: '100',
      });
      successfulResults.push(getItems(payload));
    } catch (error) {
      firstSearchError ??= error;
    }
  }

  if (successfulResults.length === 0) {
    throw firstSearchError ?? new SupplementaryApiError('장소 사진 검색에 실패했습니다.');
  }

  const match = successfulResults
    .flat()
    .filter((item) => (
      acceptedNames.has(normalizeSearchName(item.title))
      && String(item.addr1 ?? '').includes(`포항시 ${districtKeyword}`)
    ))
    .map((item) => ({
      item,
      lat: toNumber(item.mapy),
      lng: toNumber(item.mapx),
    }))
    .filter((item) => Number.isFinite(item.lat) && Number.isFinite(item.lng))
    .map((candidate) => ({
      ...candidate,
      distance: distanceInMeters({ lat, lng }, candidate),
    }))
    .filter((candidate) => candidate.distance <= 3000)
    .sort((a, b) => (
      Number(Boolean(b.item.firstimage)) - Number(Boolean(a.item.firstimage))
      || a.distance - b.distance
    ))[0];

  if (!match) {
    return {
      source: 'live',
      provider: '한국관광공사 KorService2',
      fetchedAt: new Date().toISOString(),
      match: null,
      images: [],
    };
  }

  let detailImages = [];
  try {
    const detailPayload = await requestKto(KOR_SERVICE_BASE, 'detailImage2', {
      contentId: match.item.contentid,
      imageYN: 'Y',
      numOfRows: '100',
    });
    detailImages = getItems(detailPayload)
      .flatMap((item) => [item.originimgurl, item.smallimageurl])
      .map(normalizeHttps)
      .filter(Boolean);
  } catch {
    // The verified first image can still be used when the gallery lookup fails.
  }

  const images = [match.item.firstimage, match.item.firstimage2, ...detailImages]
    .map(normalizeHttps)
    .filter(Boolean)
    .filter((url, index, all) => all.indexOf(url) === index);

  return {
    source: 'live',
    provider: '한국관광공사 KorService2',
    fetchedAt: new Date().toISOString(),
    match: {
      contentId: String(match.item.contentid ?? ''),
      name: match.item.title ?? '',
      address: [match.item.addr1, match.item.addr2].filter(Boolean).join(' ').trim(),
      distanceMeters: Math.round(match.distance),
    },
    images,
  };
}

export async function getPohangWalkingCourses() {
  const payload = await requestKto(DURUNUBI_BASE, 'courseList', {
    routeIdx: HAEPAARANG_ROUTE_ID,
    brdDiv: 'DNWW',
    numOfRows: '100',
  });

  const courses = getItems(payload)
    .filter((item) => item.sigun === '경북 포항시')
    .map((item) => ({
      courseId: String(item.crsIdx ?? ''),
      routeId: String(item.routeIdx ?? ''),
      name: item.crsKorNm ?? '',
      distanceKm: toNumber(item.crsDstnc),
      durationMinutes: toNumber(item.crsTotlRqrmHour),
      difficultyLevel: toNumber(item.crsLevel),
      cycleType: item.crsCycle ?? '',
      summary: stripHtml(item.crsSummary),
      description: stripHtml(item.crsContents),
      tourInfo: stripHtml(item.crsTourInfo),
      travelerInfo: stripHtml(item.travelerinfo),
      district: item.sigun ?? '',
      gpxUrl: normalizeHttps(item.gpxpath),
      modifiedAt: String(item.modifiedtime ?? ''),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true }));

  return {
    source: 'live',
    provider: '한국관광공사 Durunubi',
    fetchedAt: new Date().toISOString(),
    totalCount: courses.length,
    courses,
  };
}

export async function getRelatedSpotCandidates(keywordValue) {
  const keyword = requireText(keywordValue, '관광지명');
  const baseYearMonth = previousYearMonth();
  const payloads = await Promise.all(POHANG_DISTRICT_CODES.map((districtCode) => (
    requestKto(RELATED_TOUR_BASE, 'searchKeyword1', {
      baseYm: baseYearMonth,
      areaCd: '47',
      signguCd: districtCode,
      keyword,
      numOfRows: '1000',
    })
  )));

  const seen = new Set();
  const candidates = payloads
    .flatMap(getItems)
    .filter((item) => POHANG_DISTRICT_CODES.includes(String(item.rlteSignguCd ?? '')))
    .map((item) => ({
      baseYearMonth: String(item.baseYm ?? baseYearMonth),
      centerId: String(item.tAtsCd ?? ''),
      centerName: item.tAtsNm ?? '',
      centerDistrict: item.signguNm ?? '',
      sourceRank: toNumber(item.rlteRank),
      relatedId: String(item.rlteTatsCd ?? ''),
      name: item.rlteTatsNm ?? '',
      district: item.rlteSignguNm ?? '',
      category: item.rlteCtgryLclsNm ?? '',
      subcategory: item.rlteCtgryMclsNm ?? '',
      detailCategory: item.rlteCtgrySclsNm ?? '',
    }))
    .filter((item) => {
      const key = `${item.centerId}:${item.relatedId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => (a.sourceRank ?? Number.MAX_SAFE_INTEGER) - (b.sourceRank ?? Number.MAX_SAFE_INTEGER));

  return {
    source: 'live',
    provider: '한국관광공사 TarRlteTarService1',
    fetchedAt: new Date().toISOString(),
    baseYearMonth,
    keyword,
    totalCount: candidates.length,
    candidates,
  };
}

function normalizeBusStop(item) {
  return {
    stopId: String(item.nodeid ?? ''),
    name: item.nodenm ?? '',
    stopNumber: String(item.nodeno ?? ''),
    cityCode: String(item.citycode ?? POHANG_CITY_CODE),
    lat: toNumber(item.gpslati),
    lng: toNumber(item.gpslong),
  };
}

function normalizeBusRoute(item) {
  return {
    routeId: String(item.routeid ?? ''),
    routeNumber: String(item.routeno ?? ''),
    routeType: item.routetp ?? '',
    startStopName: item.startnodenm ?? '',
    endStopName: item.endnodenm ?? '',
  };
}

export async function getNearbyBusStops(latitudeValue, longitudeValue) {
  const latitude = requireCoordinate(latitudeValue, '위도', -90, 90);
  const longitude = requireCoordinate(longitudeValue, '경도', -180, 180);
  const payload = await requestTago(BUS_STATION_BASE, 'getCrdntPrxmtSttnList', {
    gpsLati: latitude,
    gpsLong: longitude,
    numOfRows: '100',
  });
  const stops = getItems(payload).map(normalizeBusStop);

  return {
    source: 'live',
    provider: '국토교통부 TAGO 버스정류소정보',
    fetchedAt: new Date().toISOString(),
    searchCenter: { lat: latitude, lng: longitude },
    radiusMeters: 500,
    totalCount: stops.length,
    stops,
  };
}

export async function searchBusStops(queryValue) {
  const query = requireText(queryValue, '정류소명');
  const payload = await requestTago(BUS_STATION_BASE, 'getSttnNoList', {
    cityCode: POHANG_CITY_CODE,
    nodeNm: query,
    numOfRows: '100',
  });
  const stops = getItems(payload).map(normalizeBusStop);

  return {
    source: 'live',
    provider: '국토교통부 TAGO 버스정류소정보',
    fetchedAt: new Date().toISOString(),
    query,
    totalCount: stops.length,
    stops,
  };
}

export async function getStopRoutes(stopIdValue) {
  const stopId = requireIdentifier(stopIdValue, '정류소 ID');
  const payload = await requestTago(BUS_STATION_BASE, 'getSttnThrghRouteList', {
    cityCode: POHANG_CITY_CODE,
    nodeId: stopId,
    numOfRows: '500',
  });
  const routes = getItems(payload).map(normalizeBusRoute);

  return {
    source: 'live',
    provider: '국토교통부 TAGO 버스정류소정보',
    fetchedAt: new Date().toISOString(),
    stopId,
    totalCount: routes.length,
    routes,
  };
}

export async function searchBusRoutes(routeNumberValue) {
  const routeNumber = requireText(routeNumberValue, '노선번호', 30);
  const payload = await requestTago(BUS_ROUTE_BASE, 'getRouteNoList', {
    cityCode: POHANG_CITY_CODE,
    routeNo: routeNumber,
    numOfRows: '100',
  });
  const routes = getItems(payload).map(normalizeBusRoute);

  return {
    source: 'live',
    provider: '국토교통부 TAGO 버스노선정보',
    fetchedAt: new Date().toISOString(),
    routeNumber,
    totalCount: routes.length,
    routes,
  };
}

export async function getBusRouteInfo(routeIdValue) {
  const routeId = requireIdentifier(routeIdValue, '노선 ID');
  const payload = await requestTago(BUS_ROUTE_BASE, 'getRouteInfoIem', {
    cityCode: POHANG_CITY_CODE,
    routeId,
  });
  const item = getItems(payload)[0];
  if (!item) {
    throw new SupplementaryApiError('버스 노선을 찾을 수 없습니다.', {
      code: 'NOT_FOUND',
      status: 404,
    });
  }

  return {
    source: 'live',
    provider: '국토교통부 TAGO 버스노선정보',
    fetchedAt: new Date().toISOString(),
    route: {
      ...normalizeBusRoute(item),
      firstBusTime: String(item.startvehicletime ?? ''),
      lastBusTime: String(item.endvehicletime ?? ''),
      intervalMinutes: toNumber(item.intervaltime),
    },
  };
}

export async function getBusRouteStops(routeIdValue) {
  const routeId = requireIdentifier(routeIdValue, '노선 ID');
  const payload = await requestTago(BUS_ROUTE_BASE, 'getRouteAcctoThrghSttnList', {
    cityCode: POHANG_CITY_CODE,
    routeId,
    numOfRows: '500',
  });
  const stops = getItems(payload).map((item) => ({
    ...normalizeBusStop(item),
    order: toNumber(item.nodeord),
    // updowncd: 0=상행(기점→종점), 1=하행. 없으면 null.
    // 이 값이 없으면 상·하행이 order 순서로 섞여 반환되므로 노선 그래프를 만들 수 없다.
    direction: toNumber(item.updowncd),
  }));

  return {
    source: 'live',
    provider: '국토교통부 TAGO 버스노선정보',
    fetchedAt: new Date().toISOString(),
    routeId,
    totalCount: stops.length,
    stops,
  };
}

export async function getBusArrivals(stopIdValue, routeIdValue) {
  const stopId = requireIdentifier(stopIdValue, '정류소 ID');
  const routeId = routeIdValue ? requireIdentifier(routeIdValue, '노선 ID') : '';
  const endpoint = routeId
    ? 'getSttnAcctoSpcifyRouteBusArvlPrearngeInfoList'
    : 'getSttnAcctoArvlPrearngeInfoList';
  const payload = await requestTago(BUS_ARRIVAL_BASE, endpoint, {
    cityCode: POHANG_CITY_CODE,
    nodeId: stopId,
    routeId,
    numOfRows: '100',
  });
  const arrivals = getItems(payload).map((item) => {
    const arrivalSeconds = toNumber(item.arrtime);
    return {
      stopId: String(item.nodeid ?? stopId),
      stopName: item.nodenm ?? '',
      routeId: String(item.routeid ?? ''),
      routeNumber: String(item.routeno ?? ''),
      routeType: item.routetp ?? '',
      arrivalSeconds,
      arrivalMinutes: arrivalSeconds === null ? null : Math.max(1, Math.ceil(arrivalSeconds / 60)),
      remainingStops: toNumber(item.arrprevstationcnt),
      vehicleType: item.vehicletp ?? '',
    };
  });

  return {
    source: 'live',
    provider: '국토교통부 TAGO 버스도착정보',
    fetchedAt: new Date().toISOString(),
    realtime: true,
    stopId,
    routeId: routeId || null,
    totalCount: arrivals.length,
    arrivals,
  };
}

function validateWalkingSegments(segments) {
  if (!Array.isArray(segments) || segments.length === 0 || segments.length > 12) {
    throw new SupplementaryApiError('보행 구간 목록이 올바르지 않습니다.', {
      code: 'INVALID_PARAMETER',
      status: 400,
    });
  }
  return segments.map((segment) => {
    const key = requireText(segment?.key, '보행 구간 키', 160);
    if (!Array.isArray(segment?.coordinates) || segment.coordinates.length < 2 || segment.coordinates.length > 2000) {
      throw new SupplementaryApiError('보행 경로 좌표가 올바르지 않습니다.', {
        code: 'INVALID_PARAMETER',
        status: 400,
      });
    }
    const coordinates = segment.coordinates.map((point) => [
      requireCoordinate(point?.[0], '위도', 35.6, 36.7),
      requireCoordinate(point?.[1], '경도', 128.7, 130.0),
    ]);
    return { key, coordinates };
  });
}

async function fetchDurunubiGpx(gpxUrl) {
  let url;
  try {
    url = new URL(gpxUrl);
  } catch {
    return [];
  }
  if (url.protocol !== 'https:' || url.hostname !== 'www.durunubi.kr' || url.pathname !== '/editImgUp.do') {
    return [];
  }
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/gpx+xml, application/xml, text/xml' },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return [];
    const xml = await response.text();
    if (xml.length > 5_000_000) return [];
    return parseGpxCoordinates(xml);
  } catch {
    return [];
  }
}

/**
 * 요청에 포함된 보행선과 실시간 조회한 포항 해파랑길 GPX의 겹침 비율을 계산한다.
 * GPX와 계산 결과는 서버에 저장하지 않는다.
 */
export async function getHaeparangOverlapScores(segmentsValue) {
  const segments = validateWalkingSegments(segmentsValue);
  const walkingCourses = await getPohangWalkingCourses();
  const courseTracks = await Promise.all(
    walkingCourses.courses
      .filter((course) => course.gpxUrl)
      .map((course) => fetchDurunubiGpx(course.gpxUrl)),
  );
  const validCourseTracks = courseTracks.filter((track) => track.length >= 2);
  if (validCourseTracks.length === 0) {
    throw new SupplementaryApiError('두루누비 보행 코스 좌표를 불러오지 못했습니다.');
  }
  return {
    source: 'live',
    provider: '한국관광공사 Durunubi',
    fetchedAt: new Date().toISOString(),
    courseCount: validCourseTracks.length,
    scores: Object.fromEntries(segments.map((segment) => [
      segment.key,
      calculateHaeparangOverlapRatio(segment.coordinates, validCourseTracks),
    ])),
  };
}

export async function getBusLocations(routeIdValue) {
  const routeId = requireIdentifier(routeIdValue, '노선 ID');
  const payload = await requestTago(BUS_LOCATION_BASE, 'getRouteAcctoBusLcList', {
    cityCode: POHANG_CITY_CODE,
    routeId,
    numOfRows: '100',
  });
  const vehicles = getItems(payload)
    .map((item) => ({
      routeId,
      routeNumber: String(item.routenm ?? ''),
      routeType: item.routetp ?? '',
      vehicleNumber: String(item.vehicleno ?? ''),
      lat: toNumber(item.gpslati),
      lng: toNumber(item.gpslong),
      stopId: String(item.nodeid ?? ''),
      stopName: item.nodenm ?? '',
      stopOrder: toNumber(item.nodeord),
    }))
    .filter((vehicle) => Number.isFinite(vehicle.lat) && Number.isFinite(vehicle.lng));

  return {
    source: 'live',
    provider: '국토교통부 TAGO 버스위치정보',
    fetchedAt: new Date().toISOString(),
    realtime: true,
    routeId,
    totalCount: vehicles.length,
    vehicles,
  };
}

export async function searchKakaoPlaces(queryValue, options = {}) {
  const query = requireText(queryValue, '검색어');
  const params = new URLSearchParams({
    query,
    page: String(Math.min(Math.max(Number(options.page) || 1, 1), 45)),
    size: String(Math.min(Math.max(Number(options.size) || 15, 1), 15)),
  });

  if (options.rect) {
    params.set('rect', String(options.rect));
  } else if (options.lat !== undefined && options.lng !== undefined) {
    const lat = requireCoordinate(options.lat, '위도', -90, 90);
    const lng = requireCoordinate(options.lng, '경도', -180, 180);
    params.set('x', String(lng));
    params.set('y', String(lat));
    params.set('radius', String(Math.min(Math.max(Number(options.radius) || 20000, 0), 20000)));
    if (options.sort) params.set('sort', options.sort);
  } else {
    // 기본 포항시 전체 바운딩 박스 (경도 min, 위도 min, 경도 max, 위도 max)
    params.set('rect', '129.05,35.75,129.65,36.35');
  }

  let response;
  try {
    response = await fetch(`${KAKAO_LOCAL_BASE}?${params}`, {
      headers: { Authorization: `KakaoAK ${getKakaoRestKey()}` },
    });
  } catch {
    throw new SupplementaryApiError('카카오 장소 검색 API에 연결할 수 없습니다.');
  }

  if (!response.ok) {
    throw new SupplementaryApiError(`카카오 장소 검색 API가 HTTP ${response.status}로 응답했습니다.`);
  }

  const payload = await response.json();
  const places = (payload.documents ?? []).map((item) => ({
    placeId: String(item.id ?? ''),
    name: item.place_name ?? '',
    category: item.category_group_name || item.category_name || '',
    address: item.road_address_name || item.address_name || '',
    roadAddress: item.road_address_name ?? '',
    landAddress: item.address_name ?? '',
    lat: toNumber(item.y),
    lng: toNumber(item.x),
    phone: item.phone ?? '',
    placeUrl: item.place_url ?? '',
    distanceMeters: toNumber(item.distance),
  }));

  return {
    source: 'live',
    provider: 'Kakao Local REST API',
    fetchedAt: new Date().toISOString(),
    query,
    totalCount: Number(payload.meta?.total_count ?? places.length),
    isEnd: Boolean(payload.meta?.is_end),
    places,
  };
}

/** 카카오 보행 경로를 정규화한다. REST 응답은 section/road별 vertexes 배열이다. */
export async function getKakaoWalkingRoute(origin, destination) {
  const startLat = requireCoordinate(origin?.lat, '출발 위도', -90, 90);
  const startLng = requireCoordinate(origin?.lng, '출발 경도', -180, 180);
  const endLat = requireCoordinate(destination?.lat, '도착 위도', -90, 90);
  const endLng = requireCoordinate(destination?.lng, '도착 경도', -180, 180);
  const params = new URLSearchParams({
    start_x: String(startLng),
    start_y: String(startLat),
    end_x: String(endLng),
    end_y: String(endLat),
    s_name: String(origin?.name ?? '출발'),
    e_name: String(destination?.name ?? '도착'),
  });

  let response;
  try {
    response = await fetch(`${KAKAO_WALK_BASE}?${params}`, {
      headers: { Authorization: `KakaoAK ${getKakaoRestKey()}` },
    });
  } catch {
    throw new SupplementaryApiError('카카오 보행 경로 API에 연결할 수 없습니다.');
  }
  if (!response.ok) {
    throw new SupplementaryApiError(`카카오 보행 경로 API가 HTTP ${response.status}로 응답했습니다.`, {
      status: response.status === 429 ? 429 : 502,
      code: response.status === 429 ? 'RATE_LIMITED' : 'UPSTREAM_ERROR',
    });
  }

  const payload = await response.json();
  // 도보 API는 자동차/대중교통 API와 달리 route 단일 객체를 반환한다.
  // route.legs[].steps[]의 각 step은 시작·끝 좌표(x/y)와 거리·시간을 가진다.
  const route = payload.route;
  const legs = route?.legs ?? [];
  const coordinates = [];
  const distanceMeters = Number(route?.properties?.totalDistance);
  const durationSeconds = Number(route?.properties?.totalTime);
  for (const leg of legs) {
    for (const step of leg.steps ?? []) {
      const properties = step.properties ?? {};
      const points = step.path?.points ?? [];
      if (points.length > 0) {
        for (const point of points) {
          const lng = Number(point?.[0]);
          const lat = Number(point?.[1]);
          if (Number.isFinite(lat) && Number.isFinite(lng)) coordinates.push([lat, lng]);
        }
      } else {
        const lng = Number(properties.x);
        const lat = Number(properties.y);
        if (Number.isFinite(lat) && Number.isFinite(lng)) coordinates.push([lat, lng]);
      }
    }
  }
  if (coordinates.length < 2 || !Number.isFinite(distanceMeters) || distanceMeters <= 0) {
    throw new SupplementaryApiError('카카오 보행 경로를 찾지 못했습니다.', {
      status: 404,
      code: 'NO_WALKING_ROUTE',
    });
  }
  return {
    source: 'kakao',
    provider: 'Kakao Walking Route API',
    fetchedAt: new Date().toISOString(),
    distanceMeters,
    durationSeconds,
    coordinates,
  };
}

export function toSupplementaryErrorResponse(error) {
  if (error instanceof SupplementaryApiError) {
    return {
      status: error.status,
      body: { error: { code: error.code, message: error.message } },
    };
  }
  return {
    status: 500,
    body: { error: { code: 'INTERNAL_ERROR', message: '서버 오류가 발생했습니다.' } },
  };
}
