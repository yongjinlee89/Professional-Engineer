// 미리 녹음할 문장 목록을 만든다: node tools/collect_texts.js
// index.html 이 불러오는 data/*.js 를 그대로 읽는다.
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
global.window = {};
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script src="(data\/[^"]+|js\/lecture\.js)"><\/script>/g)].map(m => m[1]);
scripts.forEach(s => { const f = path.join(root, s); if (fs.existsSync(f)) require(f); });
const L = window.Lecture;
const texts = L.allTexts(window.TERMS);
const items = texts.map(text => ({ key: L.clipKey(text), text }));
const keys = new Set(items.map(i => i.key));
if (keys.size !== items.length) { console.error("파일 이름 충돌이 있습니다"); process.exit(1); }
fs.writeFileSync(path.join(__dirname, "texts.json"), JSON.stringify(items));
const chars = texts.reduce((a, t) => a + t.length, 0);
console.log(`용어 ${window.TERMS.length}개, 문장 ${items.length}개, ${chars.toLocaleString()}자 → tools/texts.json`);
