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
    voiceURI: "", rate: 1.15, minutes: 15, cps: 7.0, cpsClip: 5.25, hum: "mid"
  }, load(KEY.settings, {}));
  if (!settings.v2) { if (settings.rate === 1) settings.rate = 1.15; settings.v2 = true; } // 기본 속도 조금 빠르게
  if (!settings.v3) { settings.cpsClip = 5.25; settings.v3 = true; } // 녹음 음성의 실제 말 빠르기(글자/초)
  ["el", "elModel", "elVoice", "cpsEL"].forEach(k => delete settings[k]);
  localStorage.removeItem("cet.elkey");
  const saveSettings = () => save(KEY.settings, settings);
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
    if (order === "freq") { shuffle(list); list.sort(byFreq); }
    startDiag(list);
  });

  function showCard() {
    if (di >= dq.length) return finishDiag();
    const t = dq[di];
    $("#fcCat").textContent = `${t.cat || "기타"}  ${stars(t)}  ${kichulLabel(t)}`;
    $("#fcTerm").textContent = t.term;
    $("#fcAlias").textContent = (t.aliases && t.aliases.length) ? t.aliases.join(" · ") : "";
    $("#fcDef").hidden = true;
    document.querySelector(".flash").scrollTop = 0;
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

  const { termSegments, spoken, clipKey } = window.Lecture;
  // 미리 녹음된 고품질 음성 (audio/manifest.js)
  const CLIPS = new Set(((window.AUDIO_CLIPS && window.AUDIO_CLIPS.keys) || "").split(" ").filter(Boolean));
  const clipFor = text => { const k = clipKey(text); return CLIPS.has(k) ? "audio/" + k + ".mp3" : null; };
  const freqOf = t => t.freq || 2;
  const hits = t => (t.rounds || []).length; // 기출 출제 회차 수
  const byFreq = (a, b) => freqOf(b) - freqOf(a) || hits(b) - hits(a);
  const kichulLabel = t => hits(t) ? `기출 ${hits(t)}회` : "기출 없음";
  const stars = t => "★".repeat(freqOf(t)) + "☆".repeat(3 - freqOf(t));

  // 문장마다 어떤 음성으로 읽을지: 미리 녹음된 음성 > 기기 내장 음성
  const segEngine = s => clipFor(s.text) ? "clip" : "tts";
  const cpsOf = e => e === "clip" ? settings.cpsClip : settings.cps;
  const estSec = seg => seg.reduce((a, s) => a + s.text.replace(/\s/g, "").length / (cpsOf(segEngine(s)) * currentRate()) + s.pause / 1000, 0);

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
  const warmed = new Set();
  function prefetch() {
    for (let j = P.idx + 1; j <= P.idx + 4 && j < P.segs.length; j++) {
      const s = P.segs[j], e = segEngine(s);
      if (e === "clip") { const u = clipFor(s.text); if (!warmed.has(u)) { warmed.add(u); fetch(u).catch(() => warmed.delete(u)); } }
    }
  }
  const currentRate = () => parseFloat($("#plRate").value) || settings.rate || 1;

  // ---------- 이어 붙인 강의 음성 ----------
  // 문장마다 파일을 바꿔 틀면 화면이 꺼졌을 때 다음 파일 재생이 막히고,
  // 블루투스·차량 오디오는 파일이 바뀔 때마다 소리가 끊겼다가 페이드인된다.
  // 그래서 강의 전체(문장 + 쉬는 시간 무음)를 MP3 프레임 단위로 이어 붙여 파일 하나로 재생한다.
  const clipCache = new Map();
  // 쉬는 구간에 까는 배경음 크기 (프레임 gain). 완전한 무음이면 차량 오디오가 출력을 껐다 켜며 첫 음절이 잘림
  const HUM = { off: 0, low: 163, mid: 168, high: 173 }; // 약 -56 / -48 / -40 dB
  async function loadClip(u) {
    const r = await fetch(u);
    if (!r.ok) throw new Error("음성 파일을 못 받았습니다");
    const bytes = new Uint8Array(await r.arrayBuffer()), n = Math.floor(bytes.length / 144);
    let quiet = null; // 녹음 안의 조용한 프레임. 분석을 못 하는 기기에서는 완전 무음 프레임만 채움
    try {
      const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const d = await new AC(1, 1, 24000).decodeAudioData(bytes.slice().buffer);
      quiet = window.Mp3Join.quietMask(n, d.getChannelData(0));
    } catch (e) { }
    return { bytes, quiet, dur: n * window.Mp3Join.FDUR };
  }
  async function buildTrack(segs, onProg) {
    const urls = [...new Set(segs.map(s => clipFor(s.text)))];
    let next = 0, done = 0;
    const worker = async () => {
      while (next < urls.length) {
        const u = urls[next++];
        if (!clipCache.has(u)) clipCache.set(u, await loadClip(u));
        onProg(++done, urls.length);
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
    if (clipCache.size > 1500) [...clipCache.keys()].slice(0, clipCache.size - 1500).forEach(k => { if (!urls.includes(k)) clipCache.delete(k); });
    const items = [{ gap: 1.5 }]; // 차량·블루투스가 켜지며 페이드인되는 시간
    const at = segs.map(s => { const k = items.push(clipCache.get(clipFor(s.text))) - 1; if (s.pause > 0) items.push({ gap: s.pause / 1000 }); return k; });
    items.push({ gap: 1.5 });
    const hum = HUM[settings.hum] == null ? HUM.mid : HUM[settings.hum];
    const J = window.Mp3Join.join(items, hum), starts = at.map(k => J.starts[k]);
    // 실제 녹음 길이로 말 빠르기 보정 → 다음 강의 길이 예상이 정확해짐
    let ch = 0, sec = 0;
    urls.forEach(u => { const c = clipCache.get(u); const seg = segs.find(s => clipFor(s.text) === u); ch += seg.text.replace(/\s/g, "").length; sec += c.dur; });
    if (sec > 30) { const cps = ch / sec; if (cps > 2 && cps < 12) { settings.cpsClip = settings.cpsClip * 0.5 + cps * 0.5; saveSettings(); } }
    return { segs, starts, duration: J.duration, url: URL.createObjectURL(new Blob([J.bytes], { type: "audio/mpeg" })) };
  }

  function buildLecture(minutes, opt) {
    const target = minutes * 60;
    const wanted = [];
    if (opt.unknown) wanted.push("unknown");
    if (opt.vague) wanted.push("vague");
    // 무작위로 섞되, 강의에 덜 나온 용어(들은 횟수 n 이 적은 것)부터
    const heard = t => (status[t.id] && status[t.id].n) || 0;
    const pool = shuffle(TERMS.filter(t => wanted.includes(st(t.id)) && (!opt.cat || t.cat === opt.cat)))
      .sort((a, b) => heard(a) - heard(b));
    if (!pool.length) return null;

    let segs = [];
    const used = [];
    for (const t of pool) {
      if (used.length >= window.Lecture.MAX_TERMS) break;
      const s = termSegments(t, used.length, opt);
      if (used.length && estSec(segs) + estSec(s) > target * 1.05) break;
      segs = segs.concat(s); used.push(t);
      if (estSec(segs) >= target * 0.95) break;
    }
    return { segs, used, total: estSec(segs) };
  }

  // ---------- 플레이어 ----------
  const P = { segs: [], used: [], idx: 0, playing: false, token: 0, timer: null, wake: null, startedAt: 0, marked: new Set(), track: null, pos: null };
  const trackOf = () => (P.track && P.track.segs === P.segs ? P.track : null);

  function renderPlaylist() {
    const list = $("#plList");
    const items = [];
    P.segs.forEach((s, i) => {
      if (s.kind === "head") items.push({ i, label: s.title });
    });
    list.innerHTML = items.map(it => `<li data-i="${it.i}" class="${it.review ? "review" : ""}">${esc(it.label)}</li>`).join("");
    list.querySelectorAll("li").forEach(li => li.addEventListener("click", () => jumpTo(+li.dataset.i)));
  }
  function updatePlayerUI() {
    const s = P.segs[P.idx] || P.segs[P.segs.length - 1];
    if (!s) return;
    $("#plTerm").textContent = s.title || "";
    $("#plCat").textContent = s.cat || "강의";
    $("#plText").textContent = s.text;
    updateProgress();
    const termNo = P.used.findIndex(t => t.id === s.term);
    $("#plIndex").textContent = termNo >= 0 ? `용어 ${termNo + 1} / ${P.used.length}` : "";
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

  function updateProgress() {
    const tr = trackOf(), r = currentRate();
    let done, total;
    if (tr) {
      const cur = P.playing && audio.src === tr.url ? audio.currentTime : (P.pos != null ? P.pos : tr.starts[P.idx] || 0);
      done = cur / r; total = tr.duration / r;
    } else { done = estSec(P.segs.slice(0, P.idx)); total = estSec(P.segs); }
    $("#plElapsed").textContent = fmt(Math.min(done, total));
    $("#plTotal").textContent = fmt(total);
    $("#plBar").style.width = (total ? Math.min(100, done / total * 100) : 0) + "%";
  }
  const allClips = () => P.segs.length && P.segs.every(s => segEngine(s) === "clip");

  // 이어 붙인 파일로 재생
  function playTrack() {
    const my = ++P.token;
    const tr = trackOf();
    updatePlayerUI();
    if (tr) return startTrack(tr, my);
    // iOS: 터치한 순간 같은 오디오 요소로 한 번 재생해 둬야 준비가 끝난 뒤 재생이 허용됨
    audio.onended = null; audio.onerror = null; audio.ontimeupdate = null;
    audio.src = silenceURL(60); audio.play().catch(() => { });
    updatePlayerUI();
    $("#plNote").textContent = "음성 준비 중…";
    buildTrack(P.segs, (d, n) => { if (my === P.token) $("#plNote").textContent = `음성 준비 중… ${Math.round(d / n * 100)}%`; })
      .then(t => {
        if (P.track) URL.revokeObjectURL(P.track.url);
        P.track = t; renderPlNote();
        if (my === P.token && P.playing) startTrack(t, my);
      })
      .catch(() => {
        if (my !== P.token) return;
        renderPlNote(); toast("음성을 받지 못했습니다. 인터넷 연결을 확인하세요.");
        pause();
      });
  }
  // 자리를 옮기거나 다시 틀면 차량 오디오가 새로 켜지므로, 0.9초 앞에서 시작해 첫 음절이 잘리지 않게 함
  function seekTrack(pos) { P.lead = P.idx; audio.currentTime = Math.max(0, pos - 0.9); }
  function startTrack(tr, my) {
    if (P.resumePos != null) { if (P.resumePos >= (tr.starts[P.idx] || 0) && P.resumePos < tr.duration) P.pos = P.resumePos; P.resumePos = null; }
    const at = P.pos != null ? P.pos : tr.starts[P.idx] || 0;
    const go = () => {
      if (my !== P.token) return;
      try { seekTrack(at); P.pos = null; } catch (e) { }
      audio.defaultPlaybackRate = audio.playbackRate = currentRate();
      audio.preservesPitch = true;
      audio.play().catch(() => { if (my === P.token) { pause(); toast("재생 버튼을 한 번 더 눌러 주세요."); } });
    };
    audio.onerror = null;
    audio.onended = () => { if (my === P.token) lectureEnded(); };
    audio.ontimeupdate = () => { if (my === P.token) onTrackTime(tr); };
    if (audio.src === tr.url && audio.readyState >= 1) go();
    else { audio.addEventListener("loadedmetadata", go, { once: true }); audio.src = tr.url; audio.load(); }
  }
  function onTrackTime(tr) {
    if (Date.now() - (P.savedAt || 0) > 5000) saveResume();
    const t = audio.currentTime + 0.05;
    let lo = 0, hi = tr.starts.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (tr.starts[m] <= t) lo = m; else hi = m - 1; }
    if (P.lead != null) { // 앞당겨 시작한 동안에는 옮겨 간 문장을 현재 위치로 표시
      if (lo < P.lead && tr.starts[P.lead] - t < 1) lo = P.lead; else P.lead = null;
    }
    if (lo !== P.idx) {
      P.idx = lo;
      updatePlayerUI();
    } else updateProgress();
    const s = P.segs[P.idx];
    if (s && s.kind === "head" && s.term && !P.marked.has(s.term)) { P.marked.add(s.term); markHeard(s.term); }
    if ("mediaSession" in navigator && navigator.mediaSession.setPositionState && isFinite(tr.duration)) {
      try { navigator.mediaSession.setPositionState({ duration: tr.duration, playbackRate: audio.playbackRate || 1, position: Math.min(audio.currentTime, tr.duration) }); } catch (e) { }
    }
  }

  // ---------- 이어 듣기: 듣던 강의와 위치를 기기에 저장 ----------
  const RESUME = "cet.resume";
  function curPos() {
    const tr = trackOf();
    if (!tr) return null;
    if (P.playing && audio.src === tr.url) return Math.max(tr.starts[P.idx] || 0, audio.currentTime - 1);
    return P.pos != null ? P.pos : tr.starts[P.idx] || 0;
  }
  function saveResume() {
    P.savedAt = Date.now();
    if (!P.segs.length || !P.lec || P.idx >= P.segs.length) return;
    try { localStorage.setItem(RESUME, JSON.stringify({ ...P.lec, idx: P.idx, pos: curPos(), at: Date.now() })); } catch (e) { }
  }
  function clearResume() { localStorage.removeItem(RESUME); $("#resumeCard").hidden = true; }
  function segsFor(lec) {
    const terms = lec.ids.map(id => TERMS.find(t => t.id === id)).filter(Boolean);
    let segs = [];
    terms.forEach((t, i) => { segs = segs.concat(termSegments(t, lec.single ? null : i, lec.opt || {})); });
    return { terms, segs };
  }
  function restoreResume() {
    let r; try { r = JSON.parse(localStorage.getItem(RESUME) || "null"); } catch (e) { }
    if (!r || !r.ids || !r.ids.length) return;
    const { terms, segs } = segsFor(r);
    if (!segs.length || terms.length !== r.ids.length) return clearResume();
    P.segs = segs; P.used = terms; P.lec = { ids: r.ids, opt: r.opt, single: r.single };
    P.idx = Math.min(r.idx || 0, segs.length - 1); P.pos = null; P.resumePos = r.pos; P.marked = new Set(segs.slice(0, P.idx + 1).filter(x => x.kind === "head").map(x => x.term));
    $("#player").hidden = false; $("#lecDone").hidden = true;
    renderPlNote(); renderPlaylist(); updatePlayerUI();
    const s = segs[P.idx], no = terms.findIndex(t => t.id === s.term) + 1;
    $("#resumeInfo").textContent = `${terms.length}개 용어 중 ${no}번째 '${s.title}'부터 · ${new Date(r.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })}`;
    $("#resumeCard").hidden = false;
  }
  $("#resumeBtn").addEventListener("click", () => {
    $("#resumeCard").hidden = true;
    $("#player").scrollIntoView({ behavior: "smooth", block: "start" });
    if (!P.playing) play();
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveResume(); });
  window.addEventListener("pagehide", saveResume);

  function speakCurrent() {
    clearTimeout(P.timer);
    if (!P.playing) return;
    if (P.idx >= P.segs.length) return lectureEnded();
    if (Date.now() - (P.savedAt || 0) > 5000) saveResume();
    const s = P.segs[P.idx];
    updatePlayerUI();
    const my = ++P.token;
    if (s.kind === "head" && s.term && !P.marked.has(s.term)) { P.marked.add(s.term); markHeard(s.term); }
    if (segEngine(s) === "clip") return speakClip(s, my);
    speakBrowser(s, my);
  }
  function afterSegment(s) { P.idx++; }
  function speakClip(s, my) {
    const url = clipFor(s.text);
    if (my !== P.token || !P.playing) return;
    prefetch();
    audio.onended = () => {
      if (my !== P.token) return;
      if (isFinite(audio.duration) && audio.duration > 0) calibrateClip(s.text, audio.duration);
      afterSegment(s);
      if (s.pause > 0) {
        audio.onended = () => { if (my === P.token) speakCurrent(); };
        audio.src = silenceURL(s.pause); audio.playbackRate = 1;
        audio.play().catch(() => speakCurrent());
      } else speakCurrent();
    };
    audio.onerror = () => { if (my !== P.token) return; speakBrowser(s, my); }; // 파일이 없으면 기기 음성으로
    audio.src = url;
    audio.playbackRate = currentRate();
    audio.preservesPitch = true;
    audio.play().catch(() => { if (my === P.token) { pause(); toast("재생 버튼을 한 번 더 눌러 주세요."); } });
  }
  function calibrateClip(text, durAtRate1) {
    const chars = text.replace(/\s/g, "").length;
    if (chars < 25 || durAtRate1 < 2) return;
    const cps = chars / durAtRate1;
    if (cps < 2 || cps > 16) return;
    settings.cpsClip = settings.cpsClip * 0.85 + cps * 0.15; saveSettings();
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
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && P.playing && P.segs.some(s => segEngine(s) === "tts")) wakeOn(); });

  function play() {
    if (!P.segs.length) return;
    $("#resumeCard").hidden = true;
    if (P.idx >= P.segs.length) { P.idx = 0; P.pos = null; }
    P.playing = true;
    if (allClips()) return playTrack();
    // iOS: 사용자 터치 순간에 오디오를 한 번 재생해 둬야 이후 자동 재생이 허용됨
    audio.onended = null; audio.onerror = null;
    audio.src = silenceURL(60); audio.play().catch(() => { });
    // 기기 내장 음성은 화면이 꺼지면 멈추므로 화면 유지
    if (P.segs.some(s => segEngine(s) === "tts")) wakeOn();
    speakCurrent();
  }
  function pause() {
    const tr = trackOf();
    if (tr && P.playing && audio.src === tr.url) P.pos = Math.max(tr.starts[P.idx] || 0, audio.currentTime);
    audio.ontimeupdate = null;
    P.playing = false; P.token++; clearTimeout(P.timer);
    saveResume();
    if (synth) synth.cancel();
    audio.onended = null; audio.onerror = null; audio.pause();
    wakeOff(); updatePlayerUI();
  }
  function renderPlNote() {
    const tts = P.segs.filter(s => segEngine(s) === "tts").length;
    $("#plNote").textContent = !tts ? "강의 전체를 끊김 없는 녹음 음성 하나로 재생합니다. 화면을 꺼도 계속 재생되고, 블루투스·차량에서도 문장마다 끊기지 않습니다."
        : CLIPS.size ? "녹음이 없는 문장(내 용어 등)은 기기 내장 음성으로 읽습니다. 이때는 화면 꺼짐을 막습니다."
          : "기기 내장 음성으로 읽습니다. 화면이 꺼지면 멈출 수 있어 화면 꺼짐을 막습니다.";
  }
  function jumpTo(i) {
    i = Math.max(0, Math.min(i, P.segs.length - 1));
    P.resumePos = null;
    const tr = trackOf();
    if (tr) {
      P.idx = i; P.pos = tr.starts[i];
      if (P.playing && audio.src === tr.url) { seekTrack(P.pos); P.pos = null; }
      updatePlayerUI(); return;
    }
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
    P.idx = P.segs.length; P.pos = null; audio.ontimeupdate = null;
    clearResume();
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
    updateProgress();
    if (P.playing && audio.src && !Object.values(silenceMem).includes(audio.src)) audio.playbackRate = +e.target.value;
  });
  $("#plRate").addEventListener("change", e => {
    settings.rate = +e.target.value; saveSettings(); setRateUI(settings.rate);
    if (P.playing && segEngine(P.segs[P.idx] || { text: "" }) === "tts") { P.token++; speakCurrent(); }
  });
  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", play);
      navigator.mediaSession.setActionHandler("pause", pause);
      navigator.mediaSession.setActionHandler("nexttrack", nextTerm);
      navigator.mediaSession.setActionHandler("previoustrack", prevTerm);
      const seekBy = d => { const tr = trackOf(); if (tr && audio.src === tr.url) audio.currentTime = Math.max(0, Math.min(tr.duration, audio.currentTime + d)); };
      navigator.mediaSession.setActionHandler("seekbackward", e => seekBy(-((e && e.seekOffset) || 10)));
      navigator.mediaSession.setActionHandler("seekforward", e => seekBy((e && e.seekOffset) || 10));
      navigator.mediaSession.setActionHandler("seekto", e => { const tr = trackOf(); if (tr && audio.src === tr.url && e && isFinite(e.seekTime)) audio.currentTime = e.seekTime; });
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
    $("#lecInfo").textContent = n ? `강의에 넣을 수 있는 용어 ${n}개 (무작위, 아직 안 들은 용어 먼저)` : "아직 모르는 용어가 없습니다. 진단 탭에서 먼저 용어를 판정하세요.";
    $("#lecBuild").disabled = !n;
    refreshHeader();
  }
  $("#lecBuild").addEventListener("click", () => {
    pause();
    const L = buildLecture(settings.minutes, lecOpt());
    if (!L) { toast("강의에 넣을 용어가 없습니다."); return; }
    P.segs = L.segs; P.used = L.used; P.idx = 0; P.pos = null; P.resumePos = null; P.marked = new Set();
    P.lec = { ids: L.used.map(t => t.id), opt: lecOpt() };
    $("#player").hidden = false; $("#lecDone").hidden = true;
    renderPlNote();
    renderPlaylist(); updatePlayerUI();
    toast(L.total < settings.minutes * 60 * 0.8
      ? `모르는 용어가 ${L.used.length}개뿐이라 약 ${Math.round(L.total / 60)}분 강의입니다. 진단에서 더 판정해 보세요.`
      : `용어 ${L.used.length}개, 약 ${Math.round(L.total / 60)}분 강의를 만들었습니다.`);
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
    if ($("#gSort").value === "freq") list.sort(byFreq);
    const K = window.KICHUL;
    $("#gCount").textContent = `${list.length}개 용어 · ★★★ 3회차 이상 출제, ★★ 1~2회차, ★ 미출제` + (K ? ` (기출 ${K.rounds.length}개 회차 ${K.total}문항 기준)` : "");
    $("#gList").innerHTML = list.map(t => {
      const s = st(t.id);
      const open = openId === t.id;
      return `<div class="gitem" data-id="${esc(t.id)}">
        <button class="ghead"><span class="gname">${esc(t.term)}${t.custom ? " ✎" : ""}</span><span class="gcat">${esc(t.cat || "")} <span class="stars">${stars(t)}</span> ${hits(t) ? hits(t) + "회" : ""}</span><span class="pill ${s}">${LABEL[s]}</span></button>
        ${open ? `<div class="gbody">
          ${t.aliases && t.aliases.length ? `<p class="muted small">${esc(t.aliases.join(" · "))}</p>` : ""}
          <h4>정의</h4><p>${esc(t.def)}</p>
          ${t.body ? `<h4>설명</h4><p>${esc(t.body)}</p>` : ""}
          ${t.points && t.points.length ? `<h4>핵심 포인트</h4><ul>${t.points.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
          ${t.exam ? `<h4>출제 포인트</h4><p>${esc(t.exam)}</p>` : ""}
          ${(t.kichul || []).length ? `<h4>실제 기출 (${t.kichul.length}문항)</h4><ul class="kq">${t.kichul.map(q => `<li><b>${q[0]}회 ${q[1]}교시</b> ${esc(q[2])}</li>`).join("")}</ul>` : ""}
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
  // 목록을 다시 그려도 누른 용어가 화면의 같은 자리에 있게 함 (위쪽 용어가 접혀서 밀려 올라가지 않도록)
  function keepInPlace(id, render) {
    const sel = `.gitem[data-id="${CSS.escape(id)}"]`;
    const before = document.querySelector(sel);
    const top = before ? before.getBoundingClientRect().top : null;
    render();
    const after = document.querySelector(sel);
    if (!after || top == null) return;
    window.scrollBy(0, after.getBoundingClientRect().top - top);
    const r = after.getBoundingClientRect(), head = document.querySelector("header"), hh = head ? head.getBoundingClientRect().bottom : 0;
    if (r.top < hh) window.scrollBy(0, r.top - hh - 8); // 머리글에 가려지면 살짝 내림
  }
  $("#gList").addEventListener("click", e => {
    const item = e.target.closest(".gitem"); if (!item) return;
    const id = item.dataset.id, t = byId[id];
    if (e.target.closest(".ghead")) { openId = openId === id ? null : id; keepInPlace(id, renderGlossary); return; }
    const act = e.target.closest("[data-act]"); if (!act) return;
    const a = act.dataset.act;
    if (["unknown", "vague", "know"].includes(a)) { setStatus(id, a); keepInPlace(id, renderGlossary); toast(`${t.term}: ${LABEL[a]}`); }
    if (a === "listen") {
      pause();
      P.segs = termSegments(t, null, { exam: true });
      P.used = [t]; P.idx = 0; P.pos = null; P.resumePos = null; P.marked = new Set();
      P.lec = { ids: [t.id], opt: { exam: true }, single: true };
      renderPlNote();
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
  ["#gSearch", "#gCat", "#gStatus", "#gSort"].forEach(s => $(s).addEventListener("input", renderGlossary));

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
  $("#sHum").value = HUM[settings.hum] == null ? "mid" : settings.hum;
  $("#sHum").addEventListener("change", e => {
    settings.hum = e.target.value; saveSettings();
    const was = P.playing, tr = trackOf();
    if (was) pause();
    if (tr) { const pos = P.pos; URL.revokeObjectURL(tr.url); P.track = null; P.pos = pos; } // 같은 위치에서 새 배경음으로 다시 만듦
    if (was) play();
  });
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

  // ---------- 시작 ----------
  renderDiagSetup();
  renderLecInfo();
  restoreResume();
  if (!BUILTIN.length) toast("용어 데이터를 불러오지 못했습니다.");
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    // 새 버전이 배포되면 바로 받아서 한 번 새로고침
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadController || reloaded || P.playing) return;
      reloaded = true; location.reload();
    });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(reg => {
      reg.update().catch(() => { });
      document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") reg.update().catch(() => { }); });
    }).catch(() => { });
  }
})();
