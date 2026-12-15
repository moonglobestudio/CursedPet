// 홈 화면에 추가한 저주인형이 인터넷 없이도 열리게: 받은 파일을 보관해 둬요.
// 인터넷이 되면 항상 새 파일을 먼저 받고(업데이트가 바로 보이게), 안 될 때만 보관본을 써요.
// 없는 파일(404) 같은 실패 응답은 보관하지 않아요.
const CACHE = 'cursed-pet-1.0.0-mxp81uow';
self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => fetch('files.json').then((r) => r.json())
    .then((list) => Promise.all(list.map((f) => c.add(new Request(f, { cache: 'reload' })).catch(() => {})))).catch(() => {})));
});
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // 브라우저가 기억해 둔 예전 파일을 쓰지 않도록, 매번 서버에 바뀌었는지 물어봐요(바뀌지 않았으면 빠르게 그대로 써요)
  const req = e.request.mode === 'navigate' ? e.request : new Request(e.request.url, { cache: 'no-cache', credentials: 'same-origin' });
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
    return res;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || Response.error())));
});
