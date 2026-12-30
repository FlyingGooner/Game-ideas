// Service worker: cache-first för appens egna filer (offline + installation). Andra adresser går rakt igenom.
// Tar bara bort sina egna 'gi-'-cachar: apparna delar origin på GitHub Pages.
importScripts('version.js');
const CACHE_VERSION = 'gi-' + self.APP_VERSION;
const ASSETS = ['./', 'index.html', 'styles.css', 'boot-guard.js', 'i18n.js', 'install.js', 'i18n-en.js', 'version.js', 'apps.js',
  'app.js', 'render.js', 'sound.js', 'store.js', 'ui.js', 'nav.js', 'help.js', 'games/index.js', 'views/menu.js', 'views/data.js', 'backup.js',
  'games/schack/index.js', 'games/schack/chess.js', 'games/schack/art.js', 'games/schack/worker.js',
  'games/tennis/index.js', 'games/tennis/engine.js', 'games/tennis/physics.js', 'games/tennis/art.js', 'games/tennis/gl3d.js', 'games/fotboll/index.js', 'games/fotboll/engine.js', 'games/fotboll/frispark.js', 'games/fotboll/anim.js', 'games/fotboll/net.js', 'games/fotboll/body.js', 'games/fotboll/physics.js', 'games/fotboll/rig.js', 'games/fotboll/art.js', 'games/fotboll/gl3d.js',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  // Varje fil hämtas med versionen i adressen (?v=…), så att en ny index.html aldrig sparas ihop med gamla skript (GitHub Pages cachar i ~10 min).
  e.waitUntil(caches.open(CACHE_VERSION).then((c) => Promise.all(ASSETS.map(async (a) => {
    const r = await fetch(new Request(a + (a.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(self.APP_VERSION), { cache: 'reload' }));
    if (!r.ok) throw new Error('Kunde inte hämta ' + a);
    await c.put(a, r);
  }))));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('gi-') && k !== CACHE_VERSION).map((k) => caches.delete(k)))));
  self.clients.claim();
});
function fromCache(req) {
  return caches.open(CACHE_VERSION).then((c) => c.match(req)).then((r) => r || caches.match(req, { ignoreSearch: true }));
}
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fromCache(e.request).then((r) => r || fetch(e.request)));
});
