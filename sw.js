const BUILD_ID = 'c07c8af23b1c8c89';
const CACHE_PREFIX = 'gudangsembako-shell-';
const CACHE_NAME = `${CACHE_PREFIX}${BUILD_ID}`;
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './control.html',
  './styles.css',
  './themes-extra.css',
  './vendor/supabase.js',
  './pwa.js',
  './bulk-import.js',
  './settings.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/maskable-512.png',
];
const OPTIONAL_ASSETS = [
  'https://unpkg.com/lucide@0.468.0/dist/umd/lucide.min.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://cdn.jsdelivr.net/npm/jsbarcode@3.11.6/dist/JsBarcode.all.min.js',
  'https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js',
];
const CACHEABLE_HOSTS = new Set([
  'unpkg.com',
  'cdn.jsdelivr.net',
  'cdnjs.cloudflare.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
]);
const STATIC_EXTENSION = /\.(?:css|js|mjs|png|svg|webp|avif|woff2?|webmanifest)$/i;

function assetUrl(value) {
  return new URL(value, self.registration.scope).href;
}

async function cacheOptionalAsset(cache, value) {
  try {
    const response = await fetch(new Request(value, { cache: 'reload', credentials: 'omit' }));
    if (response.ok || response.type === 'opaque') await cache.put(value, response);
  } catch {}
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(PRECACHE_ASSETS.map(assetUrl));
    await Promise.allSettled(OPTIONAL_ASSETS.map(value => cacheOptionalAsset(cache, value)));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin && (
    url.pathname.startsWith('/api/')
    || url.pathname.startsWith('/auth/')
    || url.pathname.startsWith('/functions/')
    || url.pathname.startsWith('/rest/')
    || url.pathname.startsWith('/realtime/')
  )) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
          if (url.pathname === '/' || url.pathname.endsWith('/index.html')) {
            await cache.put(assetUrl('./index.html'), response.clone());
          }
        }
        return response;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return await cache.match(request, { ignoreSearch: true })
          || await cache.match(assetUrl('./index.html'))
          || new Response(
          '<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GudangSembako Offline</title><body style="font-family:sans-serif;background:#070b14;color:#f3f6fc;padding:24px"><h1>Anda sedang offline</h1><p>Buka kembali aplikasi setelah koneksi internet tersedia. Transaksi cloud memerlukan internet.</p></body></html>',
          { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } },
        );
      }
    })());
    return;
  }

  const sameOriginStatic = url.origin === self.location.origin && STATIC_EXTENSION.test(url.pathname);
  const allowedExternalStatic = CACHEABLE_HOSTS.has(url.hostname);
  if (!sameOriginStatic && !allowedExternalStatic) return;

  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok || response.type === 'opaque') {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      const cached = await caches.match(request);
      return cached || Response.error();
    }
  })());
});
