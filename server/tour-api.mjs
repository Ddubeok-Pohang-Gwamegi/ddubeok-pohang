const KOR_SERVICE_BASE = 'https://apis.data.go.kr/B551011/KorService2';
const LOCGO_SERVICE_BASE = 'https://apis.data.go.kr/B551011/LocgoHubTarService1';

const POHANG_DISTRICTS = [
  { code: '47111', name: '포항시 남구' },
  { code: '47113', name: '포항시 북구' },
];

const VERIFIED_ALIAS_MATCHES = new Map([
  ['환호공원', '환호공원/스페이스워크'],
  ['Park1538 포스코역사박물관', 'Park1538 포스코역사관박물관'],
  ['연일중명자연생태공원', '중명자연생태공원'],
  ['연오랑세오녀테마공원 귀비고', '연오랑세오녀테마공원'],
  ['포항 남부종합시장', '남부종합시장'],
  ['청하공진시장 (1, 6일)', '청하공진시장'],
  ['에이원호텔 해도점', 'A1호텔/해도점'],
  ['죽림사(포항)', '죽림사'],
  ['포항 북부시장', '영일대북부시장'],
  ['삼정해수욕장', '삼정해변'],
  ['곤륜산 활공장', '곤륜산패러글라이딩활공장'],
  ['연산온천파크', '보경사온천파크&글램핑'],
  ['11애비뉴호텔', '스위스벨라호텔/포항죽도점'],
].map(([korName, hubName]) => [normalizeName(korName), normalizeName(hubName)]));

const CONTENT_TYPE_LABELS = {
  '12': '관광지',
  '14': '문화시설',
  '15': '축제·행사',
  '25': '여행코스',
  '28': '레포츠',
  '32': '숙박',
  '38': '쇼핑',
  '39': '음식점',
};

export class TourApiError extends Error {
  constructor(message, { code = 'UPSTREAM_ERROR', status = 502 } = {}) {
    super(message);
    this.name = 'TourApiError';
    this.code = code;
    this.status = status;
  }
}

function getServiceKey() {
  const serviceKey = process.env.KTO_TOUR_API_KEY?.trim();
  if (!serviceKey) {
    throw new TourApiError('관광공사 API 인증키가 설정되지 않았습니다.', {
      code: 'CONFIG_ERROR',
      status: 500,
    });
  }
  return serviceKey;
}

function normalizeHttps(url) {
  if (!url) return '';
  return String(url).replace(/^http:\/\//i, 'https://');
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

function getItems(payload) {
  const item = payload?.response?.body?.items?.item;
  if (!item) return [];
  return Array.isArray(item) ? item : [item];
}

async function requestKorService(endpoint, params = {}) {
  return requestTourService(KOR_SERVICE_BASE, endpoint, params);
}

async function requestLocgoService(endpoint, params = {}) {
  return requestTourService(LOCGO_SERVICE_BASE, endpoint, params);
}

async function requestTourService(baseUrl, endpoint, params = {}) {
  const searchParams = new URLSearchParams({
    serviceKey: getServiceKey(),
    MobileOS: 'ETC',
    MobileApp: 'DdubeokPohang',
    _type: 'json',
    pageNo: '1',
    ...Object.fromEntries(
      Object.entries(params).map(([key, value]) => [key, String(value)]),
    ),
  });

  let response;
  try {
    response = await fetch(`${baseUrl}/${endpoint}?${searchParams}`);
  } catch {
    throw new TourApiError('관광공사 API에 연결할 수 없습니다.');
  }

  if (!response.ok) {
    throw new TourApiError(`관광공사 API가 HTTP ${response.status}로 응답했습니다.`);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new TourApiError('관광공사 API 응답을 해석할 수 없습니다.');
  }

  const header = payload?.response?.header;
  if (!header || header.resultCode !== '0000') {
    const resultCode = header?.resultCode ?? payload?.resultCode ?? 'UNKNOWN';
    throw new TourApiError(`관광공사 API 오류가 발생했습니다. (${resultCode})`);
  }

  return payload;
}

function normalizeName(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase('ko-KR')
    .replace(/[^0-9a-z가-힣]/g, '');
}

function getYearMonthMonthsAgo(monthsAgo, date = new Date()) {
  const targetMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - monthsAgo, 1));
  return `${targetMonth.getUTCFullYear()}${String(targetMonth.getUTCMonth() + 1).padStart(2, '0')}`;
}

function getTodayDate(date = new Date()) {
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, '0'),
    String(date.getUTCDate()).padStart(2, '0'),
  ].join('');
}

function resolveHubUsage(item) {
  if (item.hubCtgryLclsNm === '숙박') return 'lodging';

  const name = item.hubTatsNm ?? '';
  if (/(?:공항|역|터미널)$|여객선터미널/.test(name)) return 'transport_hub';
  if (/(?:CGV|메가박스|롯데시네마|롯데백화점)/i.test(name)) return 'commercial_facility';
  if (/(?:CC|파크골프장)$/.test(name)) return 'leisure_facility';
  return 'tourist_spot';
}

function resolveKorUsage(contentTypeId) {
  if (['12', '14', '15'].includes(contentTypeId)) return 'tourist_spot';
  if (contentTypeId === '28') return 'leisure_facility';
  if (contentTypeId === '32') return 'lodging';
  if (contentTypeId === '38') return 'shopping';
  if (contentTypeId === '39') return 'food';
  return 'support';
}

function resolveDistrict(address) {
  if (/포항시\s*남구/.test(address)) return '포항시 남구';
  if (/포항시\s*북구/.test(address)) return '포항시 북구';
  return '';
}

export function normalizeListItem(item) {
  const contentTypeId = String(item.contenttypeid ?? '');
  const categoryLabel = CONTENT_TYPE_LABELS[contentTypeId] ?? '관광콘텐츠';
  const address = [item.addr1, item.addr2].filter(Boolean).join(' ').trim();

  return {
    id: String(item.contentid),
    contentId: String(item.contentid),
    contentTypeId,
    name: item.title ?? '',
    type: 'api_spot',
    categoryLabel,
    tags: [categoryLabel],
    address,
    district: resolveDistrict(address),
    lat: item.mapy ? Number(item.mapy) : null,
    lng: item.mapx ? Number(item.mapx) : null,
    image: normalizeHttps(item.firstimage),
    thumbnail: normalizeHttps(item.firstimage2),
    description: '',
    accessDesc: '',
    accessibilityRating: 0,
    copyrightType: item.cpyrhtDivCd ?? '',
    modifiedAt: item.modifiedtime ?? '',
    usage: resolveKorUsage(contentTypeId),
    spotRole: resolveKorUsage(contentTypeId) === 'tourist_spot' ? 'general_spot' : 'support',
    sourceApi: 'KorService2',
    detailAvailable: true,
    source: '한국관광공사 KorService2',
  };
}

function normalizeHubItem(item) {
  const usage = resolveHubUsage(item);
  return {
    id: `locgo-${item.hubTatsCd}`,
    hubId: String(item.hubTatsCd ?? ''),
    name: item.hubTatsNm ?? '',
    type: 'api_spot',
    categoryLabel: item.hubCtgryMclsNm ?? item.hubCtgryLclsNm ?? '중심 스팟',
    category: item.hubCtgryLclsNm ?? '',
    subcategory: item.hubCtgryMclsNm ?? '',
    tags: [item.hubCtgryMclsNm ?? item.hubCtgryLclsNm].filter(Boolean),
    address: '',
    district: item.signguNm ?? '',
    lat: item.mapY ? Number(item.mapY) : null,
    lng: item.mapX ? Number(item.mapX) : null,
    image: '',
    thumbnail: '',
    description: '',
    accessDesc: '',
    accessibilityRating: 0,
    baseYearMonth: item.baseYm ?? '',
    sourceRank: Number(item.hubRank),
    rank: Number(item.hubRank),
    usage,
    spotRole: usage === 'tourist_spot' ? 'hub_spot' : 'support',
    sourceApi: 'LocgoHubTarService1',
    detailAvailable: false,
    source: '한국관광공사 LocgoHubTarService1',
  };
}

function cleanHubSpots(items) {
  const seen = new Set();
  const cleaned = items
    .map(normalizeHubItem)
    .sort((a, b) => a.district.localeCompare(b.district, 'ko') || a.sourceRank - b.sourceRank)
    .filter((spot) => {
      if (/POEX.*건축중/.test(spot.name)) return false;
      const key = `${spot.district}:${normalizeName(spot.name)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  for (const district of POHANG_DISTRICTS) {
    cleaned
      .filter((spot) => spot.district === district.name)
      .forEach((spot, index) => {
        spot.rank = index + 1;
      });
  }
  return cleaned;
}

async function removeExpiredEvents(spots) {
  const today = getTodayDate();
  return Promise.all(spots.map(async (spot) => {
    if (spot.contentTypeId !== '15') return spot;
    const introPayload = await requestKorService('detailIntro2', {
      contentId: spot.contentId,
      contentTypeId: spot.contentTypeId,
      numOfRows: '20',
    });
    const eventEndDate = String(getItems(introPayload)[0]?.eventenddate ?? '');
    return eventEndDate && eventEndDate < today ? null : spot;
  })).then((results) => results.filter(Boolean));
}

function mergeTourSpots(hubSpots, korSpots) {
  const hubByName = new Map(hubSpots.map((spot) => [normalizeName(spot.name), spot]));
  const additionalSpots = [];

  for (const korSpot of korSpots) {
    const normalizedKorName = normalizeName(korSpot.name);
    const hubName = VERIFIED_ALIAS_MATCHES.get(normalizedKorName) ?? normalizedKorName;
    const hubSpot = hubByName.get(hubName);

    if (!hubSpot) {
      additionalSpots.push(korSpot);
      continue;
    }

    Object.assign(hubSpot, {
      contentId: korSpot.contentId,
      contentTypeId: korSpot.contentTypeId,
      address: korSpot.address,
      image: korSpot.image,
      thumbnail: korSpot.thumbnail,
      copyrightType: korSpot.copyrightType,
      modifiedAt: korSpot.modifiedAt,
      detailAvailable: true,
      matchedKorName: korSpot.name,
      source: '한국관광공사 LocgoHubTarService1 + KorService2',
    });
  }

  return [...hubSpots, ...additionalSpots];
}

async function getLatestHubPayloads(date = new Date()) {
  for (let monthsAgo = 1; monthsAgo <= 6; monthsAgo += 1) {
    const baseYearMonth = getYearMonthMonthsAgo(monthsAgo, date);
    const payloads = await Promise.all(POHANG_DISTRICTS.map((district) => (
      requestLocgoService('areaBasedList1', {
        numOfRows: '100',
        baseYm: baseYearMonth,
        areaCd: '47',
        signguCd: district.code,
      })
    )));

    if (payloads.every((payload) => getItems(payload).length > 0)) {
      return { baseYearMonth, payloads };
    }
  }

  throw new TourApiError('최근 중심 스팟 데이터를 찾을 수 없습니다.');
}

export async function getTourSpots() {
  const [korPayload, hubResult] = await Promise.all([
    requestKorService('areaBasedList2', {
      areaCode: '35',
      sigunguCode: '23',
      numOfRows: '500',
      arrange: 'O',
    }),
    getLatestHubPayloads(),
  ]);

  const hubSpots = cleanHubSpots(hubResult.payloads.flatMap(getItems));
  const korCandidates = getItems(korPayload)
    .map(normalizeListItem)
    .filter((spot) => (
      Number.isFinite(spot.lat)
      && Number.isFinite(spot.lng)
      && spot.contentTypeId !== '25'
    ));
  const korSpots = await removeExpiredEvents(korCandidates);
  const spots = mergeTourSpots(hubSpots, korSpots);
  const countsBySpotRole = Object.fromEntries(
    ['hub_spot', 'general_spot', 'support'].map((role) => [
      role,
      spots.filter((spot) => spot.spotRole === role).length,
    ]),
  );

  return {
    source: 'live',
    provider: '한국관광공사 LocgoHubTarService1 + KorService2',
    fetchedAt: new Date().toISOString(),
    baseYearMonth: hubResult.baseYearMonth,
    totalCount: spots.length,
    countsBySpotRole,
    spots,
  };
}

export async function getTourSpotDetail(contentId) {
  if (!/^\d+$/.test(String(contentId ?? ''))) {
    throw new TourApiError('올바른 관광 콘텐츠 ID가 아닙니다.', {
      code: 'INVALID_ID',
      status: 400,
    });
  }

  const [commonPayload, imagePayload] = await Promise.all([
    requestKorService('detailCommon2', {
      contentId,
      numOfRows: '20',
    }),
    requestKorService('detailImage2', {
      contentId,
      imageYN: 'Y',
      numOfRows: '100',
    }),
  ]);
  const common = getItems(commonPayload)[0];

  if (!common) {
    throw new TourApiError('관광 콘텐츠를 찾을 수 없습니다.', {
      code: 'NOT_FOUND',
      status: 404,
    });
  }

  const contentTypeId = String(common.contenttypeid ?? '');
  const introPayload = await requestKorService('detailIntro2', {
    contentId,
    contentTypeId,
    numOfRows: '20',
  });

  const intro = getItems(introPayload)[0] ?? {};
  const images = getItems(imagePayload).map((image) => ({
    originalUrl: normalizeHttps(image.originimgurl),
    thumbnailUrl: normalizeHttps(image.smallimageurl),
    copyrightType: image.cpyrhtDivCd ?? '',
    name: image.imgname ?? '',
  }));
  const base = normalizeListItem(common);
  const gallery = [base.image, ...images.map((image) => image.originalUrl)]
    .filter(Boolean)
    .filter((url, index, all) => all.indexOf(url) === index);

  return {
    source: 'live',
    provider: '한국관광공사 KorService2',
    fetchedAt: new Date().toISOString(),
    spot: {
      ...base,
      description: stripHtml(common.overview),
      gallery,
      homepage: stripHtml(common.homepage),
      telephone: common.tel ?? intro.infocenter ?? '',
      operation: {
        useTime: intro.usetime ?? '',
        restDate: intro.restdate ?? '',
        parking: intro.parking ?? '',
        pet: intro.chkpet ?? '',
      },
      images,
    },
  };
}

export function toErrorResponse(error) {
  if (error instanceof TourApiError) {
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
