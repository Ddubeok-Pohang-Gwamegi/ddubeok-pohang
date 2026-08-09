const imageStatusCache = new Map();
let imageCheckQueue = Promise.resolve();

function loadImageOnce(url, timeoutMs) {
  return new Promise((resolve) => {
    const image = new Image();
    const timeoutId = window.setTimeout(() => {
      image.onload = null;
      image.onerror = null;
      resolve(false);
    }, timeoutMs);

    image.onload = () => {
      window.clearTimeout(timeoutId);
      resolve(true);
    };
    image.onerror = () => {
      window.clearTimeout(timeoutId);
      resolve(false);
    };
    image.src = url;
  });
}

export function checkImageUrl(url, timeoutMs = 3000) {
  if (!url) return Promise.resolve(false);
  if (imageStatusCache.has(url)) return imageStatusCache.get(url);

  const request = imageCheckQueue.then(() => loadImageOnce(url, timeoutMs));
  imageCheckQueue = request.then(() => undefined, () => undefined);

  imageStatusCache.set(url, request);
  return request;
}

export async function filterWorkingImageUrls(urls, { limit = 12, maxCandidates = 30 } = {}) {
  const candidates = urls
    .filter(Boolean)
    .filter((url, index, all) => all.indexOf(url) === index)
    .slice(0, maxCandidates);
  const workingUrls = [];
  for (const url of candidates) {
    if (await checkImageUrl(url)) workingUrls.push(url);
    if (workingUrls.length >= limit) break;
  }
  return workingUrls;
}

export async function findFirstWorkingImage(urls) {
  const candidates = urls
    .filter(Boolean)
    .filter((url, index, all) => all.indexOf(url) === index)
    .slice(0, 30);
  if (candidates.length === 0) return '';

  for (const url of candidates) {
    if (await checkImageUrl(url)) return url;
  }
  return '';
}
