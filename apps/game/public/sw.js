/*
 * 라스트시뮬레이션 2 — 오프라인 캐시.
 * 1판과 같은 주소(github.io)에 올라가므로 캐시 이름 접두어를 'lastsim2-' 로 나눈다 (1판은 'lastsim-').
 * 빌드할 때 vite.config.ts 가 아래 두 줄(VERSION, ASSETS)을 실제 값으로 바꿔 넣는다.
 */
const VERSION = 'dev';
const ASSETS = [];

const CACHE = `lastsim2-${VERSION}`;
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll([...CORE, ...ASSETS]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lastsim2-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 페이지는 네트워크 우선: 새 버전이 있으면 바로 받고, 끊겨 있으면 저장해 둔 것을 연다.
  // 저장은 진짜 첫 화면(…/ · …/index.html 의 정상 HTML 응답)만 한다: 404 쪽이나 manifest 가 첫 화면 자리를 덮지 않게
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const html = (res.headers.get('content-type') || '').includes('text/html');
          if (res.ok && html && /\/(index\.html)?$/.test(url.pathname)) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./index.html', { cacheName: CACHE })),
    );
    return;
  }

  // 그 밖의 파일은 저장본 우선 (빌드 파일 이름에 해시가 붙어 있어 바뀌면 이름도 바뀐다).
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
