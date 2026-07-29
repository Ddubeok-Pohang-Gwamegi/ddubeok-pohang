const PHOTO_GALLERY_BASE = 'https://apis.data.go.kr/B551011/PhotoGalleryService1';
const DURUNUBI_BASE = 'https://apis.data.go.kr/B551011/Durunubi';
const RELATED_TOUR_BASE = 'https://apis.data.go.kr/B551011/TarRlteTarService1';
const BUS_STATION_BASE = 'https://apis.data.go.kr/1613000/BusSttnInfoInqireService';
const BUS_ROUTE_BASE = 'https://apis.data.go.kr/1613000/BusRouteInfoInqireService';
const BUS_ARRIVAL_BASE = 'https://apis.data.go.kr/1613000/ArvlInfoInqireService';
const KAKAO_LOCAL_BASE = 'https://dapi.kakao.com/v2/local/search/keyword.json';

const POHANG_CITY_CODE = '37010';
const POHANG_DISTRICT_CODES = ['47111', '47113'];
const HAEPAARANG_ROUTE_ID = 'T_THEME_MNG0000011235';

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
  const payload = await requestKto(PHOTO_GALLERY_BASE, 'gallerySearchList1', {
    keyword,
    arrange: 'A',
    numOfRows: '50',
  });

  const candidates = getItems(payload).map((item) => {
    const title = item.galTitle ?? '';
    const location = item.galPhotographyLocation ?? '';
    const searchKeywords = item.galSearchKeyword ?? '';
    return {
      photoId: String(item.galContentId ?? ''),
      title,
      imageUrl: normalizeHttps(item.galWebImageUrl),
      photographyMonth: String(item.galPhotographyMonth ?? ''),
      location,
      photographer: item.galPhotographer ?? '',
      searchKeywords,
      isPohang: /포항/.test(`${title} ${location} ${searchKeywords}`),
      modifiedAt: String(item.galModifiedtime ?? ''),
    };
  });

  return {
    source: 'live',
    provider: '한국관광공사 PhotoGalleryService1',
    fetchedAt: new Date().toISOString(),
    keyword,
    upstreamTotalCount: getTotalCount(payload),
    totalCount: candidates.filter((candidate) => candidate.isPohang).length,
    photos: candidates.filter((candidate) => candidate.isPohang),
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

export async function searchKakaoPlaces(queryValue, options = {}) {
  const query = requireText(queryValue, '검색어');
  const params = new URLSearchParams({
    query,
    page: String(Math.min(Math.max(Number(options.page) || 1, 1), 45)),
    size: String(Math.min(Math.max(Number(options.size) || 15, 1), 15)),
  });

  if (options.lat !== undefined || options.lng !== undefined) {
    const lat = requireCoordinate(options.lat, '위도', -90, 90);
    const lng = requireCoordinate(options.lng, '경도', -180, 180);
    params.set('x', String(lng));
    params.set('y', String(lat));
    params.set('radius', String(Math.min(Math.max(Number(options.radius) || 20000, 0), 20000)));
    params.set('sort', 'distance');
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
