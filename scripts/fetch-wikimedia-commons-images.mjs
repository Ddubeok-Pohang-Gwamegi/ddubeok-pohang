const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';
const USER_AGENT = 'DdubeokPohangPhotoBot/1.0 (https://github.com/Ddubeok-Pohang-Gwamegi/Ddubeok_Pohang_prototype)';
const MAX_FILES_PER_REQUEST = 50;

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

function getArguments() {
  const args = process.argv.slice(2);
  if (args[0] === '--category') {
    const category = String(args[1] ?? '').trim();
    if (!category) throw new Error('분류 이름을 입력하세요.');
    return { category };
  }

  const titles = args
    .map((title) => title.startsWith('File:') ? title : `File:${title}`)
    .filter((title, index, all) => all.indexOf(title) === index);
  if (titles.length === 0) {
    throw new Error('파일명 또는 --category "분류명"을 입력하세요.');
  }
  if (titles.length > MAX_FILES_PER_REQUEST) {
    throw new Error(`한 번에 ${MAX_FILES_PER_REQUEST}개 이하만 조회할 수 있습니다.`);
  }
  return { titles };
}

function buildRequestUrl({ titles, category }) {
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    maxlag: '5',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata|mime',
    iiurlwidth: '1280',
  });

  if (category) {
    params.set('generator', 'categorymembers');
    params.set('gcmtitle', category.startsWith('Category:') ? category : `Category:${category}`);
    params.set('gcmtype', 'file');
    params.set('gcmlimit', String(MAX_FILES_PER_REQUEST));
  } else {
    params.set('titles', titles.join('|'));
  }
  return `${COMMONS_API}?${params}`;
}

function normalizePage(page) {
  const info = page.imageinfo?.[0];
  if (!info?.thumburl || !info?.descriptionurl) return null;
  const metadata = info.extmetadata ?? {};
  return {
    fileTitle: page.title,
    imageUrl: info.thumburl,
    sourceUrl: info.descriptionurl,
    mime: info.mime ?? '',
    title: stripHtml(metadata.ObjectName?.value || page.title.replace(/^File:/, '')),
    description: stripHtml(metadata.ImageDescription?.value),
    author: stripHtml(metadata.Artist?.value || metadata.Credit?.value),
    license: stripHtml(metadata.LicenseShortName?.value),
    licenseUrl: metadata.LicenseUrl?.value ?? '',
    usageTerms: stripHtml(metadata.UsageTerms?.value),
  };
}

async function main() {
  const requestUrl = buildRequestUrl(getArguments());
  const response = await fetch(requestUrl, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent': USER_AGENT,
      'Api-User-Agent': USER_AGENT,
    },
  });

  if (response.status === 429 || response.status === 503) {
    const retryAfter = response.headers.get('retry-after') ?? '알 수 없음';
    throw new Error(`Wikimedia가 요청 중단을 지시했습니다. 재시도 대기: ${retryAfter}초`);
  }
  if (!response.ok) throw new Error(`Wikimedia API HTTP ${response.status}`);

  const payload = await response.json();
  if (payload.error) {
    throw new Error(`Wikimedia API 오류: ${payload.error.code} ${payload.error.info ?? ''}`);
  }

  const files = (payload.query?.pages ?? []).map(normalizePage).filter(Boolean);
  console.log(JSON.stringify({
    fetchedAt: new Date().toISOString(),
    source: 'Wikimedia Commons Action API',
    requestCount: 1,
    files,
    continuation: payload.continue ?? null,
  }, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
