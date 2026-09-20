import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { VERIFIED_OPEN_LICENSE_IMAGE_RECORDS } from '../src/data/verifiedOpenLicenseImages.js';
import existingManifest from '../src/data/verifiedOpenLicenseImageFiles.js';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_DIR = path.join(ROOT_DIR, 'public', 'spot-images', 'verified');
const MANIFEST_FILE = path.join(ROOT_DIR, 'src', 'data', 'verifiedOpenLicenseImageFiles.js');
const USER_AGENT = 'DdubeokPohangPhotoCache/1.0 (competition project; verified open-license assets only)';
const MAX_BYTES = 15 * 1024 * 1024;
// Commons의 Special:Redirect/file?width= 가 썸네일이 아닌 촬영 원본으로
// 리다이렉트되는 경우가 있어 수 MB짜리 파일이 그대로 받아진다.
// MAX_BYTES 안에 들어와도 배포용으로는 너무 크므로 리사이즈 대상임을 알린다.
const WARN_BYTES = 600 * 1024;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sourceDelay = (url) => url.includes('commons.wikimedia.org') ? 10000 : 1100;
const MAX_NEW_DOWNLOADS_PER_RUN = 6;

function contentExtension(contentType, url) {
  const normalized = String(contentType ?? '').toLowerCase();
  if (normalized.includes('image/png')) return '.png';
  if (normalized.includes('image/webp')) return '.webp';
  if (normalized.includes('image/gif')) return '.gif';
  if (normalized.includes('image/svg')) return '.svg';
  if (normalized.includes('image/jpeg')) return '.jpg';
  const extension = path.extname(new URL(url).pathname).toLowerCase();
  return ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg'].includes(extension) ? extension : '.jpg';
}

function hasRasterImageSignature(bytes) {
  const isJpeg = bytes.length >= 3
    && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.length >= 8
    && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isGif = bytes.length >= 6
    && ['GIF87a', 'GIF89a'].includes(bytes.subarray(0, 6).toString('ascii'));
  const isWebp = bytes.length >= 12
    && bytes.subarray(0, 4).toString('ascii') === 'RIFF'
    && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  return isJpeg || isPng || isGif || isWebp;
}

function writeManifest(manifest) {
  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(MANIFEST_FILE, `export default ${JSON.stringify(sorted, null, 2)};\n`);
}

async function main() {
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  const manifest = { ...existingManifest };
  const failures = [];
  let downloaded = 0;
  const urls = [...new Set(VERIFIED_OPEN_LICENSE_IMAGE_RECORDS.flatMap((record) => (
    record.images ?? [record.imageUrl]
  )).filter(Boolean))];

  for (const [index, url] of urls.entries()) {
    if (downloaded >= MAX_NEW_DOWNLOADS_PER_RUN) {
      console.log(`안전 배치 한도 ${MAX_NEW_DOWNLOADS_PER_RUN}개에 도달해 정상 중단`);
      return;
    }
    const existingPath = manifest[url];
    if (existingPath && fs.existsSync(path.join(ROOT_DIR, 'public', existingPath.replace(/^\//, '')))) {
      console.log(`[skip ${index + 1}/${urls.length}] ${existingPath}`);
      continue;
    }

    console.log(`[download ${index + 1}/${urls.length}] ${url}`);
    const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' } });
    if (response.status === 429 || response.status === 503) {
      console.warn(`원본 서버 제한 감지(${response.status}); 현재까지 저장 후 정상 중단`);
      return;
    }
    if (!response.ok) {
      failures.push({ url, reason: `HTTP ${response.status}` });
      console.warn(`[skip] 이미지 다운로드 실패: ${response.status}`);
      await sleep(sourceDelay(url));
      continue;
    }
    const contentType = response.headers.get('content-type');
    const bytes = Buffer.from(await response.arrayBuffer());
    const hasImageContentType = String(contentType).toLowerCase().startsWith('image/');
    if (!hasImageContentType && !hasRasterImageSignature(bytes)) {
      failures.push({ url, reason: `content-type ${contentType}` });
      console.warn(`[skip] 이미지가 아닌 응답: ${contentType}`);
      await sleep(sourceDelay(url));
      continue;
    }
    if (bytes.length < 1024 || bytes.length > MAX_BYTES) {
      failures.push({ url, reason: `size ${bytes.length}` });
      console.warn(`[skip] 허용 크기 밖의 이미지: ${bytes.length} bytes`);
      await sleep(sourceDelay(url));
      continue;
    }
    const hash = crypto.createHash('sha256').update(url).digest('hex').slice(0, 16);
    const filename = `${hash}${contentExtension(contentType, url)}`;
    fs.writeFileSync(path.join(OUTPUT_DIR, filename), bytes);
    if (bytes.length > WARN_BYTES) {
      const mb = (bytes.length / 1024 / 1024).toFixed(1);
      console.warn(`[리사이즈 필요] ${filename} 가 ${mb}MB다. 배포 전 1280px로 줄일 것.`);
    }
    manifest[url] = `/spot-images/verified/${filename}`;
    writeManifest(manifest);
    downloaded += 1;
    await sleep(sourceDelay(url));
  }

  console.log(`완료: ${Object.keys(manifest).length}/${urls.length}개 로컬 저장, 실패 ${failures.length}개`);
  if (failures.length > 0) console.log(JSON.stringify(failures, null, 2));
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
