// Service worker：快取程式主體，沒有網路也能開啟
importScripts('version.js');
const CACHE = 'wb-' + self.APP_VERSION;
const SHELL = ['./', 'index.html', 'pwa.js', 'perf.js', 'version.js', 'multimeter.html', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  'pdfjs/pdf.min.js', 'pdfjs/pdf.worker.min.js'];

self.addEventListener('install', e => {
  // 每個檔案都向伺服器重新抓，避免拿到瀏覽器 HTTP 快取裡的舊檔
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))));
  // 不自動 skipWaiting：等使用者在畫面上按「更新」
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('wb-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(caches.open(CACHE).then(c => c.match(/\/multimeter\.html$/.test(new URL(req.url).pathname) ? 'multimeter.html' : 'index.html')).then(r => r || fetch(req)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
