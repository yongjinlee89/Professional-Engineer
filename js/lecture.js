/* 강의 문장 만들기 — 앱(브라우저)과 음성 생성 스크립트(Node)가 함께 씀.
   여기서 만든 문장 그대로 미리 녹음하므로, 문장을 바꾸면 tools/ 의 음성 생성을 다시 돌리세요. */
(function (root) {
  "use strict";

  // 문장 단위로 쪼개기
  function splitSentences(text) {
    const out = [];
    let buf = "";
    for (let i = 0; i < text.length; i++) {
      buf += text[i];
      if (/[.?!]/.test(text[i]) && (i + 1 >= text.length || /\s/.test(text[i + 1]))) { out.push(buf.trim()); buf = ""; }
    }
    if (buf.trim()) out.push(buf.trim());
    const res = [];
    out.forEach(s => {
      if (s.length <= 160) { res.push(s); return; }
      let part = "";
      s.split(/(?<=,)\s+/).forEach(p => {
        if ((part + " " + p).length > 160 && part) { res.push(part.trim()); part = p; }
        else part = part ? part + " " + p : p;
      });
      if (part.trim()) res.push(part.trim());
    });
    const merged = [];
    res.forEach(s => { if (merged.length && s.length < 12 && merged[merged.length - 1].length < 140) merged[merged.length - 1] += " " + s; else merged.push(s); });
    return merged;
  }
  const spoken = s => String(s).replace(/[()]/g, " , ").replace(/\s*,\s*,/g, ",").replace(/·/g, ", ").replace(/\s+/g, " ").replace(/^,\s*|\s*,\s*(?=[.?!]|$)/g, "").trim();
  const bare = w => w.replace(/\(.*?\)/g, "").trim();
  const hasBatchim = w => {
    const k = bare(w); const ch = k.charCodeAt(k.length - 1);
    if (ch >= 0xac00 && ch <= 0xd7a3) return (ch - 0xac00) % 28 !== 0;
    return /[lmnLMN0136780]$/.test(k);
  };
  const josa = (w, a, b) => bare(w) + (hasBatchim(w) ? a : b); // a=받침 있을 때
  const ORD = ["첫", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두", "열세", "열네", "열다섯", "열여섯", "열일곱", "열여덟", "열아홉", "스무",
    "스물한", "스물두", "스물세", "스물네", "스물다섯", "스물여섯", "스물일곱", "스물여덟", "스물아홉", "서른"];
  const ORD_PT = ["첫째", "둘째", "셋째", "넷째", "다섯째", "여섯째"];
  const MAX_TERMS = ORD.length, MAX_ROUNDS = 6;

  // 고정 문구 (미리 녹음됨)
  const P = {
    ordinal: i => `${ORD[i] || i + 1} 번째 용어입니다.`,
    name: t => `${t.term}.`,
    points: "핵심 포인트를 정리하겠습니다.",
    start: "건설기계기술사 용어 강의를 시작합니다.",
    count: n => `오늘은 모르는 용어 ${n}개를 공부합니다.`,
    rounds: r => `설명이 끝나면 복습을 ${r}번 반복합니다.`,
    review: r => `복습 ${r} 라운드입니다. 용어 이름을 듣고, 정의가 나오기 전에 먼저 머릿속으로 떠올려 보세요.`,
    end1: "오늘 강의를 마칩니다. 오늘 들은 용어를 다시 불러 드리겠습니다.",
    end2: "다시 진단해서 이제 아는 용어는 알아요로 표시하세요."
  };

  // 세그먼트: {text, pause(ms), term(id|null), title, cat, kind}
  function termSegments(t, idx, opt) {
    opt = opt || {};
    const seg = [];
    const push = (text, pause, kind) => text && seg.push({ text: spoken(text), pause, term: t.id, title: t.term, cat: t.cat, kind });
    if (idx != null) push(P.ordinal(idx), 400, "head");
    push(P.name(t), 1100, idx != null ? "name" : "head");
    push(`${josa(t.term, "이란", "란")}, ${t.def}`, 900, "def");
    if (t.body) splitSentences(t.body).forEach(s => push(s, 350, "body"));
    if (t.points && t.points.length) {
      push(P.points, 600, "pt");
      t.points.forEach((p, i) => push(`${ORD_PT[i] || ""}, ${p}`, 700, "pt"));
    }
    if (opt.exam !== false && t.exam) push(`시험 대비 팁입니다. ${t.exam}`, 700, "exam");
    push(`다시 한 번, ${josa(t.term, "은", "는")} ${t.def}`, 1800, "def");
    return seg;
  }
  // 복습: 본강의와 같은 문장을 다시 써서 추가 녹음이 필요 없게 함
  function reviewSegments(t, round) {
    const full = termSegments(t, null, {});
    const head = full.find(s => s.kind === "head"), def = full.find(s => s.kind === "def");
    const pts = full.filter(s => s.kind === "pt" && s.text !== spoken(P.points)).slice(0, 3);
    const pick = [head, def].concat(pts).filter(Boolean);
    return pick.map((s, i) => Object.assign({}, s, { kind: "review", round, pause: i === 0 ? 1500 : i === pick.length - 1 ? 1400 : 600 }));
  }
  function fixedSeg(text, title, kind, pause) { return { text: spoken(text), pause: pause == null ? 800 : pause, term: null, title, kind }; }

  // 미리 녹음할 모든 문장 (Node 음성 생성용)
  function allTexts(terms) {
    const set = new Set();
    terms.forEach(t => termSegments(t, null, {}).forEach(s => set.add(s.text)));
    for (let i = 0; i < MAX_TERMS; i++) set.add(spoken(P.ordinal(i)));
    for (let n = 1; n <= MAX_TERMS; n++) set.add(spoken(P.count(n)));
    for (let r = 1; r <= MAX_ROUNDS; r++) { set.add(spoken(P.rounds(r))); set.add(spoken(P.review(r))); }
    [P.points, P.start, P.end1, P.end2].forEach(s => set.add(spoken(s)));
    return Array.from(set);
  }
  // 문장 -> 파일 이름 (64비트 FNV-1a 두 개)
  function clipKey(text) {
    let h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      h1 ^= c; h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= c; h2 = Math.imul(h2, 0x01000193 + 2) >>> 0;
    }
    return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
  }

  root.Lecture = { splitSentences, spoken, josa, termSegments, reviewSegments, fixedSeg, allTexts, clipKey, PHRASE: P, MAX_TERMS, MAX_ROUNDS };
})(typeof window !== "undefined" ? window : globalThis);
