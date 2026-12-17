"use strict";
/* ================================================================
   STARDUST-16 — poppyjam music
   5 tracks × 16 steps · all sounds synthesized with WebAudio
   ================================================================ */

/* ============ tracks & presets ============ */
const TRACKS = [
  { cls:"kick",  name:"KICK"  },
  { cls:"snare", name:"SNARE" },
  { cls:"hat",   name:"HAT"   },
  { cls:"bass",  name:"BASS"  },
  { cls:"pluck", name:"PLUCK" },
];
const KEY = "pj_music_v1";
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const rows = strs => strs.map(s => s.split("").map(Number));
function noteRow(def, overrides){
  const a = Array.from({length:16}, (_,i) => typeof def === "function" ? def(i) : def);
  for(const k in overrides) a[k] = overrides[k];
  return a;
}
const ARP = i => [69,72,76,79][i % 4];

/* moon boots = four-on-the-floor · comet tail = syncopated swing ·
   supernova = dense 16ths (per DESIGN.md data notes) */
const PRESETS = [
  { name:"moon boots", bpm:122, swing:6,
    pattern: rows([
      "1000100010001000",   // kick — four on the floor
      "0000100000001000",   // snare — 2 & 4
      "0010001000100010",   // hat — offbeats
      "0010001000100010",   // bass — offbeat 1–5 line
      "0001000000100010",   // pluck — sparse sparkle
    ]),
    bassNotes:  noteRow(33, {6:40, 14:40}),
    pluckNotes: noteRow(ARP, {3:76, 10:72, 14:69}),
  },
  { name:"comet tail", bpm:92, swing:42,
    pattern: rows([
      "1000000100100000",   // kick — syncopated
      "0000100000001000",   // snare — on 5 / 13
      "1010101010111011",   // hat — 8ths + shuffle pockets
      "1000000100100000",   // bass — shadows the kick
      "0000010000000101",   // pluck — answering phrase
    ]),
    bassNotes:  noteRow(33, {7:31, 10:36}),
    pluckNotes: noteRow(ARP, {5:72, 13:76, 15:69}),
  },
  { name:"supernova", bpm:132, swing:0,
    pattern: rows([
      "1000000110000001",   // kick — doubled at the turn
      "0000100000001000",   // snare
      "1111111111111111",   // hat — dense 16ths
      "1010010010100100",   // bass — busy
      "1010101010101010",   // pluck — arp
    ]),
    bassNotes:  noteRow(33, {5:36, 10:31, 13:36}),
    pluckNotes: noteRow(ARP, {14:81}),
  },
];

/* ============ state ============ */
function defaultState(){
  const p = PRESETS[0];
  return {
    pattern: p.pattern.map(r => r.slice()),
    bpm: 120, swing: 0, mutes: [0,0,0,0,0],
    bassNotes: p.bassNotes.slice(), pluckNotes: p.pluckNotes.slice(),
  };
}
function validState(d){
  return d && Array.isArray(d.pattern) && d.pattern.length === 5 &&
    d.pattern.every(r => Array.isArray(r) && r.length === 16);
}
function normalize(d){
  const s = defaultState();
  s.pattern = d.pattern.map(r => r.map(v => v ? 1 : 0));
  if(typeof d.bpm === "number")   s.bpm   = Math.min(180, Math.max(60, Math.round(d.bpm)));
  if(typeof d.swing === "number") s.swing = Math.min(60, Math.max(0, Math.round(d.swing)));
  if(Array.isArray(d.mutes) && d.mutes.length === 5) s.mutes = d.mutes.map(v => v ? 1 : 0);
  if(Array.isArray(d.bassNotes)  && d.bassNotes.length  === 16) s.bassNotes  = d.bassNotes.slice();
  if(Array.isArray(d.pluckNotes) && d.pluckNotes.length === 16) s.pluckNotes = d.pluckNotes.slice();
  return s;
}
function load(){
  try{
    const raw = localStorage.getItem(KEY);
    if(raw){ const d = JSON.parse(raw); if(validState(d)) return normalize(d); }
  }catch(e){}
  return defaultState();
}
let state = load();

/* debounced save + "✦ saved" badge (tracker family behavior) */
const saveBadge = document.getElementById("saveBadge");
let saveT, badgeT;
function save(){
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try{ localStorage.setItem(KEY, JSON.stringify(state)); }catch(e){}
    saveBadge.textContent = "✦ saved";
    clearTimeout(badgeT); badgeT = setTimeout(() => saveBadge.textContent = "", 1200);
  }, 350);
}

/* ============ build the deck DOM ============ */
const ledsEl = document.getElementById("leds");
const ledEls = [];
for(let i = 0; i < 16; i++){
  const s = document.createElement("span");
  s.className = "led";
  s.textContent = i % 4 === 0 ? String(i + 1) : "·";
  ledsEl.appendChild(s); ledEls.push(s);
}

const tracksEl = document.getElementById("tracks");
const padEls = [], muteEls = [], trackEls = [];
TRACKS.forEach((tr, ti) => {
  const row = document.createElement("div");
  row.className = `track track--${tr.cls}`;
  row.setAttribute("role", "group");
  row.setAttribute("aria-label", `${tr.cls} track`);

  const lab = document.createElement("div"); lab.className = "track__label";
  const nm = document.createElement("span"); nm.className = "track__name"; nm.textContent = tr.name;
  const mu = document.createElement("button");
  mu.className = "mute";
  mu.setAttribute("aria-pressed", "false");
  mu.setAttribute("aria-label", `mute ${tr.cls}`);
  mu.textContent = "M";
  mu.addEventListener("click", () => toggleMute(ti));
  lab.append(nm, mu);

  const padsWrap = document.createElement("div"); padsWrap.className = "track__pads";
  padEls[ti] = [];
  for(let i = 0; i < 16; i++){
    const b = document.createElement("button");
    b.className = "pad";
    b.setAttribute("aria-pressed", "false");
    b.setAttribute("aria-label", `${tr.cls} step ${i + 1}`);
    b.addEventListener("click", () => togglePad(ti, i));
    b.addEventListener("animationend", e => { if(e.animationName === "padpop") b.classList.remove("pop"); });
    padsWrap.appendChild(b); padEls[ti].push(b);
  }
  row.append(lab, padsWrap);
  tracksEl.appendChild(row);
  muteEls.push(mu); trackEls.push(row);
});

/* ============ UI sync ============ */
const litCount = document.getElementById("litCount");
const bpmIn = document.getElementById("bpm"),  bpmVal = document.getElementById("bpmVal");
const swingIn = document.getElementById("swing"), swingVal = document.getElementById("swingVal");
const deck = document.getElementById("deck");
const playhead = document.getElementById("playhead");
const playBtn = document.getElementById("playBtn");
const presetPills = [...document.querySelectorAll(".pill[data-preset]")];

function updateLit(){
  litCount.textContent = state.pattern.flat().reduce((a, b) => a + b, 0);
}
function syncPads(){
  for(let t = 0; t < 5; t++)
    for(let i = 0; i < 16; i++)
      padEls[t][i].setAttribute("aria-pressed", state.pattern[t][i] ? "true" : "false");
  updateLit();
}
function syncMutes(){
  for(let t = 0; t < 5; t++){
    muteEls[t].setAttribute("aria-pressed", state.mutes[t] ? "true" : "false");
    trackEls[t].classList.toggle("muted", !!state.mutes[t]);
  }
}
function syncTransport(){
  bpmIn.value = state.bpm;  bpmVal.textContent = state.bpm;
  swingIn.value = state.swing; swingVal.textContent = state.swing + "%";
  document.documentElement.style.setProperty("--beat", 60000 / state.bpm);
}
function markPreset(idx){
  presetPills.forEach((p, i) => p.classList.toggle("on", i === idx));
}

/* ============ edits ============ */
function togglePad(t, i){
  ensureCtx(); // warm the AudioContext on first gesture
  const on = state.pattern[t][i] = state.pattern[t][i] ? 0 : 1;
  const el = padEls[t][i];
  el.setAttribute("aria-pressed", on ? "true" : "false");
  if(on){ el.classList.remove("pop"); void el.offsetWidth; el.classList.add("pop"); }
  markPreset(-1); // edited → it's the working pattern now
  updateLit(); save();
}
function toggleMute(t){
  state.mutes[t] = state.mutes[t] ? 0 : 1;
  syncMutes(); save();
}
bpmIn.addEventListener("input", () => {
  state.bpm = +bpmIn.value;
  bpmVal.textContent = state.bpm;
  document.documentElement.style.setProperty("--beat", 60000 / state.bpm);
  save();
});
swingIn.addEventListener("input", () => {
  state.swing = +swingIn.value;
  swingVal.textContent = state.swing + "%";
  save();
});

/* ============ presets ============ */
presetPills.forEach((pill, idx) => {
  pill.addEventListener("click", () => {
    const p = PRESETS[idx];
    state.pattern = p.pattern.map(r => r.slice());
    state.bassNotes = p.bassNotes.slice();
    state.pluckNotes = p.pluckNotes.slice();
    state.bpm = p.bpm; state.swing = p.swing;
    syncPads(); syncTransport(); markPreset(idx); save();
  });
});

/* ============ export / import (tracker family UX) ============ */
document.getElementById("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], {type:"application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `poppyjam-music-${new Date().toISOString().slice(0,10)}.json`;
  a.click(); URL.revokeObjectURL(a.href);
});
const importFile = document.getElementById("importFile");
document.getElementById("importBtn").addEventListener("click", () => importFile.click());
importFile.addEventListener("change", () => {
  const f = importFile.files[0]; if(!f) return;
  f.text().then(t => {
    try{
      const data = JSON.parse(t);
      if(!validState(data)) throw new Error("bad file");
      if(confirm("import this jam? replaces what's here.")){
        state = normalize(data);
        syncPads(); syncMutes(); syncTransport(); markPreset(-1); save();
      }
    }catch(e){ alert("that file doesn't look like a poppyjam music export"); }
    importFile.value = "";
  });
});

/* ================================================================
   AUDIO — lazy AudioContext + synthesized voices
   ================================================================ */
let actx = null, master = null, noiseBuf = null;
function ensureCtx(){
  if(!actx){
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createGain(); master.gain.value = 0.8;
    const comp = actx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(actx.destination);
    noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if(actx.state === "suspended") actx.resume();
  return actx;
}
function noiseSrc(t, dur){
  const s = actx.createBufferSource(); s.buffer = noiseBuf;
  s.start(t); s.stop(t + dur + 0.05); return s;
}

/* kick — sine drop + click */
function playKick(t){
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = "sine";
  o.frequency.setValueAtTime(155, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
  g.gain.setValueAtTime(0.95, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.32);
  const n = noiseSrc(t, 0.02), f = actx.createBiquadFilter(), ng = actx.createGain();
  f.type = "highpass"; f.frequency.value = 1200;
  ng.gain.setValueAtTime(0.5, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.02);
  n.connect(f); f.connect(ng); ng.connect(master);
}
/* snare — noise burst + tone */
function playSnare(t){
  const n = noiseSrc(t, 0.2), f = actx.createBiquadFilter(), ng = actx.createGain();
  f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 0.8;
  ng.gain.setValueAtTime(0.7, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  n.connect(f); f.connect(ng); ng.connect(master);
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = "triangle"; o.frequency.setValueAtTime(190, t);
  g.gain.setValueAtTime(0.4, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.12);
}
/* hat — short filtered noise */
function playHat(t){
  const n = noiseSrc(t, 0.06), f = actx.createBiquadFilter(), g = actx.createGain();
  f.type = "highpass"; f.frequency.value = 7500;
  g.gain.setValueAtTime(0.35, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  n.connect(f); f.connect(g); g.connect(master);
}
/* bass — low saw with filter envelope */
function playBass(t, midi){
  const o = actx.createOscillator(), flt = actx.createBiquadFilter(), g = actx.createGain();
  o.type = "sawtooth"; o.frequency.value = mtof(midi);
  flt.type = "lowpass"; flt.Q.value = 6;
  flt.frequency.setValueAtTime(1400, t);
  flt.frequency.exponentialRampToValueAtTime(120, t + 0.22);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.5, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  o.connect(flt); flt.connect(g); g.connect(master);
  o.start(t); o.stop(t + 0.32);
}
/* pluck — bright FM triangle with fast decay */
function playPluck(t, midi){
  const f0 = mtof(midi);
  const o = actx.createOscillator(), m = actx.createOscillator();
  const mg = actx.createGain(), g = actx.createGain();
  o.type = "triangle"; o.frequency.value = f0;
  m.type = "sine"; m.frequency.value = f0 * 2;
  mg.gain.setValueAtTime(f0 * 1.5, t);
  mg.gain.exponentialRampToValueAtTime(1, t + 0.08);
  m.connect(mg); mg.connect(o.frequency);
  g.gain.setValueAtTime(0.35, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + 0.3); m.start(t); m.stop(t + 0.3);
}
const VOICES = [
  t => playKick(t),
  t => playSnare(t),
  t => playHat(t),
  (t, i) => playBass(t, state.bassNotes[i]),
  (t, i) => playPluck(t, state.pluckNotes[i]),
];

/* ================================================================
   SEQUENCER — lookahead scheduler (setInterval 25ms + 0.1s ahead)
   ================================================================ */
const LOOKAHEAD_MS = 25, SCHEDULE_AHEAD = 0.1;
let isPlaying = false, current16th = 0, nextNoteTime = 0;
let timerID = null, rafID = null;
let drawQueue = [], lastDrawnStep = -1;

function scheduleStep(step, gridTime){
  const s16 = 60 / state.bpm / 4;
  const t = gridTime + (step % 2 ? (state.swing / 100) * s16 : 0); // swing on off-steps
  drawQueue.push({step, time: t});
  for(let tr = 0; tr < 5; tr++){
    if(!state.mutes[tr] && state.pattern[tr][step]) VOICES[tr](t, step);
  }
}
function scheduler(){
  while(nextNoteTime < actx.currentTime + SCHEDULE_AHEAD){
    scheduleStep(current16th, nextNoteTime);
    nextNoteTime += 60 / state.bpm / 4;
    current16th = (current16th + 1) % 16;
  }
}

/* playhead drives from the scheduler's draw queue via rAF */
function moveHead(step, prev){
  const pads0 = padEls[0];
  const x = pads0[step].offsetLeft - pads0[0].offsetLeft;
  if(prev === -1 || step < prev){
    /* wrap 15→0 (or first show): transition:none for this one move,
       or it visibly sweeps backwards — designer's hard rule */
    playhead.style.transition = "none";
    playhead.style.transform = `translateX(${x}px)`;
    void playhead.offsetWidth;            // force the style to land
    playhead.style.transition = "";       // restore stylesheet transition
  }else{
    playhead.style.transform = `translateX(${x}px)`;
  }
  for(let tr = 0; tr < 5; tr++){
    if(prev >= 0) padEls[tr][prev].classList.remove("now");
    padEls[tr][step].classList.add("now");
  }
  if(prev >= 0) ledEls[prev].classList.remove("on");
  ledEls[step].classList.add("on");
}
function draw(){
  if(!isPlaying) return;
  let step = lastDrawnStep;
  const now = actx.currentTime;
  while(drawQueue.length && drawQueue[0].time <= now) step = drawQueue.shift().step;
  if(step !== lastDrawnStep){
    moveHead(step, lastDrawnStep);
    lastDrawnStep = step;
  }
  rafID = requestAnimationFrame(draw);
}

/* ============ transport ============ */
function start(){
  ensureCtx();
  isPlaying = true;
  current16th = 0;
  nextNoteTime = actx.currentTime + 0.06;
  drawQueue = []; lastDrawnStep = -1;
  timerID = setInterval(scheduler, LOOKAHEAD_MS);
  deck.classList.add("playing");
  playBtn.setAttribute("aria-pressed", "true");
  playBtn.setAttribute("aria-label", "stop");
  playBtn.textContent = "■";
  rafID = requestAnimationFrame(draw);
}
function stop(){
  isPlaying = false;
  clearInterval(timerID); timerID = null;
  cancelAnimationFrame(rafID);
  deck.classList.remove("playing");
  playBtn.setAttribute("aria-pressed", "false");
  playBtn.setAttribute("aria-label", "play");
  playBtn.textContent = "▶";
  if(lastDrawnStep >= 0){
    for(let tr = 0; tr < 5; tr++) padEls[tr][lastDrawnStep].classList.remove("now");
    ledEls[lastDrawnStep].classList.remove("on");
  }
  drawQueue = []; lastDrawnStep = -1;
}
function togglePlay(){ isPlaying ? stop() : start(); }
playBtn.addEventListener("click", togglePlay);

/* global Space = play/stop — only from the body, never steal from controls */
addEventListener("keydown", e => {
  if(e.code === "Space" && e.target === document.body){
    e.preventDefault(); togglePlay();
  }
});

/* ============ starfield (the poppyjam twinkle — from the tracker) ============ */
const cv = document.getElementById("stars"), cx = cv.getContext("2d");
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
let stars = [];
function sizeStars(){
  cv.width = innerWidth; cv.height = innerHeight;
  stars = Array.from({length: Math.floor(innerWidth*innerHeight/9000)}, ()=>({
    x: Math.random()*cv.width, y: Math.random()*cv.height,
    r: Math.random()*1.4+.3, p: Math.random()*Math.PI*2,
    s: .008+Math.random()*.02, hue: Math.random()<.85 ? null : (Math.random()<.5?"#ff6ec7":"#7fe8e0"),
  }));
}
addEventListener("resize", sizeStars); sizeStars();
(function twinkle(){
  cx.clearRect(0,0,cv.width,cv.height);
  for(const st of stars){
    st.p += st.s;
    const a = .25 + Math.abs(Math.sin(st.p))*.75;
    cx.globalAlpha = a;
    cx.fillStyle = st.hue || "#ffffff";
    cx.beginPath(); cx.arc(st.x, st.y, st.r, 0, Math.PI*2); cx.fill();
  }
  cx.globalAlpha = 1;
  if(!REDUCED) requestAnimationFrame(twinkle); // reduced motion → one static frame
})();

/* ============ init ============ */
syncPads(); syncMutes(); syncTransport(); markPreset(-1);
