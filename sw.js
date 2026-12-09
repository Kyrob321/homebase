// Offline engine. Keeps the app, synced data, images and games on the phone.
const BUILD = '__BUILD__';
const SHELL = `shell-${BUILD}`;
const DATA = 'data-v1';
const IMG = 'img-v1';
const GAMES = 'games-v1';
const CDN = 'cdn-v1';

const APP = [
  './', 'index.html', 'arcade.html', 'transfer.html', 'css/app.css', 'manifest.webmanifest',
  'js/app.js', 'js/arcade.js', 'js/theme.js', 'js/store.js', 'js/data.js', 'js/ui.js', 'js/player.js', 'js/spotify.js',
  'js/sources/espn.js', 'js/sources/rss.js', 'js/sources/youtube.js', 'js/views/watch.js',
  'js/views/home.js', 'js/views/sports.js', 'js/views/bee.js', 'js/views/listen.js',
  'js/views/x.js', 'js/views/xfeed.js', 'js/views/later.js', 'js/views/gameday.js', 'js/later.js', 'js/private.js', 'js/views/private.js', 'js/views/scene.js', 'js/views/tune.js', 'js/views/dev.js', 'js/bible.js', 'js/views/bible.js', 'js/views/church.js', 'js/views/listen-text.js', 'js/twin.js',
  'config/push.json',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'games/games.json',
];

self.addEventListener('install', (ev) => {
  // cache: 'reload' skips the browser's own cache, so an update always gets the newest files.
  ev.waitUntil(caches.open(SHELL).then((c) => c.addAll(APP.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

const NEVER = /(^|\.)(spotify\.com|espn\.com|itunes\.apple\.com|x\.com|twitter\.com|youtube\.com|youtube-nocookie\.com|googlevideo\.com)$/;

async function trim(cacheName, max) {
  const c = await caches.open(cacheName);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}

async function cacheFirst(req, cacheName, key = req) {
  const c = await caches.open(cacheName);
  const hit = await caches.match(key); // any cache: the Arcade saves game files and their CDN libraries itself
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(key, res.clone());
  return res;
}

async function networkFirst(req, cacheName, key, ms = 6000) {
  const c = await caches.open(cacheName);
  try {
    const res = await Promise.race([fetch(req), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
    if (res.ok) c.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = await c.match(key);
    if (hit) return hit;
    throw err;
  }
}

async function staleWhileRevalidate(req, cacheName, key) {
  const c = await caches.open(cacheName);
  const hit = await c.match(key, { ignoreSearch: true });
  const net = fetch(req).then((res) => { if (res.ok) c.put(key, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || (await caches.match('index.html')) || Response.error();
}

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === location.origin;

  // Audio streams and live APIs always go straight to the network.
  if (req.destination === 'audio' || req.destination === 'video' || req.headers.has('range')) return;
  if (!same && NEVER.test(url.hostname)) return;

  if (same) {
    const scope = new URL(self.registration.scope).pathname;
    const path = url.pathname.startsWith(scope) ? url.pathname.slice(scope.length) : url.pathname;
    if (path.startsWith('bible/') && path !== 'bible/manifest.json' && !url.searchParams.has('dl')) {
      ev.respondWith(cacheFirst(req, 'bible-v1', url.origin + url.pathname));
    } else if (path.startsWith('data/')) {
      ev.respondWith(networkFirst(req, DATA, url.origin + url.pathname));
    } else if ((path.startsWith('games/') && path !== 'games/games.json') || path.startsWith('arcade/')) {
      // Games stamp their files with ?v=<build> (and poll version.json?t=…). The Arcade saves one whole
      // copy at a time, so drop those two params from the key: the saved copy stays consistent and works offline.
      const q = new URLSearchParams(url.search); q.delete('v'); q.delete('t');
      const qs = q.toString() ? `?${q}` : '';
      ev.respondWith(cacheFirst(req, GAMES, url.origin + url.pathname + (/(\.html|\/)$/.test(url.pathname) ? '' : qs)));
    } else {
      const key = req.mode === 'navigate' ? new URL(path.startsWith('arcade') ? 'arcade.html' : path === 'transfer.html' ? 'transfer.html' : 'index.html', self.registration.scope).href : url.origin + url.pathname;
      ev.respondWith(staleWhileRevalidate(req, SHELL, key));
    }
    return;
  }

  if (req.destination === 'image') {
    ev.respondWith(cacheFirst(req, IMG).catch(() => Response.error()).finally(() => trim(IMG, 500)));
    return;
  }
  // Fonts and libraries the games load from CDNs.
  if (/(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com)$/.test(url.hostname)) {
    ev.respondWith(cacheFirst(req, CDN));
  }
});

// Alerts for new videos (sent by the hourly sync when alerts are set up).
self.addEventListener('push', (ev) => {
  let d = {};
  try { d = ev.data ? ev.data.json() : {}; } catch { d = { title: 'Homebase', body: ev.data?.text() || '' }; }
  ev.waitUntil(self.registration.showNotification(d.title || 'Homebase', {
    body: d.body || '', tag: d.tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: d.url || './' },
  }));
});

self.addEventListener('notificationclick', (ev) => {
  ev.notification.close();
  const url = new URL(ev.notification.data?.url || './', self.registration.scope).href;
  ev.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) { if ('focus' in w) { await w.navigate(url).catch(() => {}); return w.focus(); } }
    return self.clients.openWindow(url);
  })());
});
