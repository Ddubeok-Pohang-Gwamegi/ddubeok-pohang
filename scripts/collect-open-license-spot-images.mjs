import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { getVerifiedOpenLicenseImage } from '../src/data/verifiedOpenLicenseImages.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = path.join(ROOT_DIR, 'scripts', '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'open-license-spot-images.json');
const SPOT_FILE = path.join(ROOT_DIR, 'src', 'data', 'pohang-tour-spots-copy.json');
const KOR_SERVICE_BASE = 'https://apis.data.go.kr/B551011/KorService2';
const PHOTO_GALLERY_BASE = 'https://apis.data.go.kr/B551011/PhotoGalleryService1';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const OPENVERSE_API = 'https://api.openverse.org/v1/images/';
const USER_AGENT = 'DdubeokPohangPhotoResearch/1.0 (https://github.com/Ddubeok-Pohang-Gwamegi/Ddubeok_Pohang_prototype)';
const EXCLUDED_USAGES = new Set(['lodging', 'commercial_facility', 'food']);
const PHOTO_DELAY_MS = 2200;
const KOR_DELAY_MS = 700;
const OPENVERSE_DELAY_MS = 4100;
const DISCOVERY_TERMS = [
  '포항 시장',
  '포항 공원',
  '포항 방파제',
  '포항 항구',
  '포항 문화시설',
  '포항 체육시설',
  '포항 해수욕장',
  '포항 숲',
  '포항 산',
  '포항 미술관',
];

const SEARCH_ALIASES = new Map(Object.entries({
  구룡포시장: ['구룡포장', '구룡포 전통시장'],
  송도솔밭도시숲: ['송도솔밭', '송도 솔숲', '송도도시숲'],
  해군항공사령부항공역사관: ['해군 항공역사관', '포항 항공역사관'],
  포항운하관: ['포항운하'],
  '호미반도해안둘레길/2코스': ['호미반도 해안둘레길', '호미반도둘레길'],
  동백꽃필무렵촬영지: ['동백꽃 필 무렵 촬영지', '구룡포 드라마 촬영지'],
  포항신항: ['포항 신항'],
  연일중앙시장: ['연일시장'],
  포항큰동해시장: ['큰동해시장'],
  '포항철길숲/활력의길': ['포항철길숲', '포항 철길숲', '철길숲'],
  죽도시장: ['포항 죽도시장', '죽도어시장'],
  해상스카이워크: ['여남 해상스카이워크', '여남동 해상스카이워크'],
  이가리간이해수욕장: ['이가리해수욕장', '이가리 간이해수욕장'],
  사방기념관: ['사방기념공원'],
  신항만방파제: ['영일만항 북방파제', '영일만항 방파제'],
  조사리간이해수욕장: ['조사리해수욕장', '조사리 간이해수욕장'],
  대구교육해양수련원: ['대구광역시교육청 해양수련원'],
  포항영일만항여객쉼터: ['영일만항 여객쉼터'],
  '경상북도교육청/수학문화관': ['경상북도교육청 수학문화관', '경북수학문화관'],
  'POSCO/월포수련관': ['포스코 월포수련관'],
  포항청소년수련관: ['포항시 청소년수련관'],
  비학산자연휴양림: ['비학산 자연휴양림'],
  '포항영일신항만/일반부두': ['포항영일신항만', '영일만항 일반부두'],
  '월드킹/포항점': ['월드킹 포항점'],
  포항스틸러스클럽하우스: ['포항 스틸러스 클럽하우스'],
  '포항 달전재사와 하학재': ['달전재사와 하학재', '포항 달전재사', '하학재'],
}));

SEARCH_ALIASES.set('동백꽃필무렵촬영지', [
  ...SEARCH_ALIASES.get('동백꽃필무렵촬영지'),
  '구룡포 근대문화역사거리',
]);

const KOR_KEYWORD_FORCE_NAMES = new Set([
  '포항운하관',
  '호미반도해안둘레길/2코스',
  '동백꽃필무렵촬영지',
  '죽도시장',
  '영일대해수욕장',
]);

const OPENVERSE_ALIASES = new Map(Object.entries({
  구룡포시장: ['Guryongpo Market'],
  일월문화공원: ['Ilwol Culture Park Pohang'],
  송도솔밭도시숲: ['Songdo Pine Forest Pohang'],
  해군항공사령부항공역사관: ['Pohang Naval Aviation Museum'],
  포항야구장: ['Pohang Baseball Stadium'],
  효자아트홀: ['Hyoja Art Hall Pohang'],
  임곡항: ['Imgok Port Pohang'],
  포항신항: ['Pohang New Port'],
  독수리바위: ['Eagle Rock Pohang'],
  삼정방파제: ['Samjeong Breakwater Pohang'],
  형산강장미원: ['Hyeongsan River Rose Garden'],
  '포항철길숲/활력의길': ['Pohang Railroad Forest'],
  포항철길숲: ['Pohang Railroad Forest'],
  방석항: ['Bangseok Port Pohang'],
  울릉크루즈여객터미널: ['Ulleung Cruise Terminal Pohang'],
  이가리간이해수욕장: ['Igari Beach Pohang'],
  흥해시장: ['Heunghae Market Pohang'],
  포항시립미술관: ['Pohang Museum of Steel Art'],
  기청산식물원: ['Gicheongsan Botanical Garden'],
  이가리방파제: ['Igari Breakwater Pohang'],
  여남방파제: ['Yeonnam Breakwater Pohang'],
  동빈문화창고1969: ['Dongbin Cultural Warehouse 1969'],
  창포지: ['Changpoji Reservoir Pohang'],
  조사리방파제: ['Josari Breakwater Pohang'],
  비학산자연휴양림: ['Bihaksan Recreational Forest'],
  칠포방파제: ['Chilpo Breakwater Pohang'],
  원법사: ['Wonbeopsa Temple Pohang'],
  곤륜산: ['Gonryunsan Pohang'],
  덕수공원: ['Deoksu Park Pohang'],
  '포항 달전재사와 하학재': ['Pohang Daljeon Jaesa'],
}));

function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  return Object.fromEntries(fs.readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const separator = line.indexOf('=');
      const key = line.slice(0, separator).trim();
      const value = line.slice(separator + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
      return [key, value];
    }));
}

function normalizeName(value) {
  return String(value ?? '')
    .normalize('NFKC')
    .toLocaleLowerCase('ko-KR')
    .replace(/[^0-9a-z가-힣]/g, '');
}

function normalizeHttps(value) {
  return String(value ?? '').replace(/^http:\/\//i, 'https://');
}

function unique(values) {
  return values.filter(Boolean).filter((value, index, all) => all.indexOf(value) === index);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function distanceMeters(a, b) {
  const radians = (degrees) => degrees * (Math.PI / 180);
  const latitudeDelta = radians(b.lat - a.lat);
  const longitudeDelta = radians(b.lng - a.lng);
  const value = (
    Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(longitudeDelta / 2) ** 2
  );
  return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function getItems(payload) {
  const items = payload?.response?.body?.items?.item;
  if (!items) return [];
  return Array.isArray(items) ? items : [items];
}

function loadCache() {
  if (!fs.existsSync(CACHE_FILE)) {
    return { version: 1, requests: 0, korAreaItems: null, spots: {} };
  }
  return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
}

function saveCache(cache) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(CACHE_FILE, `${JSON.stringify({ ...cache, updatedAt: new Date().toISOString() }, null, 2)}\n`);
}

function loadTargets() {
  const payload = JSON.parse(fs.readFileSync(SPOT_FILE, 'utf8'));
  return payload.spots.filter((spot) => (
    !spot.image
    && !spot.thumbnail
    && !getVerifiedOpenLicenseImage(spot.name)
    && !EXCLUDED_USAGES.has(spot.usage)
  ));
}

function parseArguments() {
  const args = new Set(process.argv.slice(2));
  const limitArg = process.argv.find((arg) => arg.startsWith('--limit='));
  const hasExplicitMode = ['--gallery', '--discover', '--commons-nearby', '--openverse', '--openverse-pohang', '--kor-keyword']
    .some((mode) => args.has(mode));
  return {
    useKor: args.has('--kor') || !hasExplicitMode,
    useGallery: args.has('--gallery'),
    useDiscovery: args.has('--discover'),
    useCommonsNearby: args.has('--commons-nearby'),
    useOpenverse: args.has('--openverse'),
    useOpenversePohang: args.has('--openverse-pohang'),
    useKorKeyword: args.has('--kor-keyword'),
    limit: limitArg ? Math.max(1, Number(limitArg.split('=')[1]) || 1) : 100,
  };
}

async function collectOpenversePohang(cache, budget) {
  cache.openversePohangPages ??= {};
  for (let page = 1; page <= 12 && budget.used < budget.limit; page += 1) {
    if (Object.hasOwn(cache.openversePohangPages, page)) continue;
    console.log(`[Openverse Pohang] page ${page}/12`);
    const params = new URLSearchParams({ q: 'Pohang', page: String(page), page_size: '20' });
    const response = await fetch(`${OPENVERSE_API}?${params}`, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
    });
    if (response.status === 429 || response.status === 503) {
      throw new Error(`STOP_OPENVERSE_HTTP_${response.status}`);
    }
    if (!response.ok) throw new Error(`OPENVERSE_HTTP_${response.status}`);
    const payload = await response.json();
    cache.openversePohangPages[page] = normalizeOpenverseCandidates('Pohang', payload);
    cache.openverseRequests = (cache.openverseRequests ?? 0) + 1;
    budget.used += 1;
    saveCache(cache);
    await sleep(6000);
  }
}

function loadKorKeywordTargets() {
  const payload = JSON.parse(fs.readFileSync(SPOT_FILE, 'utf8'));
  return payload.spots.filter((spot) => (
    !spot.image
    && !spot.thumbnail
    && !EXCLUDED_USAGES.has(spot.usage)
    && (!getVerifiedOpenLicenseImage(spot.name) || KOR_KEYWORD_FORCE_NAMES.has(spot.name))
  ));
}

async function requestOpenverse(term) {
  const params = new URLSearchParams({ q: term, page_size: '20' });
  const response = await fetch(`${OPENVERSE_API}?${params}`, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
  });
  if (response.status === 429 || response.status === 503) {
    throw new Error(`STOP_OPENVERSE_HTTP_${response.status}`);
  }
  if (!response.ok) throw new Error(`OPENVERSE_HTTP_${response.status}`);
  return response.json();
}

function normalizeOpenverseCandidates(term, payload) {
  const acceptedLicenses = new Set(['by', 'by-sa', 'cc0', 'pdm']);
  const normalizedTerm = normalizeName(term);
  return (payload.results ?? []).map((item) => {
    const tags = (item.tags ?? []).map((tag) => tag.name).filter(Boolean);
    const combined = normalizeName(`${item.title ?? ''} ${tags.join(' ')}`);
    return {
      id: item.id,
      title: item.title ?? '',
      imageUrl: normalizeHttps(item.url),
      thumbnail: normalizeHttps(item.thumbnail),
      sourceUrl: item.foreign_landing_url ?? item.detail_url ?? '',
      author: item.creator ?? '',
      authorUrl: item.creator_url ?? '',
      license: item.license ?? '',
      licenseUrl: item.license_url ?? '',
      provider: item.provider ?? '',
      source: item.source ?? '',
      tags,
      matchedTerm: term,
      exactTermMatch: combined.includes(normalizedTerm),
    };
  }).filter((item) => (
    item.imageUrl
    && item.sourceUrl
    && acceptedLicenses.has(item.license)
  ));
}

async function collectOpenverse(cache, targets, budget) {
  cache.openverseRequests ??= 0;
  for (const spot of targets) {
    const terms = OPENVERSE_ALIASES.get(spot.name) ?? [];
    if (terms.length === 0) continue;
    const entry = cache.spots[spot.name] ??= {};
    entry.openverseTerms ??= {};
    for (const term of terms) {
      const cacheKey = `review:${term}`;
      if (budget.used >= budget.limit) return;
      if (Object.hasOwn(entry.openverseTerms, cacheKey)) continue;
      console.log(`[Openverse ${budget.used + 1}/${budget.limit}] ${spot.name} <- ${term}`);
      const payload = await requestOpenverse(term);
      budget.used += 1;
      cache.openverseRequests += 1;
      entry.openverseTerms[cacheKey] = normalizeOpenverseCandidates(term, payload);
      saveCache(cache);
      await sleep(OPENVERSE_DELAY_MS);
    }
  }
}

function stripHtml(value) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function requestCommonsNearby(spot) {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    maxlag: '5',
    generator: 'geosearch',
    ggsprimary: 'all',
    ggsnamespace: '6',
    ggscoord: `${spot.lat}|${spot.lng}`,
    ggsradius: '1000',
    ggslimit: '20',
    prop: 'imageinfo|coordinates',
    iiprop: 'url|extmetadata|mime',
    iiurlwidth: '1280',
    coprimary: 'all',
  });
  const response = await fetch(`${COMMONS_API}?${params}`, {
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
      'Api-User-Agent': USER_AGENT,
    },
  });
  if (response.status === 429 || response.status === 503) {
    throw new Error(`STOP_COMMONS_HTTP_${response.status}`);
  }
  if (!response.ok) throw new Error(`COMMONS_HTTP_${response.status}`);
  const payload = await response.json();
  if (payload.error) throw new Error(`COMMONS_${payload.error.code}`);
  return payload;
}

function normalizeCommonsNearby(spot, payload) {
  return (payload.query?.pages ?? []).map((page) => {
    const info = page.imageinfo?.[0];
    const coordinate = page.coordinates?.[0];
    const metadata = info?.extmetadata ?? {};
    if (!info?.thumburl || !info?.descriptionurl || !coordinate) return null;
    const candidate = { lat: Number(coordinate.lat), lng: Number(coordinate.lon) };
    if (!Number.isFinite(candidate.lat) || !Number.isFinite(candidate.lng)) return null;
    return {
      fileTitle: page.title,
      imageUrl: info.thumburl,
      sourceUrl: info.descriptionurl,
      title: stripHtml(metadata.ObjectName?.value || page.title.replace(/^File:/, '')),
      description: stripHtml(metadata.ImageDescription?.value),
      author: stripHtml(metadata.Artist?.value || metadata.Credit?.value),
      license: stripHtml(metadata.LicenseShortName?.value),
      licenseUrl: metadata.LicenseUrl?.value ?? '',
      lat: candidate.lat,
      lng: candidate.lng,
      distanceMeters: Math.round(distanceMeters(spot, candidate)),
    };
  }).filter(Boolean).sort((a, b) => a.distanceMeters - b.distanceMeters);
}

async function collectCommonsNearby(cache, targets, budget) {
  for (const [index, spot] of targets.entries()) {
    if (budget.used >= budget.limit) break;
    const entry = cache.spots[spot.name] ??= {};
    if (Object.hasOwn(entry, 'commonsNearby')) continue;
    console.log(`[Commons nearby ${index + 1}/${targets.length}] ${spot.name}`);
    const payload = await requestCommonsNearby(spot);
    cache.requests += 1;
    budget.used += 1;
    entry.commonsNearby = normalizeCommonsNearby(spot, payload);
    saveCache(cache);
    await sleep(PHOTO_DELAY_MS);
  }
}

async function collectDiscovery(serviceKey, cache, targets, budget) {
  cache.discovery ??= {};
  for (const term of DISCOVERY_TERMS) {
    if (budget.used >= budget.limit) break;
    if (Object.hasOwn(cache.discovery, term)) continue;
    console.log(`[PhotoGallery discovery] ${term}`);
    const payload = await requestKto(serviceKey, PHOTO_GALLERY_BASE, 'gallerySearchList1', {
      keyword: term,
      arrange: 'A',
      numOfRows: '200',
    });
    cache.requests += 1;
    budget.used += 1;
    const items = getItems(payload);
    cache.discovery[term] = items.map((item) => ({
      photoId: String(item.galContentId ?? ''),
      title: item.galTitle ?? '',
      imageUrl: normalizeHttps(item.galWebImageUrl),
      location: item.galPhotographyLocation ?? '',
      photographer: item.galPhotographer ?? '',
      searchKeywords: item.galSearchKeyword ?? '',
    })).filter((item) => item.imageUrl);

    for (const spot of targets) {
      const entry = cache.spots[spot.name] ??= {};
      entry.discoveryCandidates ??= [];
      const accepted = termsForSpot(spot).map(normalizeName);
      const candidates = cache.discovery[term].filter((item) => {
        const combined = normalizeName(`${item.title} ${item.location} ${item.searchKeywords}`);
        return combined.includes('포항') && accepted.some((name) => (
          name.length >= 4 && combined.includes(name)
        ));
      });
      entry.discoveryCandidates = unique([
        ...entry.discoveryCandidates.map((item) => JSON.stringify(item)),
        ...candidates.map((item) => JSON.stringify(item)),
      ]).map((item) => JSON.parse(item));
    }
    saveCache(cache);
    await sleep(PHOTO_DELAY_MS);
  }
}

async function requestKto(serviceKey, baseUrl, endpoint, params) {
  const searchParams = new URLSearchParams({
    serviceKey,
    MobileOS: 'ETC',
    MobileApp: 'DdubeokPohangPhotoResearch',
    _type: 'json',
    pageNo: '1',
    ...Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value)])),
  });
  const response = await fetch(`${baseUrl}/${endpoint}?${searchParams}`, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
  });
  if (response.status === 429 || response.status === 503) {
    throw new Error(`STOP_HTTP_${response.status}`);
  }
  if (!response.ok) throw new Error(`HTTP_${response.status}`);
  const payload = await response.json();
  const code = String(payload?.response?.header?.resultCode ?? '');
  if (code === '22' || code === '23' || code === '29') throw new Error(`STOP_API_${code}`);
  if (code !== '0000') throw new Error(`API_${code || 'UNKNOWN'}`);
  return payload;
}

function termsForSpot(spot) {
  return unique([spot.name, ...(SEARCH_ALIASES.get(spot.name) ?? [])]);
}

function matchKorAreaItem(spot, areaItems) {
  const acceptedNames = new Set(termsForSpot(spot).map(normalizeName));
  return areaItems
    .map((item) => ({
      item,
      lat: Number(item.mapy),
      lng: Number(item.mapx),
    }))
    .filter(({ item, lat, lng }) => (
      acceptedNames.has(normalizeName(item.title))
      && Number.isFinite(lat)
      && Number.isFinite(lng)
    ))
    .map((candidate) => ({
      ...candidate,
      distance: distanceMeters(spot, candidate),
    }))
    .filter((candidate) => candidate.distance <= 3000)
    .sort((a, b) => a.distance - b.distance)[0] ?? null;
}

function normalizeKorRecord(spot, match, detailItems) {
  const images = unique([
    match.item.firstimage,
    match.item.firstimage2,
    ...detailItems.flatMap((item) => [item.originimgurl, item.smallimageurl]),
  ].map(normalizeHttps));
  if (images.length === 0) return null;
  return {
    source: '한국관광공사 KorService2',
    license: match.item.cpyrhtDivCd ? `한국관광공사 저작권 유형 ${match.item.cpyrhtDivCd}` : '한국관광공사 OpenAPI 이용조건',
    licenseUrl: 'https://www.data.go.kr/data/15101578/openapi.do',
    title: match.item.title,
    sourceUrl: `https://korean.visitkorea.or.kr/detail/ms_detail.do?cotid=${match.item.contentid}`,
    author: '한국관광공사',
    contentId: String(match.item.contentid ?? ''),
    matchedName: match.item.title ?? '',
    address: [match.item.addr1, match.item.addr2].filter(Boolean).join(' ').trim(),
    distanceMeters: Math.round(match.distance),
    images,
  };
}

function galleryCandidateScore(spot, term, item) {
  const target = normalizeName(spot.name);
  const alias = normalizeName(term);
  const title = normalizeName(item.galTitle);
  const combined = normalizeName(`${item.galTitle} ${item.galPhotographyLocation} ${item.galSearchKeyword}`);
  if (!combined.includes('포항')) return 0;
  if (title === target) return 100;
  if (title.includes(target) || target.includes(title)) return 90;
  if (title === alias) return 85;
  if (title.includes(alias) || alias.includes(title)) return 80;
  if (combined.includes(target)) return 75;
  if (alias.length >= 4 && combined.includes(alias)) return 65;
  return 0;
}

function normalizeGalleryCandidates(spot, term, items) {
  return items
    .map((item) => ({
      photoId: String(item.galContentId ?? ''),
      title: item.galTitle ?? '',
      imageUrl: normalizeHttps(item.galWebImageUrl),
      location: item.galPhotographyLocation ?? '',
      photographer: item.galPhotographer ?? '',
      searchKeywords: item.galSearchKeyword ?? '',
      sourceUrl: item.galContentId
        ? `https://photokorea.kto.visitkorea.or.kr/photokorea/extra/user/photogallery/detail/jsp/ExtraUserGalleryDetailView.jsp?galleryIdx=${item.galContentId}`
        : 'https://photokorea.kto.visitkorea.or.kr/',
      matchedTerm: term,
      score: galleryCandidateScore(spot, term, item),
    }))
    .filter((item) => item.imageUrl && item.score > 0);
}

async function collectKor(serviceKey, cache, targets, budget) {
  if (!cache.korAreaItems) {
    console.log('[KorService2] 포항 전체 목록 1회 요청');
    const payload = await requestKto(serviceKey, KOR_SERVICE_BASE, 'areaBasedList2', {
      areaCode: '35',
      sigunguCode: '23',
      arrange: 'O',
      numOfRows: '1000',
    });
    cache.requests += 1;
    budget.used += 1;
    cache.korAreaItems = getItems(payload);
    saveCache(cache);
    await sleep(KOR_DELAY_MS);
  }

  for (const [index, spot] of targets.entries()) {
    if (budget.used >= budget.limit) break;
    const entry = cache.spots[spot.name] ??= {};
    if (entry.korChecked) continue;
    const match = matchKorAreaItem(spot, cache.korAreaItems);
    if (!match) {
      entry.korChecked = true;
      entry.kor = null;
      saveCache(cache);
      continue;
    }

    let detailItems = [];
    if (!match.item.firstimage && budget.used < budget.limit) {
      console.log(`[KorService2 ${index + 1}/${targets.length}] detailImage2: ${spot.name}`);
      const payload = await requestKto(serviceKey, KOR_SERVICE_BASE, 'detailImage2', {
        contentId: match.item.contentid,
        imageYN: 'Y',
        numOfRows: '100',
      });
      cache.requests += 1;
      budget.used += 1;
      detailItems = getItems(payload);
      await sleep(KOR_DELAY_MS);
    }
    entry.korChecked = true;
    entry.kor = normalizeKorRecord(spot, match, detailItems);
    saveCache(cache);
  }
}

async function collectKorKeyword(serviceKey, cache, targets, budget) {
  for (const [spotIndex, spot] of targets.entries()) {
    if (budget.used >= budget.limit) return;
    const entry = cache.spots[spot.name] ??= {};
    entry.korKeywordTerms ??= {};
    const terms = termsForSpot(spot);
    const acceptedNames = new Set(terms.map(normalizeName));
    let matched = entry.korKeywordMatch ?? null;

    for (const term of terms) {
      if (matched || budget.used >= budget.limit) break;
      if (!Object.hasOwn(entry.korKeywordTerms, term)) {
        console.log(`[Kor keyword ${spotIndex + 1}/${targets.length}] ${spot.name} <- ${term}`);
        const payload = await requestKto(serviceKey, KOR_SERVICE_BASE, 'searchKeyword2', {
          keyword: term,
          areaCode: '35',
          sigunguCode: '23',
          arrange: 'O',
          numOfRows: '100',
        });
        cache.requests += 1;
        budget.used += 1;
        entry.korKeywordTerms[term] = getItems(payload);
        saveCache(cache);
        await sleep(1100);
      }

      matched = (entry.korKeywordTerms[term] ?? [])
        .map((item) => ({ item, lat: Number(item.mapy), lng: Number(item.mapx) }))
        .filter(({ item, lat, lng }) => (
          acceptedNames.has(normalizeName(item.title))
          && String(item.addr1 ?? '').includes('포항시')
          && Number.isFinite(lat)
          && Number.isFinite(lng)
        ))
        .map((candidate) => ({ ...candidate, distance: distanceMeters(spot, candidate) }))
        .filter((candidate) => candidate.distance <= 3000)
        .sort((a, b) => a.distance - b.distance)[0] ?? null;
    }

    if (!matched) {
      entry.korKeywordChecked = terms.every((term) => Object.hasOwn(entry.korKeywordTerms, term));
      saveCache(cache);
      continue;
    }

    entry.korKeywordMatch = matched;
    let detailItems = entry.korKeywordDetailItems ?? null;
    if (!detailItems && budget.used < budget.limit) {
      console.log(`[Kor detailImage2] ${spot.name} -> ${matched.item.contentid}`);
      const payload = await requestKto(serviceKey, KOR_SERVICE_BASE, 'detailImage2', {
        contentId: matched.item.contentid,
        imageYN: 'Y',
        numOfRows: '100',
      });
      cache.requests += 1;
      budget.used += 1;
      detailItems = getItems(payload);
      entry.korKeywordDetailItems = detailItems;
      await sleep(1100);
    }
    entry.korKeyword = normalizeKorRecord(spot, matched, detailItems ?? []);
    entry.korKeywordChecked = true;
    saveCache(cache);
  }
}

async function collectGallery(serviceKey, cache, targets, budget) {
  for (const [spotIndex, spot] of targets.entries()) {
    if (budget.used >= budget.limit) break;
    const entry = cache.spots[spot.name] ??= {};
    entry.galleryTerms ??= {};
    const terms = termsForSpot(spot);
    for (const term of terms) {
      if (budget.used >= budget.limit) break;
      if (Object.hasOwn(entry.galleryTerms, term)) continue;
      console.log(`[PhotoGallery ${spotIndex + 1}/${targets.length}] ${spot.name} <- ${term}`);
      const payload = await requestKto(serviceKey, PHOTO_GALLERY_BASE, 'gallerySearchList1', {
        keyword: term,
        arrange: 'A',
        numOfRows: '100',
      });
      cache.requests += 1;
      budget.used += 1;
      entry.galleryTerms[term] = normalizeGalleryCandidates(spot, term, getItems(payload));
      saveCache(cache);
      await sleep(PHOTO_DELAY_MS);
    }
  }
}

function printSummary(cache, targets) {
  const summary = targets.map((spot) => {
    const entry = cache.spots[spot.name] ?? {};
    const galleryCandidates = Object.values(entry.galleryTerms ?? {}).flat();
    return {
      name: spot.name,
      kor: Boolean(entry.kor?.images?.length),
      galleryCandidates: galleryCandidates.length,
      bestGalleryScore: Math.max(0, ...galleryCandidates.map((item) => item.score)),
    };
  });
  const resolved = summary.filter((item) => item.kor || item.bestGalleryScore >= 80);
  console.log(JSON.stringify({
    targetCount: targets.length,
    researchRequestCount: cache.requests,
    resolvedCandidateCount: resolved.length,
    unresolvedCount: targets.length - resolved.length,
    unresolved: summary.filter((item) => !item.kor && item.bestGalleryScore < 80).map((item) => item.name),
  }, null, 2));
}

async function main() {
  const env = { ...parseEnvFile(path.join(ROOT_DIR, '.env.local')), ...process.env };
  const serviceKey = String(env.KTO_TOUR_API_KEY ?? '').trim();
  const options = parseArguments();
  if ((options.useKor || options.useGallery || options.useDiscovery || options.useKorKeyword) && !serviceKey) {
    throw new Error('KTO_TOUR_API_KEY가 필요합니다.');
  }
  const targets = options.useKorKeyword ? loadKorKeywordTargets() : loadTargets();
  const cache = loadCache();
  const budget = { used: 0, limit: options.limit };

  console.log(`대상 ${targets.length}곳, 이번 실행 최대 ${budget.limit}회, 순차 요청만 사용`);
  if (options.useKor) await collectKor(serviceKey, cache, targets, budget);
  if (options.useGallery) await collectGallery(serviceKey, cache, targets, budget);
  if (options.useDiscovery) await collectDiscovery(serviceKey, cache, targets, budget);
  if (options.useCommonsNearby) await collectCommonsNearby(cache, targets, budget);
  if (options.useOpenverse) await collectOpenverse(cache, targets, budget);
  if (options.useOpenversePohang) await collectOpenversePohang(cache, budget);
  if (options.useKorKeyword) await collectKorKeyword(serviceKey, cache, targets, budget);
  printSummary(cache, targets);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
