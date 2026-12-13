/* 건설기계기술사 귀공부 — 용어 진단 + 음성 강의 */
(function () {
  "use strict";

  // ---------- 저장소 ----------
  const KEY = { status: "cet.status", custom: "cet.custom", settings: "cet.settings" };
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  let status = load(KEY.status, {});      // id -> { s: unknown|vague|know, t: ms, n: 들은 횟수 }
  let custom = load(KEY.custom, []);      // 내 용어
  let settings = Object.assign({
    voiceURI: "", rate: 1.15, minutes: 15, cps: 7.0,
    el: false, elModel: "eleven_multilingual_v2", elVoice: "", cpsEL: 6.5
  }, load(KEY.settings, {}));
  if (!settings.v2) { if (settings.rate === 1) settings.rate = 1.15; settings.v2 = true; } // 기본 속도 조금 빠르게
  const saveSettings = () => save(KEY.settings, settings);
  const EL_KEY = "cet.elkey"; // API 키는 내보내기 파일에도 들어가지 않도록 따로 저장
  const elKey = () => (localStorage.getItem(EL_KEY) || "").trim();
  let elFailed = false;
  const useEL = () => settings.el && !!elKey() && !!settings.elVoice && !elFailed;

  const BUILTIN = (window.TERMS || []).slice();
  let TERMS = [];
  let byId = {};
  function rebuildTerms() {
    TERMS = BUILTIN.concat(custom.map(c => Object.assign({ custom: true }, c)));
    byId = {};
    TERMS.forEach(t => { byId[t.id] = t; });
  }
  rebuildTerms();
  const categories = () => Array.from(new Set(TERMS.map(t => t.cat || "기타")));
  const st = id => (status[id] && status[id].s) || "none";
  const LABEL = { unknown: "몰라요", vague: "애매해요", know: "알아요", none: "미진단" };

  // ---------- 유틸 ----------
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const fmt = sec => { sec = Math.max(0, Math.round(sec)); return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0"); };
  let toastTimer;
  function toast(msg) {
    const el = $("#toast"); el.textContent = msg; el.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }
  function setStatus(id, s) {
    const prev = status[id] || {};
    status[id] = { s: s, t: Date.now(), n: prev.n || 0 };
    save(KEY.status, status);
  }
  function counts(list) {
    const c = { total: list.length, unknown: 0, vague: 0, know: 0, none: 0 };
    list.forEach(t => c[st(t.id)]++);
    return c;
  }
  function statHTML(c) {
    return `<div class="stat"><b>${c.none}</b><span>미진단</span></div>
      <div class="stat unknown"><b>${c.unknown}</b><span>몰라요</span></div>
      <div class="stat vague"><b>${c.vague}</b><span>애매해요</span></div>
      <div class="stat know"><b>${c.know}</b><span>알아요</span></div>`;
  }
  function fillCatSelect(sel, allLabel) {
    const cur = sel.value;
    sel.innerHTML = `<option value="">${allLabel}</option>` + categories().map(c => `<option>${esc(c)}</option>`).join("");
    if (cur && categories().includes(cur)) sel.value = cur;
  }
  function refreshHeader() {
    const c = counts(TERMS);
    $("#headerStats").textContent = `용어 ${c.total}개 · 몰라요 ${c.unknown} · 애매 ${c.vague} · 알아요 ${c.know}`;
  }

  // ---------- 탭 ----------
  function showView(v) {
    $$(".tabs button").forEach(b => b.classList.toggle("active", b.dataset.view === v));
    $$(".view").forEach(s => s.classList.toggle("active", s.id === "view-" + v));
    if (v === "diag") renderDiagSetup();
    if (v === "listen") renderLecInfo();
    if (v === "glossary") renderGlossary();
    window.scrollTo(0, 0);
  }
  $$(".tabs button").forEach(b => b.addEventListener("click", () => showView(b.dataset.view)));

  // =====================================================
  // 진단
  // =====================================================
  let dq = [], di = 0, dRes = { unknown: 0, vague: 0, know: 0 };

  function renderDiagSetup() {
    fillCatSelect($("#diagCat"), "전체 분야");
    const cat = $("#diagCat").value;
    const list = TERMS.filter(t => !cat || t.cat === cat);
    $("#diagStats").innerHTML = statHTML(counts(list));
    refreshHeader();
  }
  $("#diagCat").addEventListener("change", renderDiagSetup);

  function startDiag(list) {
    if (!list.length) { toast("진단할 용어가 없습니다. 대상이나 분야를 바꿔 보세요."); return; }
    dq = list; di = 0; dRes = { unknown: 0, vague: 0, know: 0 };
    $("#diagSetup").hidden = true; $("#diagDone").hidden = true; $("#diagRun").hidden = false;
    showCard();
  }
  $("#diagStart").addEventListener("click", () => {
    const cat = $("#diagCat").value, scope = $("#diagScope").value, order = $("#diagOrder").value;
    let list = TERMS.filter(t => !cat || t.cat === cat);
    if (scope === "new") list = list.filter(t => st(t.id) === "none");
    if (scope === "weak") list = list.filter(t => ["unknown", "vague"].includes(st(t.id)));
    if (order === "random") shuffle(list);
    startDiag(list);
  });

  function showCard() {
    if (di >= dq.length) return finishDiag();
    const t = dq[di];
    $("#fcCat").textContent = t.cat || "기타";
    $("#fcTerm").textContent = t.term;
    $("#fcAlias").textContent = (t.aliases && t.aliases.length) ? t.aliases.join(" · ") : "";
    $("#fcDef").hidden = true;
    $("#fcDef").textContent = t.def || "";
    $("#fcReveal").hidden = false;
    $("#diagCount").textContent = `${di + 1} / ${dq.length}`;
    $("#diagBar").style.width = (di / dq.length * 100) + "%";
  }
  $("#fcReveal").addEventListener("click", () => { $("#fcDef").hidden = false; $("#fcReveal").hidden = true; });
  function judge(s) {
    if ($("#diagRun").hidden) return;
    const t = dq[di]; if (!t) return;
    setStatus(t.id, s); dRes[s]++; di++; showCard();
  }
  $$(".judge .btn").forEach(b => b.addEventListener("click", () => judge(b.dataset.s)));
  $("#fcSkip").addEventListener("click", () => { di++; showCard(); });
  $("#diagQuit").addEventListener("click", finishDiag);
  document.addEventListener("keydown", e => {
    if ($("#view-diag").classList.contains("active") && !$("#diagRun").hidden && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) {
      if (e.key === "1") judge("unknown");
      if (e.key === "2") judge("vague");
      if (e.key === "3") judge("know");
      if (e.key === " ") { e.preventDefault(); $("#fcReveal").click(); }
    }
  });
  function finishDiag() {
    $("#diagRun").hidden = true; $("#diagDone").hidden = false;
    $("#diagBar").style.width = "100%";
    $("#diagDoneStats").innerHTML = `<div class="stat"><b>${dRes.unknown + dRes.vague + dRes.know}</b><span>판정</span></div>
      <div class="stat unknown"><b>${dRes.unknown}</b><span>몰라요</span></div>
      <div class="stat vague"><b>${dRes.vague}</b><span>애매해요</span></div>
      <div class="stat know"><b>${dRes.know}</b><span>알아요</span></div>`;
    const weak = TERMS.filter(t => ["unknown", "vague"].includes(st(t.id))).length;
    $("#diagDoneMsg").textContent = weak ? `지금까지 모르거나 애매한 용어는 모두 ${weak}개입니다.` : "모르는 용어가 없습니다. 다른 분야도 진단해 보세요.";
    $("#diagToListen").hidden = !weak;
    refreshHeader();
  }
  $("#diagAgain").addEventListener("click", () => { $("#diagDone").hidden = true; $("#diagSetup").hidden = false; renderDiagSetup(); });
  $("#diagToListen").addEventListener("click", () => { $("#diagDone").hidden = true; $("#diagSetup").hidden = false; showView("listen"); });

  // 글에서 용어 찾기
  function findTermsInText(text) {
    const norm = s => s.toLowerCase().replace(/\s+/g, "");
    const T = norm(text);
    return TERMS.filter(t => {
      const names = [t.term.replace(/\(.*?\)/g, "")].concat(t.aliases || []);
      // 괄호 안 영문명도 후보로
      const m = t.term.match(/\((.*?)\)/); if (m) names.push(m[1]);
      return names.some(n => { n = norm(n); return n.length >= 2 && T.includes(n); });
    });
  }
  $("#pasteFind").addEventListener("click", () => {
    const text = $("#pasteText").value.trim();
    const box = $("#pasteResult");
    if (!text) { box.innerHTML = ""; toast("글을 먼저 붙여넣으세요."); return; }
    const found = findTermsInText(text);
    if (!found.length) {
      box.innerHTML = `<p class="muted small">앱에 수록된 용어를 찾지 못했습니다. 모르는 단어는 용어집에서 <b>내 용어 추가</b>로 넣을 수 있습니다.</p>`;
      return;
    }
    box.innerHTML = `<div class="chips">${found.map(t => `<span class="chip">${esc(t.term)} <span class="pill ${st(t.id)}">${LABEL[st(t.id)]}</span></span>`).join("")}</div>
      <button class="btn primary wide" id="pasteDiag">이 ${found.length}개 용어 진단하기</button>`;
    $("#pasteDiag").addEventListener("click", () => startDiag(found.slice()));
  });

  // =====================================================
  // 음성 엔진
  // =====================================================
  const synth = window.speechSynthesis;
  let voices = [];
  function loadVoices() {
    if (!synth) return;
    voices = synth.getVoices();
    const ko = voices.filter(v => /^ko/i.test(v.lang));
    const sel = $("#sVoice");
    const list = ko.length ? ko : voices;
    sel.innerHTML = list.map(v => `<option value="${esc(v.voiceURI)}">${esc(v.name)} (${esc(v.lang)})</option>`).join("");
    if (settings.voiceURI && list.some(v => v.voiceURI === settings.voiceURI)) sel.value = settings.voiceURI;
    else if (list.length) {
      // 한국어 중 고품질(온라인/Google/Natural) 우선
      const best = list.find(v => /natural|online|google/i.test(v.name)) || list[0];
      sel.value = best.voiceURI;
    }
    $("#sVoiceNote").textContent = !synth ? "이 브라우저는 음성 읽기를 지원하지 않습니다. 크롬, 엣지, 사파리를 사용하세요."
      : ko.length ? `한국어 목소리 ${ko.length}개를 찾았습니다.`
        : voices.length ? "한국어 목소리가 없습니다. 기기 설정에서 한국어 TTS(음성 데이터)를 설치하세요." : "목소리를 불러오는 중입니다…";
  }
  if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; setTimeout(loadVoices, 800); }
  const currentVoice = () => voices.find(v => v.voiceURI === ($("#sVoice").value || settings.voiceURI));

  // 문장 단위로 쪼개기 (긴 발화는 브라우저가 중간에 끊는 문제가 있음)
  function splitSentences(text) {
    const out = [];
    let buf = "";
    for (let i = 0; i < text.length; i++) {
      buf += text[i];
      if (/[.?!]/.test(text[i]) && (i + 1 >= text.length || /\s/.test(text[i + 1]))) { out.push(buf.trim()); buf = ""; }
    }
    if (buf.trim()) out.push(buf.trim());
    // 너무 긴 문장은 쉼표에서 다시 자르기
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
    // 너무 짧은 조각은 앞에 붙이기
    const merged = [];
    res.forEach(s => { if (merged.length && s.length < 12 && merged[merged.length - 1].length < 140) merged[merged.length - 1] += " " + s; else merged.push(s); });
    return merged;
  }
  const spoken = s => String(s).replace(/[()]/g, " , ").replace(/\s*,\s*,/g, ",").replace(/·/g, ", ").replace(/\s+/g, " ").trim();
  const hasBatchim = w => {
    const k = w.replace(/\(.*?\)/g, "").trim(); const ch = k.charCodeAt(k.length - 1);
    if (ch >= 0xac00 && ch <= 0xd7a3) return (ch - 0xac00) % 28 !== 0;
    return /[lmnLMN0136780]$/.test(k);
  };
  const josa = (w, a, b) => w.replace(/\(.*?\)/g, "").trim() + (hasBatchim(w) ? a : b); // a=받침 있을 때
  const ORD = ["첫", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두", "열세", "열네", "열다섯", "열여섯", "열일곱", "열여덟", "열아홉", "스무"];
  const ordinal = i => (ORD[i] || (i + 1) + "") + " 번째";
  const ORD_PT = ["첫째", "둘째", "셋째", "넷째", "다섯째", "여섯째"];

  // 세그먼트: {text, pause(ms), term(id|null), title, kind}
  function termSegments(t, idx, opt) {
    const seg = [];
    const push = (text, pause, kind) => text && seg.push({ text: spoken(text), pause: pause, term: t.id, title: t.term, cat: t.cat, kind: kind });
    push(`${ordinal(idx)} 용어입니다. ${t.term}.`, 1200, "head");
    push(`${josa(t.term, "이란", "란")}, ${t.def}`, 900, "def");
    if (t.body) splitSentences(t.body).forEach(s => push(s, 350, "body"));
    if (t.points && t.points.length) {
      push("핵심 포인트를 정리하겠습니다.", 600, "pt");
      t.points.forEach((p, i) => push(`${ORD_PT[i] || ""}, ${p}`, 700, "pt"));
    }
    if (opt.exam && t.exam) push(`시험 대비 팁입니다. ${t.exam}`, 700, "exam");
    push(`다시 한 번, ${josa(t.term, "은", "는")} ${t.def}`, 1800, "def");
    return seg;
  }
  function reviewSegments(t, round) {
    const seg = [];
    const push = (text, pause) => seg.push({ text: spoken(text), pause: pause, term: t.id, title: t.term, cat: t.cat, kind: "review", round: round });
    push(`${t.term}.`, 1500); // 잠깐 떠올려 볼 시간
    push(t.def, 600);
    (t.points || []).slice(0, 3).forEach(p => push(p, 500));
    seg[seg.length - 1].pause = 1400;
    return seg;
  }
  const engineCps = () => useEL() ? settings.cpsEL : settings.cps;
  const estSec = seg => seg.reduce((a, s) => a + s.text.replace(/\s/g, "").length / (engineCps() * currentRate()) + s.pause / 1000, 0);

  // =====================================================
  // ElevenLabs 음성 (브라우저에서 직접 호출, IndexedDB 캐시)
  // =====================================================
  let dbp = null;
  function db() {
    if (!dbp) dbp = new Promise((res, rej) => {
      const r = indexedDB.open("cet-audio", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("a");
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  const idb = (mode, fn) => db().then(d => new Promise((res, rej) => {
    const tx = d.transaction("a", mode); const req = fn(tx.objectStore("a"));
    tx.oncomplete = () => res(req && req.result); tx.onerror = () => rej(tx.error);
  }));
  const idbGet = k => idb("readonly", s => s.get(k));
  const idbPut = (k, v) => idb("readwrite", s => s.put(v, k));
  const idbHas = k => idb("readonly", s => s.getKey(k)).then(x => x !== undefined);
  const idbCount = () => idb("readonly", s => s.count());
  const idbClear = () => idb("readwrite", s => s.clear());

  const audioMem = new Map(); // 캐시키 -> Promise<objectURL>
  let inflight = 0; const waitq = [];
  async function slot() { while (inflight >= 2) await new Promise(r => waitq.push(r)); inflight++; }
  function release() { inflight--; const n = waitq.shift(); if (n) n(); }
  const cacheKey = text => settings.elModel + "|" + settings.elVoice + "|" + text;

  async function elFetch(text, voice, model) {
    const body = { text, model_id: model, voice_settings: { stability: 0.5, similarity_boost: 0.75 } };
    if (/v2_5/.test(model)) body.language_code = "ko";
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": elKey(), "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      let msg = "";
      try { const j = await r.json(); msg = (j.detail && (j.detail.message || j.detail.status)) || JSON.stringify(j).slice(0, 120); } catch (e) { }
      const hint = r.status === 401 ? "API 키를 확인하세요" : r.status === 429 ? "요청이 많거나 크레딧이 부족합니다" : r.status === 404 ? "Voice ID를 확인하세요" : "";
      throw new Error(`${r.status} ${hint} ${msg}`.trim());
    }
    return r.blob();
  }
  function getAudioURL(text) {
    const k = cacheKey(text);
    if (audioMem.has(k)) return audioMem.get(k);
    const voice = settings.elVoice, model = settings.elModel;
    const p = (async () => {
      let blob = await idbGet(k).catch(() => null);
      if (!blob) {
        await slot();
        try { blob = await elFetch(text, voice, model); } finally { release(); }
        idbPut(k, blob).catch(() => { });
      }
      return URL.createObjectURL(blob);
    })();
    p.catch(() => audioMem.delete(k));
    audioMem.set(k, p);
    return p;
  }
  // 문장 사이 쉬는 시간은 무음 오디오로 채움 (화면이 꺼져도 재생이 이어지도록)
  const silenceMem = {};
  function silenceURL(ms) {
    if (silenceMem[ms]) return silenceMem[ms];
    const sr = 8000, n = Math.max(1, Math.round(sr * ms / 1000)), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
    return (silenceMem[ms] = URL.createObjectURL(new Blob([buf], { type: "audio/wav" })));
  }
  const audio = new Audio();
  audio.preload = "auto";
  function prefetch() {
    for (let j = P.idx + 1; j <= P.idx + 4 && j < P.segs.length; j++) if (P.segs[j].text) getAudioURL(P.segs[j].text).catch(() => { });
  }
  async function elUsageText() {
    if (!elKey()) return "";
    try {
      const r = await fetch("https://api.elevenlabs.io/v1/user/subscription", { headers: { "xi-api-key": elKey() } });
      if (!r.ok) return "";
      const j = await r.json();
      return `이번 달 사용 ${j.character_count.toLocaleString()} / ${j.character_limit.toLocaleString()} 크레딧`;
    } catch (e) { return ""; }
  }
  const currentRate = () => parseFloat($("#plRate").value) || settings.rate || 1;

  function buildLecture(minutes, opt) {
    const target = minutes * 60;
    const wanted = [];
    if (opt.unknown) wanted.push("unknown");
    if (opt.vague) wanted.push("vague");
    const rank = { unknown: 0, vague: 1 };
    const pool = TERMS.filter(t => wanted.includes(st(t.id)) && (!opt.cat || t.cat === opt.cat))
      .sort((a, b) => rank[st(a.id)] - rank[st(b.id)]
        || ((status[a.id].n || 0) - (status[b.id].n || 0))
        || (status[a.id].t - status[b.id].t));
    if (!pool.length) return null;

    let segs = [];
    const used = [];
    const intro = { text: "", pause: 800, term: null, title: "강의 시작", kind: "intro" };
    segs.push(intro);
    for (const t of pool) {
      const s = termSegments(t, used.length, opt);
      if (used.length && estSec(segs) + estSec(s) > target * 1.05) break;
      segs = segs.concat(s); used.push(t);
      if (estSec(segs) >= target * 0.95) break;
    }
    // 시간이 남으면 복습 라운드 반복
    let round = 0;
    if (estSec(segs) < target * 0.9) {
      while (estSec(segs) < target * 0.92 && round < 6) {
        round++;
        const head = { text: `복습 ${round} 라운드입니다. 용어 이름을 듣고, 정의가 나오기 전에 먼저 머릿속으로 떠올려 보세요.`, pause: 1200, term: null, title: `복습 ${round} 라운드`, kind: "intro" };
        segs.push(head);
        const order = round % 2 ? used.slice() : shuffle(used.slice());
        for (const t of order) {
          segs = segs.concat(reviewSegments(t, round));
          if (estSec(segs) >= target * 0.98) break;
        }
      }
    }
    const names = used.map(t => t.term.replace(/\(.*?\)/g, "")).join(", ");
    segs.push({ text: spoken(`오늘 강의를 마칩니다. 오늘 들은 용어는 ${names} 입니다. 다시 진단해서 이제 아는 용어는 알아요로 표시하세요.`), pause: 0, term: null, title: "마무리", kind: "outro" });
    intro.text = spoken(`건설기계기술사 용어 강의를 시작합니다. 오늘은 모르는 용어 ${used.length}개를 약 ${Math.round(estSec(segs) / 60)}분 동안 공부합니다.` + (round ? ` 설명이 끝나면 복습을 ${round}번 반복합니다.` : ""));
    return { segs, used, rounds: round, total: estSec(segs) };
  }

  // ---------- 플레이어 ----------
  const P = { segs: [], used: [], idx: 0, playing: false, token: 0, timer: null, wake: null, startedAt: 0 };

  function renderPlaylist() {
    const list = $("#plList");
    const items = [];
    P.segs.forEach((s, i) => {
      if (s.kind === "head" || (s.kind === "intro" && /복습/.test(s.title))) items.push({ i, label: s.kind === "head" ? s.title : s.title, review: s.kind !== "head" });
    });
    list.innerHTML = items.map(it => `<li data-i="${it.i}" class="${it.review ? "review" : ""}">${esc(it.label)}</li>`).join("");
    list.querySelectorAll("li").forEach(li => li.addEventListener("click", () => jumpTo(+li.dataset.i)));
  }
  function updatePlayerUI() {
    const s = P.segs[P.idx] || P.segs[P.segs.length - 1];
    if (!s) return;
    $("#plTerm").textContent = s.title || "";
    $("#plCat").textContent = s.cat || (s.kind === "review" ? "복습" : "강의");
    $("#plText").textContent = s.text;
    const done = estSec(P.segs.slice(0, P.idx)), total = estSec(P.segs);
    $("#plElapsed").textContent = fmt(done);
    $("#plTotal").textContent = fmt(total);
    $("#plBar").style.width = (total ? done / total * 100 : 0) + "%";
    const termNo = P.used.findIndex(t => t.id === s.term);
    $("#plIndex").textContent = s.kind === "review" ? `복습 ${s.round}회차` : termNo >= 0 ? `용어 ${termNo + 1} / ${P.used.length}` : "";
    $("#plPlay").textContent = P.playing ? "⏸" : "▶";
    $("#plPlay").title = P.playing ? "일시정지" : "재생";
    // 목록 현재 위치
    let curLi = null;
    $$("#plList li").forEach(li => { if (+li.dataset.i <= P.idx) curLi = li; li.classList.remove("cur"); });
    if (curLi) curLi.classList.add("cur");
    if ("mediaSession" in navigator) {
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: s.title || "건설기계기술사", artist: "기술사 귀공부", album: s.cat || "" }); } catch (e) { }
    }
  }

  function speakCurrent() {
    clearTimeout(P.timer);
    if (!P.playing) return;
    if (P.idx >= P.segs.length) return lectureEnded();
    const s = P.segs[P.idx];
    updatePlayerUI();
    const my = ++P.token;
    if (useEL()) return speakEL(s, my);
    speakBrowser(s, my);
  }
  function afterSegment(s) {
    if (s.kind === "def" && P.segs[P.idx + 1] && P.segs[P.idx + 1].term !== s.term) markHeard(s.term);
    P.idx++;
  }
  async function speakEL(s, my) {
    let url;
    try { url = await getAudioURL(s.text); }
    catch (e) {
      if (my !== P.token) return;
      elFailed = true;
      toast("ElevenLabs 오류: " + e.message + " — 기본 음성으로 이어서 읽습니다.");
      updatePlayerUI(); renderPlNote();
      return speakBrowser(s, my);
    }
    if (my !== P.token || !P.playing) return;
    prefetch();
    audio.onended = () => {
      if (my !== P.token) return;
      if (isFinite(audio.duration) && audio.duration > 0) calibrateEL(s.text, audio.duration);
      afterSegment(s);
      if (s.pause > 0) {
        audio.onended = () => { if (my === P.token) speakCurrent(); };
        audio.src = silenceURL(s.pause); audio.playbackRate = 1;
        audio.play().catch(() => speakCurrent());
      } else speakCurrent();
    };
    audio.onerror = () => { if (my !== P.token) return; afterSegment(s); speakCurrent(); };
    audio.src = url;
    audio.playbackRate = currentRate();
    audio.preservesPitch = true;
    audio.play().catch(() => { if (my === P.token) { pause(); toast("재생 버튼을 한 번 더 눌러 주세요."); } });
  }
  function calibrateEL(text, durAtRate1) {
    const chars = text.replace(/\s/g, "").length;
    if (chars < 25 || durAtRate1 < 2) return;
    const cps = chars / durAtRate1;
    if (cps < 2 || cps > 16) return;
    settings.cpsEL = settings.cpsEL * 0.85 + cps * 0.15; saveSettings();
  }
  function speakBrowser(s, my) {
    const u = new SpeechSynthesisUtterance(s.text);
    u.lang = "ko-KR";
    const v = currentVoice(); if (v) u.voice = v;
    u.rate = currentRate();
    const started = performance.now();
    const expected = s.text.replace(/\s/g, "").length / (settings.cps * u.rate);
    let finished = false;
    const next = (ok) => {
      if (finished || my !== P.token) return;
      finished = true;
      clearTimeout(P.timer);
      if (ok) calibrate(s.text, (performance.now() - started) / 1000, u.rate);
      afterSegment(s);
      P.timer = setTimeout(speakCurrent, s.pause);
    };
    u.onend = () => next(true);
    u.onerror = (e) => { if (e.error === "interrupted" || e.error === "canceled") return; next(false); };
    // 일부 기기에서 onend 가 안 오는 경우 대비
    P.timer = setTimeout(() => { if (!synth.speaking) next(false); else P.timer = setTimeout(() => next(false), expected * 2000 + 8000); }, expected * 1000 * 1.6 + 4000);
    synth.cancel();
    synth.speak(u);
  }
  function calibrate(text, sec, rate) {
    const chars = text.replace(/\s/g, "").length;
    if (chars < 25 || sec < 2) return;
    const cps = chars / sec * 1 / rate;
    if (cps < 2 || cps > 16) return;
    settings.cps = settings.cps * 0.85 + cps * 0.15;
    saveSettings();
  }
  function markHeard(id) {
    if (!id || !status[id]) return;
    status[id].n = (status[id].n || 0) + 1;
    save(KEY.status, status);
  }
  async function wakeOn() {
    try { if ("wakeLock" in navigator && !P.wake) { P.wake = await navigator.wakeLock.request("screen"); P.wake.addEventListener("release", () => { P.wake = null; }); } } catch (e) { }
  }
  function wakeOff() { try { if (P.wake) P.wake.release(); } catch (e) { } P.wake = null; }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && P.playing && !useEL()) wakeOn(); });

  function play() {
    if (!useEL() && !synth) { toast("이 브라우저는 음성 읽기를 지원하지 않습니다."); return; }
    if (!P.segs.length) return;
    if (P.idx >= P.segs.length) P.idx = 0;
    P.playing = true;
    if (useEL()) {
      // iOS: 사용자 터치 순간에 오디오를 한 번 재생해 둬야 이후 자동 재생이 허용됨
      audio.onended = null; audio.onerror = null;
      audio.src = silenceURL(60); audio.play().catch(() => { });
    } else wakeOn(); // 기본 음성은 화면이 꺼지면 멈추므로 화면 유지
    speakCurrent();
  }
  function pause() {
    P.playing = false; P.token++; clearTimeout(P.timer);
    if (synth) synth.cancel();
    audio.onended = null; audio.onerror = null; audio.pause();
    wakeOff(); updatePlayerUI();
  }
  function renderPlNote() {
    $("#plNote").textContent = useEL()
      ? "ElevenLabs 음성으로 재생합니다. 대부분의 휴대폰에서 화면을 꺼도 계속 재생됩니다."
      : "기본 음성은 휴대폰 화면이 꺼지면 멈출 수 있어 재생 중엔 화면 꺼짐을 막습니다. 설정에서 ElevenLabs를 켜면 더 자연스러운 목소리로 들을 수 있습니다.";
  }
  function jumpTo(i) {
    const was = P.playing;
    pause(); P.idx = Math.max(0, Math.min(i, P.segs.length - 1)); updatePlayerUI();
    if (was) play();
  }
  function termStarts() { const a = []; P.segs.forEach((s, i) => { if (s.kind === "head" || s.kind === "intro" || s.kind === "outro" || (s.kind === "review" && (!P.segs[i - 1] || P.segs[i - 1].term !== s.term))) a.push(i); }); return a; }
  function nextTerm() { const a = termStarts(); const n = a.find(i => i > P.idx); jumpTo(n == null ? P.segs.length - 1 : n); }
  function prevTerm() {
    const a = termStarts(); const cur = a.filter(i => i <= P.idx).pop() || 0;
    const target = (P.idx - cur <= 1) ? (a.filter(i => i < cur).pop() || 0) : cur;
    jumpTo(target);
  }
  function lectureEnded() {
    P.playing = false; wakeOff();
    P.idx = P.segs.length;
    $("#plPlay").textContent = "▶";
    $("#plBar").style.width = "100%";
    $("#lecDone").hidden = false;
    refreshHeader();
  }

  $("#plPlay").addEventListener("click", () => P.playing ? pause() : play());
  $("#plNext").addEventListener("click", nextTerm);
  $("#plPrev").addEventListener("click", prevTerm);
  $("#plRate").addEventListener("input", e => {
    $("#plRateVal").textContent = (+e.target.value).toFixed(2);
    $("#plTotal").textContent = fmt(estSec(P.segs));
    if (useEL() && P.playing && audio.src && !Object.values(silenceMem).includes(audio.src)) audio.playbackRate = +e.target.value;
  });
  $("#plRate").addEventListener("change", e => {
    settings.rate = +e.target.value; saveSettings(); setRateUI(settings.rate);
    if (P.playing && !useEL()) { P.token++; speakCurrent(); }
  });
  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", play);
      navigator.mediaSession.setActionHandler("pause", pause);
      navigator.mediaSession.setActionHandler("nexttrack", nextTerm);
      navigator.mediaSession.setActionHandler("previoustrack", prevTerm);
    } catch (e) { }
  }

  // ---------- 강의 설정 화면 ----------
  $$("#lecMinutes button").forEach(b => {
    b.classList.toggle("active", +b.dataset.m === settings.minutes);
    b.addEventListener("click", () => {
      settings.minutes = +b.dataset.m; saveSettings();
      $$("#lecMinutes button").forEach(x => x.classList.toggle("active", x === b));
      renderLecInfo();
    });
  });
  ["#incUnknown", "#incVague", "#incExam", "#lecCat"].forEach(s => $(s).addEventListener("change", renderLecInfo));
  function lecOpt() {
    return { unknown: $("#incUnknown").checked, vague: $("#incVague").checked, exam: $("#incExam").checked, cat: $("#lecCat").value };
  }
  function renderLecInfo() {
    fillCatSelect($("#lecCat"), "전체 분야");
    const o = lecOpt();
    const n = TERMS.filter(t => ((o.unknown && st(t.id) === "unknown") || (o.vague && st(t.id) === "vague")) && (!o.cat || t.cat === o.cat)).length;
    $("#lecInfo").textContent = n ? `강의에 넣을 수 있는 용어 ${n}개 (몰라요 먼저, 덜 들은 순서)` : "아직 모르는 용어가 없습니다. 진단 탭에서 먼저 용어를 판정하세요.";
    $("#lecBuild").disabled = !n;
    refreshHeader();
  }
  $("#lecBuild").addEventListener("click", () => {
    pause();
    const L = buildLecture(settings.minutes, lecOpt());
    if (!L) { toast("강의에 넣을 용어가 없습니다."); return; }
    P.segs = L.segs; P.used = L.used; P.idx = 0;
    $("#player").hidden = false; $("#lecDone").hidden = true;
    elFailed = false; renderPlNote();
    renderPlaylist(); updatePlayerUI();
    toast(`용어 ${L.used.length}개, 약 ${Math.round(L.total / 60)}분 강의를 만들었습니다.`);
    if (useEL()) {
      const texts = Array.from(new Set(L.segs.map(s => s.text).filter(Boolean)));
      Promise.all(texts.map(t => idbHas(cacheKey(t)).catch(() => false).then(h => h ? 0 : t.length))).then(a => {
        const n = a.reduce((x, y) => x + y, 0);
        $("#lecInfo").textContent = n ? `이번 강의 ElevenLabs 사용 예상 약 ${n.toLocaleString()}자 (이미 저장된 문장 제외)` : "이번 강의는 모두 저장된 음성이라 크레딧이 들지 않습니다.";
      });
    }
    $("#player").scrollIntoView({ behavior: "smooth", block: "start" });
    play(); // 버튼 클릭(사용자 동작) 안에서 바로 시작해야 iOS에서 재생됨
  });
  $("#lecRediag").addEventListener("click", () => {
    const list = P.used.slice();
    showView("diag");
    startDiag(list);
  });

  // =====================================================
  // 용어집
  // =====================================================
  let openId = null;
  function renderGlossary() {
    fillCatSelect($("#gCat"), "전체 분야");
    $("#catList").innerHTML = categories().map(c => `<option value="${esc(c)}">`).join("");
    const q = $("#gSearch").value.trim().toLowerCase().replace(/\s+/g, "");
    const cat = $("#gCat").value, sf = $("#gStatus").value;
    const list = TERMS.filter(t => (!cat || t.cat === cat) && (!sf || st(t.id) === sf) &&
      (!q || [t.term, t.def].concat(t.aliases || []).join(" ").toLowerCase().replace(/\s+/g, "").includes(q)));
    $("#gCount").textContent = `${list.length}개 용어`;
    $("#gList").innerHTML = list.map(t => {
      const s = st(t.id);
      const open = openId === t.id;
      return `<div class="gitem" data-id="${esc(t.id)}">
        <button class="ghead"><span class="gname">${esc(t.term)}${t.custom ? " ✎" : ""}</span><span class="gcat">${esc(t.cat || "")}</span><span class="pill ${s}">${LABEL[s]}</span></button>
        ${open ? `<div class="gbody">
          ${t.aliases && t.aliases.length ? `<p class="muted small">${esc(t.aliases.join(" · "))}</p>` : ""}
          <h4>정의</h4><p>${esc(t.def)}</p>
          ${t.body ? `<h4>설명</h4><p>${esc(t.body)}</p>` : ""}
          ${t.points && t.points.length ? `<h4>핵심 포인트</h4><ul>${t.points.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
          ${t.exam ? `<h4>출제 포인트</h4><p>${esc(t.exam)}</p>` : ""}
          <div class="gactions">
            <button class="btn sm bad ${s === "unknown" ? "sel" : ""}" data-act="unknown">몰라요</button>
            <button class="btn sm mid ${s === "vague" ? "sel" : ""}" data-act="vague">애매해요</button>
            <button class="btn sm good ${s === "know" ? "sel" : ""}" data-act="know">알아요</button>
            <button class="btn sm" data-act="listen">▶ 이 용어 듣기</button>
            ${t.custom ? `<button class="btn sm" data-act="edit">수정</button><button class="btn sm danger" data-act="del">삭제</button>` : ""}
          </div></div>` : ""}
      </div>`;
    }).join("") || `<p class="muted center">조건에 맞는 용어가 없습니다.</p>`;
    refreshHeader();
  }
  $("#gList").addEventListener("click", e => {
    const item = e.target.closest(".gitem"); if (!item) return;
    const id = item.dataset.id, t = byId[id];
    if (e.target.closest(".ghead")) { openId = openId === id ? null : id; renderGlossary(); return; }
    const act = e.target.closest("[data-act]"); if (!act) return;
    const a = act.dataset.act;
    if (["unknown", "vague", "know"].includes(a)) { setStatus(id, a); renderGlossary(); toast(`${t.term}: ${LABEL[a]}`); }
    if (a === "listen") {
      pause();
      P.segs = [].concat(termSegments(t, 0, { exam: true }));
      P.segs[0] = Object.assign({}, P.segs[0], { text: spoken(t.term + ".") });
      P.used = [t]; P.idx = 0;
      elFailed = false; renderPlNote();
      showView("listen");
      $("#player").hidden = false; $("#lecDone").hidden = true;
      renderPlaylist(); updatePlayerUI(); play();
    }
    if (a === "edit") openForm(t);
    if (a === "del" && confirm(`'${t.term}' 용어를 삭제할까요?`)) {
      custom = custom.filter(c => c.id !== id); save(KEY.custom, custom);
      delete status[id]; save(KEY.status, status);
      rebuildTerms(); renderGlossary(); toast("삭제했습니다.");
    }
  });
  ["#gSearch", "#gCat", "#gStatus"].forEach(s => $(s).addEventListener("input", renderGlossary));

  function openForm(t) {
    $("#gAddForm").hidden = false;
    $("#fId").value = t ? t.id : "";
    $("#fTerm").value = t ? t.term : "";
    $("#fAlias").value = t ? (t.aliases || []).join(", ") : "";
    $("#fCat").value = t ? t.cat : "";
    $("#fDef").value = t ? t.def : "";
    $("#fBody").value = t ? (t.body || "") : "";
    $("#fPoints").value = t ? (t.points || []).join("\n") : "";
    $("#gAddForm").scrollIntoView({ behavior: "smooth", block: "center" });
    $("#fTerm").focus();
  }
  $("#gAddToggle").addEventListener("click", () => $("#gAddForm").hidden ? openForm(null) : ($("#gAddForm").hidden = true));
  $("#gAddCancel").addEventListener("click", () => { $("#gAddForm").hidden = true; });
  $("#gAddForm").addEventListener("submit", e => {
    e.preventDefault();
    const id = $("#fId").value || "u-" + Date.now().toString(36);
    const item = {
      id, cat: $("#fCat").value.trim() || "내 용어", term: $("#fTerm").value.trim(),
      aliases: $("#fAlias").value.split(",").map(s => s.trim()).filter(Boolean),
      def: $("#fDef").value.trim(), body: $("#fBody").value.trim(),
      points: $("#fPoints").value.split("\n").map(s => s.trim()).filter(Boolean), exam: ""
    };
    const i = custom.findIndex(c => c.id === id);
    if (i >= 0) custom[i] = item; else { custom.push(item); setStatus(id, "unknown"); }
    save(KEY.custom, custom); rebuildTerms();
    $("#gAddForm").hidden = true; openId = id; renderGlossary();
    toast(i >= 0 ? "수정했습니다." : "추가했습니다. (몰라요로 표시됨)");
  });

  // =====================================================
  // 설정
  // =====================================================
  $("#sVoice").addEventListener("change", e => { settings.voiceURI = e.target.value; saveSettings(); });
  function setRateUI(r) {
    $("#sRate").value = r; $("#sRateVal").textContent = (+r).toFixed(2);
    $("#plRate").value = r; $("#plRateVal").textContent = (+r).toFixed(2);
  }
  setRateUI(settings.rate);
  $("#sRate").addEventListener("input", e => { settings.rate = +e.target.value; saveSettings(); setRateUI(settings.rate); });
  $("#sTest").addEventListener("click", () => {
    if (!synth) return toast("이 브라우저는 음성 읽기를 지원하지 않습니다.");
    pause();
    const u = new SpeechSynthesisUtterance("캐비테이션이란, 유압 회로 안의 압력이 낮아져 기포가 생기고, 그 기포가 터지면서 소음과 침식을 일으키는 현상입니다.");
    u.lang = "ko-KR"; const v = currentVoice(); if (v) u.voice = v; u.rate = settings.rate;
    synth.cancel(); synth.speak(u);
  });
  $("#sExport").addEventListener("click", () => {
    const data = { app: "cet-audio", v: 1, exported: new Date().toISOString(), status, custom, settings };
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `기술사-학습기록-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $("#sImport").addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== "cet-audio") throw new Error();
      if (!confirm("가져온 기록으로 이 기기의 기록을 바꿀까요?")) return;
      status = d.status || {}; custom = d.custom || [];
      save(KEY.status, status); save(KEY.custom, custom);
      rebuildTerms(); refreshHeader(); toast("기록을 가져왔습니다.");
    } catch (err) { toast("올바른 기록 파일이 아닙니다."); }
    e.target.value = "";
  });
  $("#sReset").addEventListener("click", () => {
    if (!confirm("모든 진단 결과(몰라요·애매·알아요)를 지울까요? 내 용어는 남습니다.")) return;
    status = {}; save(KEY.status, status); refreshHeader(); renderDiagSetup(); toast("초기화했습니다.");
  });

  // ---------- ElevenLabs 설정 ----------
  $("#elOn").checked = settings.el;
  $("#elKey").value = elKey();
  $("#elModel").value = settings.elModel;
  $("#elVoice").value = settings.elVoice;
  async function renderElInfo(extra) {
    const c = await idbCount().catch(() => 0);
    const parts = [];
    if (settings.el && !elKey()) parts.push("API 키를 입력하세요.");
    else if (settings.el && !settings.elVoice) parts.push("목소리를 고르세요.");
    else if (useEL()) parts.push("ElevenLabs 음성 사용 중.");
    parts.push(`저장된 음성 ${c}개 문장.`);
    if (extra) parts.push(extra);
    $("#elInfo").textContent = parts.join(" ");
    renderPlNote();
  }
  $("#elOn").addEventListener("change", e => { settings.el = e.target.checked; elFailed = false; saveSettings(); renderElInfo(); renderLecInfo(); });
  $("#elKey").addEventListener("change", e => { localStorage.setItem(EL_KEY, e.target.value.trim()); elFailed = false; renderElInfo(); });
  $("#elModel").addEventListener("change", e => { settings.elModel = e.target.value; saveSettings(); renderElInfo(); });
  $("#elVoice").addEventListener("change", e => { settings.elVoice = e.target.value.trim(); elFailed = false; saveSettings(); renderElInfo(); });
  $("#elVoiceSel").addEventListener("change", e => {
    if (!e.target.value) return;
    settings.elVoice = e.target.value; $("#elVoice").value = e.target.value; elFailed = false; saveSettings(); renderElInfo();
  });
  $("#elLoad").addEventListener("click", async () => {
    localStorage.setItem(EL_KEY, $("#elKey").value.trim());
    if (!elKey()) return toast("API 키를 먼저 입력하세요.");
    try {
      const r = await fetch("https://api.elevenlabs.io/v1/voices", { headers: { "xi-api-key": elKey() } });
      if (!r.ok) throw new Error(r.status === 401 ? "API 키를 확인하세요" : "오류 " + r.status);
      const j = await r.json();
      const vs = (j.voices || []).sort((a, b) => (b.category === "cloned" || b.category === "professional") - (a.category === "cloned" || a.category === "professional"));
      $("#elVoiceSel").innerHTML = `<option value="">— 목소리 선택 (${vs.length}개) —</option>` + vs.map(v => {
        const l = v.labels || {};
        const desc = [l.gender, l.accent || l.language, l.description || l.descriptive, l.use_case].filter(Boolean).join(", ");
        return `<option value="${esc(v.voice_id)}">${esc(v.name)}${desc ? " — " + esc(desc) : ""}</option>`;
      }).join("");
      if (settings.elVoice && vs.some(v => v.voice_id === settings.elVoice)) $("#elVoiceSel").value = settings.elVoice;
      else if (vs.length && !settings.elVoice) { settings.elVoice = vs[0].voice_id; $("#elVoice").value = settings.elVoice; $("#elVoiceSel").value = settings.elVoice; saveSettings(); }
      renderElInfo(await elUsageText());
      toast(`목소리 ${vs.length}개를 불러왔습니다.`);
    } catch (err) { toast("목소리 불러오기 실패: " + err.message); }
  });
  $("#elTest").addEventListener("click", async () => {
    localStorage.setItem(EL_KEY, $("#elKey").value.trim());
    settings.elVoice = $("#elVoice").value.trim(); saveSettings();
    if (!elKey() || !settings.elVoice) return toast("API 키와 목소리를 먼저 정하세요.");
    pause();
    const text = "캐비테이션이란, 유압 회로 안의 압력이 낮아져 기포가 생기고, 그 기포가 터지면서 소음과 침식을 일으키는 현상입니다.";
    audio.src = silenceURL(60); audio.play().catch(() => { });
    try {
      const url = await getAudioURL(text);
      audio.onended = null; audio.src = url; audio.playbackRate = settings.rate; audio.play();
      elFailed = false; renderElInfo(await elUsageText());
    } catch (err) { toast("ElevenLabs 오류: " + err.message); }
  });
  $("#elClear").addEventListener("click", async () => {
    if (!confirm("저장된 ElevenLabs 음성을 모두 지울까요? 다시 들으면 크레딧이 다시 차감됩니다.")) return;
    await idbClear().catch(() => { }); audioMem.clear(); renderElInfo(); toast("지웠습니다.");
  });
  renderElInfo();

  // ---------- 시작 ----------
  renderDiagSetup();
  renderLecInfo();
  if (!BUILTIN.length) toast("용어 데이터를 불러오지 못했습니다.");
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => { });
  }
})();
