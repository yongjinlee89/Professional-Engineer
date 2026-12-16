// 오프라인용 서비스워커: 파일을 바꾸면 VERSION 을 올리세요.
const VERSION = "cet-v12";
const FILES = [
  "./", "index.html", "css/style.css", "js/app.js",
  "js/lecture.js", "js/mp3join.js", "data/freq.js", "audio/manifest.js",
  "data/terms-a.js", "data/terms-b.js", "data/terms-c.js", "data/terms-d.js",
  "data/terms-e.js", "data/terms-f.js", "data/terms-g.js", "data/terms-h.js",
  "data/terms-i.js", "data/terms-j.js", "data/terms-k.js", "data/terms-l.js",
  "data/terms-m.js", "data/terms-n.js", "data/terms-o.js", "data/terms-p.js",
  "data/terms-q.js", "data/terms-r.js", "data/kichul.js",
  "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"
];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// 녹음 파일(audio/*.mp3)은 내용이 바뀌지 않으므로 캐시 우선.
// 나머지는 항상 서버에 새 버전이 있는지 확인(no-cache)하고, 오프라인이면 캐시 사용.
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const same = url.origin === location.origin;
  if (same && url.pathname.endsWith(".mp3")) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return r;
    })));
    return;
  }
  e.respondWith(
    fetch(same ? new Request(req, { cache: "no-cache" }) : req).then(r => {
      if (r.ok && same) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match("index.html")))
  );
});
