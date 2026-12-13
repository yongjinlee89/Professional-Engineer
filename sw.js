// 오프라인용 서비스워커: 파일을 바꾸면 VERSION 을 올리세요.
const VERSION = "cet-v7";
const FILES = [
  "./", "index.html", "css/style.css", "js/app.js",
  "js/lecture.js", "data/freq.js", "audio/manifest.js",
  "data/terms-a.js", "data/terms-b.js", "data/terms-c.js", "data/terms-d.js",
  "data/terms-e.js", "data/terms-f.js", "data/terms-g.js", "data/terms-h.js",
  "data/terms-i.js", "data/terms-j.js", "data/terms-k.js", "data/terms-l.js",
  "data/terms-m.js", "data/terms-n.js", "data/terms-o.js", "data/terms-p.js",
  "data/terms-q.js", "data/terms-r.js", "data/kichul.js",
  "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"
];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// 네트워크 우선(새 버전 반영), 실패하면 캐시
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok && new URL(e.request.url).origin === location.origin) {
        const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy));
      }
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match("index.html")))
  );
});
