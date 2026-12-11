import { setTimeout as delay } from 'node:timers/promises';

const DEFAULT_URL = 'https://janmrow.github.io/bbcast/';
const PAGE_ATTEMPTS = 5;
const RETRY_DELAY_MS = 2_000;
const REQUEST_TIMEOUT_MS = 10_000;
const MAX_ASSETS = 20;

const pageUrl = process.argv[2] ?? DEFAULT_URL;

async function fetchWithTimeout(url) {
  return fetch(url, {
    redirect: 'follow',
    headers: { 'cache-control': 'no-cache' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

async function fetchPage(url) {
  let lastError;

  for (let attempt = 1; attempt <= PAGE_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetchWithTimeout(url);
      if (response.ok) {
        return response;
      }
      lastError = new Error(`HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }

    if (attempt < PAGE_ATTEMPTS) {
      await delay(RETRY_DELAY_MS);
    }
  }

  throw new Error(`Page did not become available: ${lastError?.message ?? 'unknown error'}`);
}

function collectAssetUrls(html) {
  const urls = new Set();

  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const assetUrl = new URL(match[1], pageUrl);
    if (
      assetUrl.origin === new URL(pageUrl).origin &&
      /\.(?:js|css|svg|png|webp|woff2?)$/.test(assetUrl.pathname)
    ) {
      urls.add(assetUrl.href);
    }
  }

  return [...urls].slice(0, MAX_ASSETS);
}

async function main() {
  const target = new URL(pageUrl);
  console.log(`Checking ${target.href}`);

  const pageResponse = await fetchPage(target);
  const contentType = pageResponse.headers.get('content-type') ?? '';
  if (!contentType.includes('text/html')) {
    throw new Error(`Unexpected page content type: ${contentType || 'missing'}`);
  }

  const html = await pageResponse.text();
  if (!html.includes('id="root"')) {
    throw new Error('Page HTML does not contain the application root');
  }

  const assetUrls = collectAssetUrls(html);
  if (!assetUrls.some((url) => new URL(url).pathname.endsWith('.js'))) {
    throw new Error('Page HTML does not reference a JavaScript bundle');
  }
  if (!assetUrls.some((url) => new URL(url).pathname.endsWith('.css'))) {
    throw new Error('Page HTML does not reference a CSS bundle');
  }

  for (const assetUrl of assetUrls) {
    const assetResponse = await fetchWithTimeout(assetUrl);
    if (!assetResponse.ok) {
      throw new Error(`Asset failed with HTTP ${assetResponse.status}: ${assetUrl}`);
    }
  }

  console.log(`Page and ${assetUrls.length} static assets are available.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
