// 기출 대조 결과(tools/kichul-map.jsonl)로 data/kichul.js 를 만든다: node tools/build_kichul.js
// kichul-map.jsonl 한 줄 = {round, period, q, cover:[용어 id], new: "주제명"|null}
// new 주제는 용어 데이터의 topic 필드로 용어 id 와 연결된다.
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
global.window = {};
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
[...html.matchAll(/<script src="(data\/terms-[^"]+)"><\/script>/g)].forEach(m => {
  const f = path.join(root, m[1]); if (fs.existsSync(f)) require(f);
});
const T = window.TERMS;
const ids = new Set(T.map(t => t.id));
const byTopic = {};
T.forEach(t => { if (t.topic) byTopic[t.topic] = t.id; });

const rows = fs.readFileSync(path.join(__dirname, "kichul-map.jsonl"), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
const byId = {};
const missingTopics = new Set();
rows.forEach(r => {
  const targets = new Set((r.cover || []).filter(id => ids.has(id)));
  if (r.new) { if (byTopic[r.new]) targets.add(byTopic[r.new]); else missingTopics.add(r.new); }
  targets.forEach(id => (byId[id] = byId[id] || []).push([r.round, r.period, r.q]));
});
Object.values(byId).forEach(list => list.sort((a, b) => b[0] - a[0] || a[1] - b[1]));
const rounds = [...new Set(rows.map(r => r.round))].sort((a, b) => a - b);
const out = `// 실제 기출 문제와 용어 연결 (tools/build_kichul.js 가 생성). 출처: 큐넷 공개 기출 등 ${rounds.length}개 회차 ${rows.length}문항
window.KICHUL = ${JSON.stringify({ rounds, total: rows.length, byId })};
(function () {
  const K = window.KICHUL;
  (window.TERMS || []).forEach(t => {
    const qs = K.byId[t.id] || [];
    t.kichul = qs;
    t.rounds = [...new Set(qs.map(q => q[0]))];
    // 기출 빈도: 3회차 이상 출제 ★★★, 1~2회차 ★★, 미출제 ★
    t.freq = t.rounds.length >= 3 ? 3 : t.rounds.length >= 1 ? 2 : 1;
  });
})();
`;
fs.writeFileSync(path.join(root, "data", "kichul.js"), out);
const hit = T.filter(t => byId[t.id]).length;
console.log(`회차 ${rounds.length}개, 문항 ${rows.length}개, 기출에 나온 용어 ${hit}/${T.length}개`);
if (missingTopics.size) console.log(`용어와 연결 안 된 새 주제 ${missingTopics.size}개:`, [...missingTopics].slice(0, 20).join(", "));
