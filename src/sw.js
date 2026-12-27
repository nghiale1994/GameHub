// Keeps pictures on this device, so each is downloaded once. A picture's address ends with the start of
// its own SHA-256 (?v=…): the same address is always the same picture, and only bytes that match are kept.
// Pages, scripts and data are never touched here, so a new build is seen as before.
const STORE = 'gamehub-pictures-1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('gamehub-pictures-') && name !== STORE) await caches.delete(name);
  await self.clients.claim();
})()));

const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');

async function keep(url, response) {
  const bytes = await response.clone().arrayBuffer();
  if (!hex(await crypto.subtle.digest('SHA-256', bytes)).startsWith(url.searchParams.get('v'))) return;
  const store = await caches.open(STORE);
  await store.put(url.href, response);
  // An earlier drawing of the same picture is no longer asked for.
  for (const old of await store.keys()) if (old.url !== url.href && new URL(old.url).pathname === url.pathname) await store.delete(old);
}

async function picture(event, url) {
  const kept = await caches.open(STORE).then(store => store.match(url.href)).catch(() => undefined);
  if (kept) return kept;
  const response = await fetch(event.request);
  // No room left, or storage switched off: the picture still shows, it is just not kept.
  if (response.status === 200 && response.type === 'basic') event.waitUntil(keep(url, response.clone()).catch(() => {}));
  return response;
}

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || !/\.(?:png|webp)$/.test(url.pathname) || !/^\?v=[a-f0-9]{10}$/.test(url.search)) return;
  event.respondWith(picture(event, url));
});
