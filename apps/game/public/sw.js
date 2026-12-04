/*
 * 라스트시뮬레이션 2 — Vite가 VERSION과 각 설치 파일의 SHA-256을 채운다.
 * 같은 github.io의 1판은 'lastsim-' 이름을 사용한다.
 */
const VERSION = 'dev';
const ASSETS = {};

const CACHE = `lastsim2-${VERSION}`;
const SCOPE = self.registration.scope;
const INDEX = new URL('index.html', SCOPE).href;
const ACTIVE = new URL('.active-offline-build', SCOPE).href;
const assetUrl = new URL('assets/', SCOPE).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const requests = Object.entries(ASSETS).map(([path, integrity]) =>
      new Request(new URL(path, SCOPE), { cache: 'reload', integrity }),
    );
    // addAll은 모든 파일이 빌드와 일치할 때만 하나의 트랜잭션으로 저장한다.
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const older = (await caches.keys()).filter(key => key.startsWith('lastsim2-') && key !== CACHE).reverse();
    // 업데이트 직전의 탭이 아직 이전 빌드의 스크립트나 스타일을 요청할 수 있다.
    let previous;
    for (const name of older) {
      if (await caches.match(ACTIVE, { cacheName: name })) { previous = name; break; }
      if (!previous && await caches.match(INDEX, { cacheName: name })) previous = name;
    }
    await (await caches.open(CACHE)).put(ACTIVE, new Response(VERSION));
    if (previous) await (await caches.open(previous)).delete(ACTIVE);
    await Promise.all(older.filter(name => name !== previous).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;
  const url = new URL(req.url);
  url.search = '';
  url.hash = '';
  if (url.href === SCOPE || url.href === INDEX) {
    // 첫 화면은 설치 때 검증한 것만 쓴다. 다음 빌드는 설치가 완료된 뒤 탐색부터 열린다.
    event.respondWith(caches.match(INDEX, { cacheName: CACHE }).then(hit => hit || fetch(req)));
  } else if (Object.hasOwn(ASSETS, url.href.slice(SCOPE.length))) {
    event.respondWith(caches.match(url.href, { cacheName: CACHE }).then(hit => hit || fetch(req)));
  } else if (url.href.startsWith(assetUrl)) {
    // 파일 이름에 내용 해시가 붙는 경로만 직전 캐시의 응답을 재사용한다.
    event.respondWith(caches.match(url.href).then(hit => hit || fetch(req)));
  }
});
