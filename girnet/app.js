"use strict";
/* GIRNet project page: listening lab with live spectrogram, spectrogram comparison, bleed-matrix explorer. */
const D = window.GIRNET_DATA;
const MUSDB = ["vocals", "drums", "bass", "other"], CARN = ["vocals", "violin", "mridangam", "ghatam"];
const SHORT = {input: "Input", girnet: "GIRNet", attention: "Attention", htdemucs: "HTDemucs", reference: "Reference"};
const LONG = {input: "Contaminated input", girnet: "GIRNet", attention: "Attention", htdemucs: "HTDemucs", reference: "Clean reference"};
const cap = s => s[0].toUpperCase() + s.slice(1);
const f2 = x => x.toFixed(2);
const minus = s => String(s).replace(/-/g, "−");
const $ = s => document.querySelector(s);

const EX = {
  musdbA: {kicker: "MUSDB18-HQ · Example 1", title: "Motor Tapes – Shore", sub: "T60 0.8 s · random path levels",
    base: "assets/audio/heterogeneous", mics: MUSDB, vars: ["input", "girnet", "attention", "htdemucs", "reference"], data: D.musdbA,
    note: `Test mixture ${D.musdbA.index} of 4,500 · 5 s · T60 0.8 s · each of the 12 path levels drawn independently from −40 to 0 dB. Mean SI-SDRi over the four microphones: GIRNet ${f2(D.musdbA.mean.girnet)} dB, Attention ${f2(D.musdbA.mean.attention)} dB, HTDemucs ${f2(D.musdbA.mean.htdemucs)} dB (test-set means 6.32, 6.38, 7.13 dB).`},
  musdbB: {kicker: "MUSDB18-HQ · Example 2", title: "Motor Tapes – Shore", sub: "T60 0.4 s · best GIRNet SI-SDRi",
    base: "assets/audio/best_sisdri", mics: MUSDB, vars: ["input", "girnet", "attention", "htdemucs", "reference"], data: D.musdbB,
    note: `Test mixture ${D.musdbB.index}: the highest mean GIRNet SI-SDRi of the 4,500 test mixtures (same song as Example 1, different excerpt, T60 0.4 s). Mean SI-SDRi: GIRNet ${f2(D.musdbB.mean.girnet)} dB, Attention ${f2(D.musdbB.mean.attention)} dB, HTDemucs ${f2(D.musdbB.mean.htdemucs)} dB.`},
  saraga1: {kicker: "Saraga · Live concert 1", title: "Nera Nammiti", sub: "A. V. K. Rajasimhan · no reference",
    base: "assets/audio/saraga/concert1", mics: CARN, vars: ["input", "girnet"],
    note: "A. V. K. Rajasimhan, “Nera Nammiti” (Arkay) · real close microphones and real bleed · no isolated reference exists · GIRNet output is the mean of the six fine-tuned Sanidha models."},
  saraga2: {kicker: "Saraga · Live concert 2", title: "Brova Barama", sub: "Akkarai Sisters · no reference",
    base: "assets/audio/saraga/concert2", mics: CARN, vars: ["input", "girnet"],
    note: "Akkarai Sisters, “Brova Barama” (Arkay) · real close microphones and real bleed · no isolated reference exists · GIRNet output is the mean of the six fine-tuned Sanidha models."}
};
const url = (ex, mic, v) => `${EX[ex].base}/${mic}_${v}.wav`;

/* ---------- colormap (ivory → sepia → crimson-black), shared by spectrograms and matrices ---------- */
const STOPS = [[0, [247, 243, 234]], [.22, [234, 222, 200]], [.45, [204, 166, 122]], [.66, [156, 90, 60]], [.84, [100, 28, 36]], [1, [30, 12, 14]]];
const makeLUT = stops => {
  const t = new Uint8ClampedArray(256 * 3);
  for (let k = 0; k < 256; k++) {
    const x = k / 255; let s = 0; while (s < stops.length - 2 && x > stops[s + 1][0]) s++;
    const [x0, c0] = stops[s], [x1, c1] = stops[s + 1], u = (x - x0) / (x1 - x0);
    for (let c = 0; c < 3; c++) t[k * 3 + c] = c0[c] + (c1[c] - c0[c]) * u;
  }
  return t;
};
const LUT = makeLUT(STOPS);
// spectrograms: magma (perceptually uniform, dark = quiet)
const SPEC_STOPS = [[0, [0, 0, 4]], [.13, [28, 16, 68]], [.25, [79, 18, 123]], [.38, [129, 37, 129]], [.5, [181, 54, 122]], [.63, [229, 80, 100]], [.75, [251, 135, 97]], [.88, [254, 194, 135]], [1, [252, 253, 191]]];
const SLUT = makeLUT(SPEC_STOPS);
const lutColor = t => { const k = Math.round(255 * Math.max(0, Math.min(1, t))) * 3; return `rgb(${LUT[k]},${LUT[k + 1]},${LUT[k + 2]})`; };
const gradientCSS = (stops = STOPS) => `linear-gradient(90deg,${stops.map(([x, c]) => `rgb(${c.join(",")}) ${x * 100}%`).join(",")})`;

/* ---------- spectrogram engine ---------- */
const N = 2048, HOP = 256, ROWS = 220, FMIN = 40, FMAX = 16000, DB_LO = -90, DB_HI = -20;
const WIN = Float32Array.from({length: N}, (_, n) => 0.5 - 0.5 * Math.cos(2 * Math.PI * n / N));
const REV = (() => { const r = new Uint32Array(N), b = Math.log2(N); for (let i = 0; i < N; i++) { let x = i, y = 0; for (let k = 0; k < b; k++) { y = (y << 1) | (x & 1); x >>= 1; } r[i] = y; } return r; })();
const COS = Float32Array.from({length: N / 2}, (_, k) => Math.cos(-2 * Math.PI * k / N));
const SIN = Float32Array.from({length: N / 2}, (_, k) => Math.sin(-2 * Math.PI * k / N));
function fft(re, im) {
  for (let i = 0; i < N; i++) { const j = REV[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1, step = N / size;
    for (let s = 0; s < N; s += size) for (let k = 0; k < half; k++) {
      const wr = COS[k * step], wi = SIN[k * step], a = s + k, b = a + half;
      const tr = re[b] * wr - im[b] * wi, ti = re[b] * wi + im[b] * wr;
      re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
    }
  }
}
const yOfFreq = f => 1 - Math.log(f / FMIN) / Math.log(FMAX / FMIN);   // 0 = top
let decodeCtx = null;
const specCache = new Map();
function spectrogram(src) {
  if (specCache.has(src)) return specCache.get(src);
  const p = fetch(src).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(buf => {
    decodeCtx = decodeCtx || new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
    return new Promise((res, rej) => decodeCtx.decodeAudioData(buf, res, rej));
  }).then(audio => {
    const x = audio.getChannelData(0), sr = audio.sampleRate, frames = Math.max(1, Math.floor((x.length - N) / HOP) + 1), df = sr / N;
    const re = new Float32Array(N), im = new Float32Array(N), pw = new Float32Array(N / 2 + 1);
    const img = new ImageData(frames, ROWS), ref = (N / 4) ** 2;
    const bands = [];
    for (let r = 0; r < ROWS; r++) {                      // r = 0 is the top row (FMAX)
      const lo = FMIN * (FMAX / FMIN) ** ((ROWS - 1 - r) / ROWS), hi = FMIN * (FMAX / FMIN) ** ((ROWS - r) / ROWS);
      bands.push([lo / df, hi / df]);
    }
    for (let t = 0; t < frames; t++) {
      const o = t * HOP;
      for (let n = 0; n < N; n++) { re[n] = (x[o + n] || 0) * WIN[n]; im[n] = 0; }
      fft(re, im);
      for (let k = 0; k <= N / 2; k++) pw[k] = re[k] * re[k] + im[k] * im[k];
      for (let r = 0; r < ROWS; r++) {
        const [b0, b1] = bands[r]; let p;
        if (b1 - b0 < 1) { const c = (b0 + b1) / 2, k = Math.floor(c), u = c - k; p = pw[k] * (1 - u) + pw[Math.min(k + 1, N / 2)] * u; }
        else { let s = 0, m = 0; for (let k = Math.ceil(b0); k <= Math.min(Math.floor(b1), N / 2); k++) { s += pw[k]; m++; } p = m ? s / m : 0; }
        const db = 10 * Math.log10(p / ref + 1e-14), q = Math.round(255 * Math.max(0, Math.min(1, (db - DB_LO) / (DB_HI - DB_LO)))) * 3;
        const i = (r * frames + t) * 4; img.data[i] = SLUT[q]; img.data[i + 1] = SLUT[q + 1]; img.data[i + 2] = SLUT[q + 2]; img.data[i + 3] = 255;
      }
    }
    const c = document.createElement("canvas"); c.width = frames; c.height = ROWS; c.getContext("2d").putImageData(img, 0, 0);
    return {canvas: c, duration: x.length / sr};
  });
  p.catch(() => specCache.delete(src));
  specCache.set(src, p);
  return p;
}
function fitCanvas(cv) {
  const r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  return [w, h, dpr];
}
function drawSpec(cv, spec, frac, {dim = false, line = true} = {}) {
  const [w, h, dpr] = fitCanvas(cv), g = cv.getContext("2d");
  g.fillStyle = "#f7f3ea"; g.fillRect(0, 0, w, h);
  if (!spec) return;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(spec.canvas, 0, 0, w, h);
  g.strokeStyle = "rgba(255,255,255,.10)"; g.lineWidth = 1;
  for (const f of [100, 1000, 10000]) { const y = Math.round(yOfFreq(f) * h) + .5; g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  if (frac == null) return;
  const x = Math.round(frac * w);
  if (dim) { g.fillStyle = "rgba(0,0,4,.5)"; g.fillRect(x, 0, w - x, h); }
  if (line) { g.fillStyle = "#ffffff"; g.fillRect(x - Math.round(dpr), 0, Math.max(2, Math.round(1.5 * dpr)), h); }
}
function freqAxis(el) {
  el.innerHTML = [[100, "100"], [300, "300"], [1000, "1k"], [3000, "3k"], [10000, "10k Hz"]]
    .map(([f, l]) => `<span style="top:${(yOfFreq(f) * 100).toFixed(2)}%">${l}</span>`).join("");
}
const fmtT = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
const ICON_PLAY = '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M4 2.5v11l9.5-5.5z"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M3.5 2.5h3.2v11H3.5zM9.3 2.5h3.2v11H9.3z"/></svg>';

/* ---------- audio elements ---------- */
const mainAudio = new Audio(), cmpAudio = new Audio();
mainAudio.preload = cmpAudio.preload = "auto";
[mainAudio, cmpAudio].forEach(a => a.addEventListener("play", () => { (a === mainAudio ? cmpAudio : mainAudio).pause(); loop(); }));
function swapSource(audio, src, t, play) {
  if (audio.getAttribute("src") === src) { if (t != null) audio.currentTime = t; if (play) audio.play().catch(() => {}); return; }
  audio.src = src;
  audio.addEventListener("loadedmetadata", () => { if (t != null) audio.currentTime = Math.min(t, Math.max(0, audio.duration - .05)); if (play) audio.play().catch(() => {}); }, {once: true});
  audio.load();
}
const progress = a => (a.duration && isFinite(a.duration)) ? a.currentTime / a.duration : 0;
let raf = 0;
function loop() { if (raf) return; const step = () => { drawMain(); drawCmp(); raf = (!mainAudio.paused || !cmpAudio.paused) ? requestAnimationFrame(step) : 0; }; raf = requestAnimationFrame(step); }
[mainAudio, cmpAudio].forEach(a => ["pause", "seeked", "ended", "loadedmetadata"].forEach(e => a.addEventListener(e, () => { drawMain(); drawCmp(); syncButtons(); })));
["play", "pause", "ended"].forEach(e => { mainAudio.addEventListener(e, syncButtons); cmpAudio.addEventListener(e, syncButtons); });
function seekable(el, audio, onSeek) {
  let down = false;
  const go = e => { const r = el.getBoundingClientRect(), f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); onSeek(f); };
  el.addEventListener("pointerdown", e => { down = true; el.setPointerCapture(e.pointerId); go(e); });
  el.addEventListener("pointermove", e => { if (down) go(e); });
  el.addEventListener("pointerup", () => { down = false; });
}

/* ---------- 01 listening lab ---------- */
const L = {ex: "musdbA", mic: "vocals", v: "input", spec: null};
function renderPicker() {
  $("#example-picker").innerHTML = Object.entries(EX).map(([k, e]) =>
    `<button role="tab" aria-selected="${k === L.ex}" class="${k === L.ex ? "on" : ""}" data-ex="${k}"><small>${e.kicker}</small><strong>${e.title}</strong><span>${e.sub}</span></button>`).join("");
  document.querySelectorAll("#example-picker button").forEach(b => b.onclick = () => setListen({ex: b.dataset.ex}));
}
function renderListenControls() {
  const e = EX[L.ex];
  $("#mic-seg").innerHTML = e.mics.map(m => `<button class="${m === L.mic ? "on" : ""}" data-mic="${m}">${cap(m)}</button>`).join("");
  $("#var-seg").innerHTML = e.vars.map((v, k) => `<button class="${v === L.v ? "on" : ""}" data-v="${v}">${SHORT[v]}<span class="k">${k + 1}</span></button>`).join("");
  document.querySelectorAll("#mic-seg button").forEach(b => b.onclick = () => setListen({mic: b.dataset.mic}));
  document.querySelectorAll("#var-seg button").forEach(b => b.onclick = () => setListen({v: b.dataset.v}));
  $("#now-label").textContent = `${cap(L.mic)} microphone · ${LONG[L.v]}`;
  $("#example-note").textContent = e.note;
  if (e.data) {
    const s = e.data.sisdri[L.mic];
    $("#scorebar").innerHTML = `<span>SI-SDRi on the ${L.mic} microphone:</span>` + ["girnet", "attention", "htdemucs"]
      .map(m => `<span class="${m === L.v ? "cur" : ""}">${SHORT[m]} <b>${minus(f2(s[m]))} dB</b></span>`).join("");
  } else $("#scorebar").innerHTML = "<span>Live recording: without a clean reference, SI-SDR cannot be computed.</span>";
}
function setListen(ch, opts = {}) {
  const prevEx = L.ex; Object.assign(L, ch); const e = EX[L.ex];
  if (!e.mics.includes(L.mic)) L.mic = e.mics[0];
  if (!e.vars.includes(L.v)) L.v = e.vars[0];
  const keep = prevEx === L.ex;
  renderPicker(); renderListenControls();
  swapSource(mainAudio, url(L.ex, L.mic, L.v), keep ? mainAudio.currentTime : 0, keep && !mainAudio.paused || opts.play);
  const src = url(L.ex, L.mic, L.v), wrap = $("#main-spec");
  wrap.querySelector(".loading").style.display = specCache.has(src) ? "none" : "grid";
  spectrogram(src).then(s => { if (url(L.ex, L.mic, L.v) === src) { L.spec = s; wrap.querySelector(".loading").style.display = "none"; drawMain(); } })
    .catch(() => { wrap.querySelector(".loading").textContent = "Spectrogram unavailable (serve the page over HTTP)."; });
  e.vars.forEach(v => spectrogram(url(L.ex, L.mic, v)).catch(() => {}));   // prefetch siblings
}
function drawMain() {
  const started = mainAudio.currentTime > 0 || !mainAudio.paused;
  drawSpec($("#main-spec canvas"), L.spec, started ? progress(mainAudio) : null, {dim: true});
  const d = (mainAudio.duration && isFinite(mainAudio.duration)) ? mainAudio.duration : (L.spec ? L.spec.duration : 5);
  $("#main-time").textContent = `${fmtT(mainAudio.currentTime || 0)} / ${fmtT(d)}`;
}
$("#main-play").onclick = () => mainAudio.paused ? mainAudio.play().catch(() => {}) : mainAudio.pause();
$("#loop").onclick = () => { mainAudio.loop = !mainAudio.loop; $("#loop").classList.toggle("on", mainAudio.loop); $("#loop").setAttribute("aria-pressed", mainAudio.loop); };
seekable($("#main-spec"), mainAudio, f => { if (mainAudio.duration) { mainAudio.currentTime = f * mainAudio.duration; drawMain(); } });
freqAxis($("#main-faxis"));
$("#main-taxis").innerHTML = [0, 1, 2, 3, 4, 5].map(t => `<span>${t} s</span>`).join("");

let listenVisible = false;
new IntersectionObserver(es => es.forEach(e => { listenVisible = e.intersectionRatio > .25; }), {threshold: [0, .25, .5]}).observe($("#listen"));
document.addEventListener("keydown", e => {
  if (!listenVisible || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  const ex = EX[L.ex];
  if (e.code === "Space") { e.preventDefault(); $("#main-play").click(); }
  else if (/^Digit[1-5]$/.test(e.code)) { const v = ex.vars[+e.code.slice(5) - 1]; if (v) setListen({v}); }
  else if (e.code === "ArrowRight" || e.code === "ArrowLeft") { const i = ex.mics.indexOf(L.mic), d = e.code === "ArrowRight" ? 1 : -1; setListen({mic: ex.mics[(i + d + 4) % 4]}); e.preventDefault(); }
});

/* ---------- 02 spectrogram comparison ---------- */
const C = {ex: "musdbA", mic: "drums", est: "girnet", active: "input", specs: {}};
function cmpRows() { return ["reference", "input", "est"]; }
function renderCmp() {
  const e = EX[C.ex], hasRef = e.vars.includes("reference");
  if (!e.mics.includes(C.mic)) C.mic = e.mics[0];
  if (!e.vars.includes(C.est)) C.est = "girnet";
  if (C.active === "reference" && !hasRef) C.active = "input";
  const shortName = {musdbA: "MUSDB 1", musdbB: "MUSDB 2", saraga1: "Saraga 1", saraga2: "Saraga 2"};
  $("#cmp-ex").innerHTML = Object.keys(EX).map(k => `<button class="${k === C.ex ? "on" : ""}" data-ex="${k}">${shortName[k]}</button>`).join("");
  $("#cmp-mic").innerHTML = e.mics.map(m => `<button class="${m === C.mic ? "on" : ""}" data-mic="${m}">${cap(m)}</button>`).join("");
  $("#cmp-est").innerHTML = ["girnet", "attention", "htdemucs"].map(m => `<button class="${m === C.est ? "on" : ""}" data-est="${m}" ${e.vars.includes(m) ? "" : "disabled"}>${SHORT[m]}</button>`).join("");
  document.querySelectorAll("#cmp-ex button").forEach(b => b.onclick = () => { C.ex = b.dataset.ex; cmpAudio.pause(); cmpAudio.currentTime = 0; renderCmp(); });
  document.querySelectorAll("#cmp-mic button").forEach(b => b.onclick = () => { C.mic = b.dataset.mic; renderCmp(); });
  document.querySelectorAll("#cmp-est button").forEach(b => b.onclick = () => { C.est = b.dataset.est; renderCmp(); });
  const score = m => e.data ? `SI-SDRi ${minus(f2(e.data.sisdri[C.mic][m]))} dB` : "no reference";
  const rows = [
    {key: "reference", v: "reference", title: "Clean reference", sub: "target without bleed"},
    {key: "input", v: "input", title: "Contaminated input", sub: `${cap(C.mic)} microphone with bleed`},
    {key: "est", v: C.est, title: SHORT[C.est], sub: e.data ? score(C.est) : "estimate"}
  ];
  $("#cmp-rows").innerHTML = rows.map(r => (r.key === "reference" && !hasRef)
    ? `<div class="cmp-row"><div class="cmp-label"><div><strong>Clean reference</strong><small>not available</small></div></div><div class="cmp-empty">A live concert has no isolated reference; compare input and estimate.</div></div>`
    : `<div class="cmp-row ${C.active === r.key ? "active" : ""}" data-row="${r.key}"><div class="cmp-label"><button class="play" aria-label="Play ${r.title}"></button><div><strong>${r.title}</strong><small>${r.sub}</small></div></div><div class="spec"><canvas></canvas><div class="loading">Computing…</div></div></div>`).join("");
  C.specs = {};
  rows.forEach(r => {
    const row = $(`#cmp-rows [data-row="${r.key}"]`); if (!row) return;
    const src = url(C.ex, C.mic, r.v);
    spectrogram(src).then(s => { if (url(C.ex, C.mic, r.key === "est" ? C.est : r.v) === src) { C.specs[r.key] = s; const l = row.querySelector(".loading"); if (l) l.style.display = "none"; drawCmp(); } })
      .catch(() => { const l = row.querySelector(".loading"); if (l) l.textContent = "Spectrogram unavailable (serve over HTTP)."; });
    row.querySelector(".play").onclick = () => {
      if (C.active === r.key && !cmpAudio.paused) { cmpAudio.pause(); return; }
      C.active = r.key; markActive(); swapSource(cmpAudio, src, cmpAudio.currentTime || 0, true);
    };
    seekable(row.querySelector(".spec"), cmpAudio, f => {
      const d = (C.specs[r.key] || {}).duration || cmpAudio.duration || 5;
      if (C.active !== r.key || cmpAudio.getAttribute("src") !== src) { C.active = r.key; markActive(); swapSource(cmpAudio, src, f * d, true); }
      else { cmpAudio.currentTime = f * d; if (cmpAudio.paused) cmpAudio.play().catch(() => {}); }
    });
  });
  // keep playing the active row's (possibly changed) signal
  const act = rows.find(r => r.key === C.active);
  if (act && !cmpAudio.paused) swapSource(cmpAudio, url(C.ex, C.mic, act.v), cmpAudio.currentTime, true);
  syncButtons(); drawCmp();
}
function markActive() { document.querySelectorAll("#cmp-rows .cmp-row[data-row]").forEach(r => r.classList.toggle("active", r.dataset.row === C.active)); }
function drawCmp() {
  const f = progress(cmpAudio), started = cmpAudio.currentTime > 0 || !cmpAudio.paused;
  document.querySelectorAll("#cmp-rows .cmp-row[data-row]").forEach(row => {
    const k = row.dataset.row;
    drawSpec(row.querySelector("canvas"), C.specs[k], started ? f : null, {dim: k === C.active && started});
  });
}
function syncButtons() {
  $("#main-play").innerHTML = mainAudio.paused ? ICON_PLAY : ICON_PAUSE;
  $("#main-play").setAttribute("aria-label", mainAudio.paused ? "Play" : "Pause");
  document.querySelectorAll("#cmp-rows .cmp-row[data-row]").forEach(row => {
    const on = row.dataset.row === C.active && !cmpAudio.paused, b = row.querySelector(".play");
    b.innerHTML = on ? ICON_PAUSE : ICON_PLAY;
  });
}
$("#colorbar").style.background = gradientCSS(SPEC_STOPS);
$("#cb-lo").textContent = minus(`${DB_LO} dB`); $("#cb-hi").textContent = minus(`${DB_HI} dB`);

/* ---------- 03 bleed-matrix explorer ---------- */
const SARAGA_MEDIAN = [[null, -21.63, -19.85, -20.47], [-20.30, null, -19.78, -22.97], [-22.01, -23.99, null, -21.04], [-20.41, -20.67, -15.90, null]];
const MX = {
  musdbA: {label: "MUSDB example 1", names: MUSDB, truth: D.musdbA.true, pred: D.musdbA.pred, lo: -40, hi: 0, listen: "musdbA", d: D.musdbA},
  musdbB: {label: "MUSDB example 2", names: MUSDB, truth: D.musdbB.true, pred: D.musdbB.pred, lo: -40, hi: 0, listen: "musdbB", d: D.musdbB},
  saraga: {label: "Saraga median", names: CARN, truth: null, pred: SARAGA_MEDIAN, lo: -25, hi: -15, listen: "saraga1"}
};
const M = {set: "musdbA", sel: [1, 2], view: "pred", right: "pred"};
function divColor(u) {   // diverging: slate (underestimate) – ivory – crimson (overestimate)
  u = Math.max(-1, Math.min(1, u)); const a = Math.abs(u), end = u < 0 ? [52, 74, 94] : [140, 29, 44], mid = [245, 240, 230];
  const c = mid.map((m0, k) => Math.round(m0 + (end[k] - m0) * a));
  return [`rgb(${c.join(",")})`, a > .55 ? "#fff" : "#1c1a17"];
}
const POS = [[200, 46], [338, 150], [200, 254], [62, 150]];
const ABBR = {vocals: "V", drums: "D", bass: "B", other: "O", violin: "Vn", mridangam: "M", ghatam: "G"};
function renderMx() {
  const m = MX[M.set];
  if (!m.truth) M.view = "pred";
  $("#mx-set").innerHTML = Object.entries(MX).map(([k, v]) => `<button class="${k === M.set ? "on" : ""}" data-set="${k}">${v.label}</button>`).join("");
  document.querySelectorAll("#mx-set button").forEach(b => b.onclick = () => { M.set = b.dataset.set; M.sel = M.set === "saraga" ? [3, 2] : [1, 2]; renderMx(); });
  const err = m.truth && M.right === "err";
  const toggle = m.truth ? `<span class="mini-seg" id="rview">${[["pred", "Estimate"], ["err", "Estimate − true"]].map(([k, l]) => `<button class="${k === M.right ? "on" : ""}" data-r="${k}">${l}</button>`).join("")}</span>` : "";
  const maps = m.truth ? [["truth", "<span>True levels</span>", "constructed before rendering"],
      [err ? "err" : "pred", `<span>${err ? "Error" : "GIRNet estimate"}</span>${toggle}`, err ? "estimate minus true level; crimson: overestimated" : "from the contaminated audio only"]]
    : [["pred", "<span>GIRNet estimate</span>", "median over 900 excerpts, calibrated dB"]];
  const value = (key, i, j) => key === "err" ? (m.truth[i][j] == null ? null : m.pred[i][j] - m.truth[i][j]) : m[key][i][j];
  const color = (key, v) => key === "err" ? divColor(v / 20) : (t => [lutColor(t), t > .55 ? "#fff" : "#1c1a17"])((v - m.lo) / (m.hi - m.lo));
  const box = $("#mx-maps"); box.classList.toggle("single", !m.truth);
  box.innerHTML = maps.map(([key, t, s]) => `<div><div class="mx-title">${t}</div><div class="mx-sub">${s}</div><div class="heat" data-map="${key}">
      <span class="lab corner">mic ↓<br>source →</span>${m.names.map(n => `<span class="lab">${cap(n)}</span>`).join("")}
      ${m.names.map((rn, i) => `<span class="lab row">${cap(rn)}</span>` + m.names.map((cn, j) => {
        const v = value(key, i, j);
        if (v == null) return `<button class="cell diag" disabled aria-label="${rn} direct path">—</button>`;
        const [bg, fg] = color(key, v), txt = key === "err" ? (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(1) : minus(v.toFixed(1));
        return `<button class="cell" data-i="${i}" data-j="${j}" style="background:${bg};color:${fg}" aria-label="${cn} into ${rn} microphone, ${key === "err" ? "error" : key === "truth" ? "true" : "estimate"}: ${txt} dB">${txt}</button>`;
      }).join("")).join("")}</div></div>`).join("") +
    `<div class="mx-scale"><span class="num">${minus(m.lo)} dB</span><i style="background:${gradientCSS()}"></i><span class="num">${minus(m.hi)} dB</span><span>${m.truth ? "" : "scale narrowed to the estimates' range"}</span>` +
    (err ? `<span style="margin-left:1rem" class="num">error −20</span><i style="background:linear-gradient(90deg,${divColor(-1)[0]},${divColor(0)[0]},${divColor(1)[0]});flex-basis:120px"></i><span class="num">+20 dB</span>` : "") + `</div>`;
  box.querySelectorAll(".cell:not(.diag)").forEach(c => { const s = () => select(+c.dataset.i, +c.dataset.j); c.onmouseenter = s; c.onclick = s; c.onfocus = s; });
  document.querySelectorAll("#rview button").forEach(b => b.onclick = () => { M.right = b.dataset.r; renderMx(); });
  renderMxText(); drawGraph(); drawScatter(); renderReadout(); markSel();
}
function select(i, j) { if (M.sel[0] === i && M.sel[1] === j) return; M.sel = [i, j]; markSel(); drawGraph(); drawScatter(); renderReadout(); }
function markSel() { document.querySelectorAll("#mx-maps .cell").forEach(c => c.classList.toggle("sel", +c.dataset.i === M.sel[0] && +c.dataset.j === M.sel[1] && !c.classList.contains("diag"))); }
function arrowPath(j, i) {
  const [sx, sy] = POS[j], [rx, ry] = POS[i], dx = rx - sx, dy = ry - sy, L0 = Math.hypot(dx, dy), ux = dx / L0, uy = dy / L0;
  const a = [sx + ux * 30, sy + uy * 30], b = [rx - ux * 36, ry - uy * 36], bend = 20;
  const c = [(a[0] + b[0]) / 2 - uy * bend, (a[1] + b[1]) / 2 + ux * bend];   // bend to the right of travel: two directions separate
  return {a, b, c};
}
function drawGraph() {
  const m = MX[M.set], vals = m[M.view], svg = $("#graph");
  $("#graph-title").innerHTML = "<span>Directed graph</span>" + (m.truth
    ? `<span class="mini-seg" id="gview">${[["pred", "Estimate"], ["truth", "True"]].map(([k, l]) => `<button class="${k === M.view ? "on" : ""}" data-v="${k}">${l}</button>`).join("")}</span>` : "");
  document.querySelectorAll("#gview button").forEach(b => b.onclick = () => { M.view = b.dataset.v; drawGraph(); });
  $("#graph-sub").textContent = "Arrow from a source to the microphone it leaks into; width and shade follow the level.";
  const edges = [];
  vals.forEach((row, i) => row.forEach((v, j) => { if (v != null) edges.push({i, j, v, t: (v - m.lo) / (m.hi - m.lo)}); }));
  edges.sort((p, q) => p.t - q.t);
  const [si, sj] = M.sel;
  let html = "";
  for (const e of edges) {
    const {a, b, c} = arrowPath(e.j, e.i), sel = e.i === si && e.j === sj, t = Math.max(0, Math.min(1, e.t));
    const col = sel ? "#8c1d2c" : lutColor(.3 + .7 * t), w = .8 + 5.2 * t;
    const tx = b[0] - c[0], ty = b[1] - c[1], tl = Math.hypot(tx, ty), ux = tx / tl, uy = ty / tl, hl = 7 + w * .9, hw = 3.5 + w * .6;
    const tip = [b[0] + ux * 4, b[1] + uy * 4], base = [tip[0] - ux * hl, tip[1] - uy * hl];
    html += `<g class="g-edge-grp" data-i="${e.i}" data-j="${e.j}" style="cursor:pointer">
      <path d="M${a} Q${c} ${b}" stroke="transparent" stroke-width="14" fill="none"/>
      <path fill="none" stroke-linecap="round" d="M${a} Q${c} ${base}" stroke="${col}" stroke-width="${w.toFixed(2)}" opacity="${sel ? 1 : .35 + .6 * t}"/>
      <path d="M${tip} L${base[0] - uy * hw},${base[1] + ux * hw} L${base[0] + uy * hw},${base[1] - ux * hw}Z" fill="${col}" opacity="${sel ? 1 : .35 + .6 * t}"/></g>`;
  }
  html += m.names.map((n, k) => {
    const [x, y] = POS[k], hl = k === si || k === sj, lab = k === 2 ? 30 : -30;
    return `<g class="g-node ${hl ? "hl" : ""}" transform="translate(${x} ${y})"><circle r="22"/><text y="5">${ABBR[n]}</text><text class="gl" y="${k === 0 ? -30 : k === 2 ? 38 : 38}">${cap(n)}</text></g>`;
  }).join("");
  svg.innerHTML = html;
  svg.querySelectorAll(".g-edge-grp").forEach(g => { const s = () => select(+g.dataset.i, +g.dataset.j); g.onmouseenter = s; g.onclick = s; });
}
function drawScatter() {
  const m = MX[M.set], card = $("#scatter-card");
  if (!m.truth) { card.style.display = "none"; return; }
  card.style.display = "";
  const W = 320, H = 240, l = 40, r = 12, t = 10, b = 36, sx = v => l + (v + 40) / 40 * (W - l - r), sy = v => H - b - (v + 40) / 40 * (H - t - b);
  let h = `<g class="ax">`;
  for (const v of [-40, -30, -20, -10, 0]) h += `<line x1="${sx(v)}" x2="${sx(v)}" y1="${t}" y2="${H - b}"/><line x1="${l}" x2="${W - r}" y1="${sy(v)}" y2="${sy(v)}"/><text x="${sx(v)}" y="${H - b + 14}" text-anchor="middle">${minus(v)}</text><text x="${l - 6}" y="${sy(v) + 3}" text-anchor="end">${minus(v)}</text>`;
  h += `<text x="${(l + W - r) / 2}" y="${H - 4}" text-anchor="middle">true level (dB)</text><text transform="translate(11 ${(t + H - b) / 2}) rotate(-90)" text-anchor="middle">estimate (dB)</text></g>`;
  h += `<line x1="${sx(-40)}" y1="${sy(-40)}" x2="${sx(0)}" y2="${sy(0)}" stroke="#a39a8c" stroke-dasharray="4 4"/>`;
  const [si, sj] = M.sel;
  m.truth.forEach((row, i) => row.forEach((tv, j) => {
    if (tv == null) return; const pv = m.pred[i][j], sel = i === si && j === sj;
    h += `<circle class="pt" data-i="${i}" data-j="${j}" cx="${sx(tv)}" cy="${sy(Math.max(-40, Math.min(0, pv)))}" r="${sel ? 7 : 4.8}" fill="${sel ? "#8c1d2c" : "#3d3830"}" fill-opacity="${sel ? 1 : .75}" stroke="#fff" stroke-width="1.2"><title>${cap(m.names[j])} → ${m.names[i]}: true ${tv.toFixed(1)}, estimate ${pv.toFixed(1)} dB</title></circle>`;
  }));
  const svg = $("#scatter"); svg.innerHTML = h;
  svg.querySelectorAll(".pt").forEach(p => { const s = () => select(+p.dataset.i, +p.dataset.j); p.onmouseenter = s; p.onclick = s; });
}
function renderReadout() {
  const m = MX[M.set], [i, j] = M.sel, src = m.names[j], mic = m.names[i], p = m.pred[i][j], pr = m.pred[j][i];
  let html = `<h3>${cap(src)} → ${mic} microphone</h3><dl>`;
  if (m.truth) {
    const tv = m.truth[i][j], tr = m.truth[j][i];
    html += `<div><dt>True</dt><dd>${minus(tv.toFixed(1))} dB</dd></div><div><dt>Estimate</dt><dd>${minus(p.toFixed(1))} dB</dd></div><div><dt>Error</dt><dd>${(p - tv >= 0 ? "+" : "−") + Math.abs(p - tv).toFixed(1)} dB</dd></div></dl>
      <p class="tnote" style="margin:0 0 .8rem">Reverse path, ${m.names[i]} → ${src} microphone: true ${minus(tr.toFixed(1))} dB, estimate ${minus(pr.toFixed(1))} dB.</p>`;
  } else {
    html += `<div><dt>Estimate</dt><dd>${minus(p.toFixed(1))} dB</dd></div><div><dt>Reverse</dt><dd>${minus(pr.toFixed(1))} dB</dd></div><div><dt>Difference</dt><dd>${(p - pr >= 0 ? "+" : "−") + Math.abs(p - pr).toFixed(1)} dB</dd></div></dl>
      <p class="tnote" style="margin:0 0 .8rem">Reverse path: ${m.names[i]} leaking into the ${src} microphone.</p>`;
  }
  html += `<div style="display:flex;gap:1.2rem;flex-wrap:wrap"><button class="linkbtn" id="rev-edge">⇄ Reverse direction</button><button class="linkbtn" id="to-listen">Listen to the ${mic} microphone${m.truth ? "" : " (concert 1)"} →</button></div>`;
  $("#readout").innerHTML = html;
  $("#rev-edge").onclick = () => select(j, i);
  $("#to-listen").onclick = () => { setListen({ex: m.listen, mic, v: "input"}); $("#listen").scrollIntoView({behavior: "smooth"}); };
}
function renderMxText() {
  const m = MX[M.set], box = $("#mx-text");
  if (M.set === "saraga") {
    box.innerHTML = `<h3>Saraga: real concerts, no reference</h3><p>Median of the calibrated estimates over 900 excerpts from 46 recordings, using the six Sanidha fine-tuned models. The graph is unequal and asymmetric.</p>
      <div class="metrics"><div><strong>−15.9 dB</strong><span>strongest path, mridangam → ghatam</span></div><div><strong>5.1 dB</strong><span>above its reverse path</span></div><div><strong>8.1 dB</strong><span>span of the 12 edges</span></div></div>
      <p class="caveat">No reference exists for these recordings, so the levels cannot be checked; read them as relative levels.</p>`;
    return;
  }
  const d = m.d;
  const intro = M.set === "musdbA"
    ? `<h3>Example 1 · test mixture ${d.index}</h3><p>Each of the 12 path levels was drawn independently from −40 to 0 dB before rendering. GIRNet sees only the four contaminated waveforms. Its graph correlation is close to the test-set mean.</p>`
    : `<h3>Example 2 · test mixture ${d.index}</h3><p>This mixture has the highest GIRNet SI-SDRi of the 4,500 test mixtures, yet the lowest graph correlation of all 4,500. Good separation does not by itself imply an accurate graph; the two are measured separately.</p>`;
  box.innerHTML = intro + `<div class="metrics"><div><strong>${minus(d.rho.toFixed(2))}</strong><span>correlation ρ</span></div><div><strong>${d.pair_order.toFixed(1)}%</strong><span>pair order (chance 50%)</span></div><div><strong>${d.mae.toFixed(1)} dB</strong><span>mean abs. error</span></div></div>
    <p class="caveat">Test-set means: ρ = 0.784, 79.97% pair order, 5.45 dB error. The estimates compress the dB range, so they rank paths rather than measure their gains.</p>`;
}

/* ---------- 04 intervention bars ---------- */
const IV = [["Oracle", 6.423, "+0.11"], ["Predicted", 6.316, "reference"], ["Uniform", 5.090, "−1.23"], ["Shuffled", 3.423, "−2.89"], ["Transposed", 2.688, "−3.63"], ["Zero", 0.610, "−5.71"]];
$("#bars").innerHTML = IV.map(([n, v, d]) => `<div class="bar ${n === "Predicted" ? "ref" : ""}"><span>${n}</span><div class="track"><i class="fill" style="width:${(v / 7 * 100).toFixed(1)}%"></i></div><span class="v">${v.toFixed(2)} <span class="d">${d === "reference" ? "" : d}</span></span></div>`).join("");

/* ---------- init ---------- */
setListen({});
renderCmp();
renderMx();
syncButtons();
let rz = 0; window.addEventListener("resize", () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { drawMain(); drawCmp(); }); });
