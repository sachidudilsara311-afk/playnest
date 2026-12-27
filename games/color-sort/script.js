/* =====================================================================
   COLOR SORT — script.js
   Vanilla JS, no dependencies.

   Sections
     1. Config & constants
     2. Storage (LocalStorage)
     3. Sound & haptics (WebAudio, no audio files)
     4. AdManager (AdMob-ready hooks, no fake ads)
     5. Rules, solver and level generator
     6. Game state, rendering and pour animation
     7. Screens, modals and UI wiring
   ===================================================================== */
(() => {
'use strict';

/* ------------------------------------------------------------------ 1. CONFIG */
const CONFIG = {
  capacity: 4,                 // liquid units per tube
  totalLevels: 100,
  startEmptyTubes: 2,          // every level starts with at least this many empty tubes
  storageKey: 'colorsort.v1',
  ads: {
    bannerHeightPx: 50,            // space reserved when a native banner is shown
    interstitialEveryLevels: 3,    // show an interstitial after every Nth completed level
    hintsRequireRewardedAd: false  // set true once a rewarded ad provider is wired up
  }
};
const CAP = CONFIG.capacity;

const PALETTE = [
  '#ff4757', // red
  '#ff9f1a', // orange
  '#ffd32a', // yellow
  '#2ed573', // green
  '#1e90ff', // blue
  '#a55eea', // purple
  '#ff78b5', // pink
  '#18dcff', // cyan
  '#a0522d', // brown
  '#c4e538'  // lime
];

const HAS_WAAPI = typeof Element !== 'undefined' && typeof Element.prototype.animate === 'function';

const $ = id => document.getElementById(id);
const clone = tubes => tubes.map(t => t.slice());
const make = (cls, tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ------------------------------------------------------------------ 2. STORAGE */
const Store = {
  data: null,
  defaults() {
    return { unlocked: 1, stars: {}, best: {}, current: null, settings: { sound: true, vibration: true } };
  },
  load() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(CONFIG.storageKey)) || {}; } catch (e) { saved = {}; }
    const d = Object.assign(this.defaults(), saved);
    d.settings = Object.assign({ sound: true, vibration: true }, saved.settings);
    d.unlocked = clamp(parseInt(d.unlocked, 10) || 1, 1, CONFIG.totalLevels);
    if (typeof d.stars !== 'object' || !d.stars) d.stars = {};
    if (typeof d.best !== 'object' || !d.best) d.best = {};
    this.data = d;
  },
  save() {
    try { localStorage.setItem(CONFIG.storageKey, JSON.stringify(this.data)); } catch (e) { /* storage full or blocked */ }
  }
};

/* ------------------------------------------------------- 3. SOUND & HAPTICS */
const Sound = {
  ctx: null,
  get enabled() { return Store.data.settings.sound; },
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { this.ctx = new AC(); } catch (e) { return null; }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  },
  tone(freq, dur, o = {}) {
    if (!this.enabled) return;
    const ctx = this.ensure(); if (!ctx) return;
    const { type = 'sine', vol = 0.16, delay = 0, slide = 0 } = o;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + dur + 0.05);
  },
  noise(dur, o = {}) {
    if (!this.enabled) return;
    const ctx = this.ensure(); if (!ctx) return;
    const { vol = 0.1, f0 = 500, f1 = 1500, delay = 0 } = o;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 3;
    const t = ctx.currentTime + delay;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start(t);
  },
  click()    { this.tone(540, 0.06, { type: 'triangle', vol: 0.09 }); },
  select()   { this.tone(640, 0.1, { slide: 1.45, vol: 0.14 }); },
  deselect() { this.tone(520, 0.08, { slide: 0.75, vol: 0.1 }); },
  error()    { this.tone(190, 0.18, { type: 'sawtooth', vol: 0.07, slide: 0.7 }); },
  undo()     { this.tone(460, 0.1, { slide: 0.7, vol: 0.12 }); },
  hint()     { this.tone(740, 0.1); this.tone(988, 0.14, { delay: 0.08 }); },
  pour(n) {
    this.noise(0.25 + n * 0.16, { vol: 0.11, f0: 500, f1: 1700 });
    for (let k = 0; k < n; k++) this.tone(420 + k * 130, 0.08, { delay: 0.12 + k * 0.15, vol: 0.06, slide: 1.5 });
  },
  tubeDone() { this.tone(880, 0.12); this.tone(1320, 0.2, { delay: 0.09 }); },
  win()      { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.15, delay: i * 0.11 })); }
};

const Haptics = {
  vibrate(p) {
    if (!Store.data.settings.vibration || !navigator.vibrate) return;
    try { navigator.vibrate(p); } catch (e) { /* ignored */ }
  },
  tap()   { this.vibrate(8); },
  pour()  { this.vibrate(14); },
  error() { this.vibrate([20, 40, 20]); },
  win()   { this.vibrate([30, 60, 30, 60, 90]); }
};

/* --------------------------------------------------------------- 4. ADMANAGER
   Ready for a future Android AdMob integration — and it simulates nothing.

   Plan: wrap the game in an Android WebView and expose a JS interface named
   "AndroidAds" with these methods (any that are missing are simply skipped):
       showBanner()          – native banner docked at the bottom of the screen
       showInterstitial()    – then call window.onInterstitialClosed() from native
       showRewardedAd()      – then call window.onRewardedAdResult(true|false)
   Placement:
       Banner        -> the .ad-slot elements at the bottom of menu/levels/game
       Interstitial  -> between levels, when "Next Level" is tapped
       Rewarded      -> the Hint button (CONFIG.ads.hintsRequireRewardedAd)
   In a normal browser no bridge exists, so no ads are ever shown. */
const AdManager = {
  pending: { interstitial: null, rewarded: null },
  bridge() { return window.AndroidAds || null; },
  has(fn) { const b = this.bridge(); return !!(b && typeof b[fn] === 'function'); },

  init() {
    window.onInterstitialClosed = () => {
      const cb = this.pending.interstitial; this.pending.interstitial = null;
      if (cb) cb();
    };
    window.onRewardedAdResult = earned => {
      const p = this.pending.rewarded; this.pending.rewarded = null;
      if (p) (earned ? p.onReward : p.onFail)();
    };
    this.showBanner();
  },

  showBanner() {
    if (!this.has('showBanner')) return;
    try {
      this.bridge().showBanner();
      document.documentElement.style.setProperty('--banner-h', CONFIG.ads.bannerHeightPx + 'px');
    } catch (e) { /* ignored */ }
  },

  /** Calls done() after the interstitial closes — or immediately when none is due/available. */
  maybeShowInterstitial(levelJustCompleted, done) {
    const every = CONFIG.ads.interstitialEveryLevels;
    if (!every || levelJustCompleted % every !== 0 || !this.has('showInterstitial')) { done(); return; }
    let finished = false;
    const finish = () => { if (!finished) { finished = true; done(); } };
    this.pending.interstitial = finish;
    setTimeout(finish, 10000); // never trap the player if native never calls back
    try { this.bridge().showInterstitial(); } catch (e) { finish(); }
  },

  /** Asks for a rewarded ad. onReward() runs only if the reward was earned. */
  requestRewardedHint(onReward, onFail) {
    if (!this.has('showRewardedAd')) { onFail(); return; }
    this.pending.rewarded = { onReward, onFail };
    try { this.bridge().showRewardedAd(); } catch (e) { this.pending.rewarded = null; onFail(); }
  }
};

/* ------------------------------------------- 5. RULES, SOLVER, LEVEL GENERATOR */
const topOf = t => t[t.length - 1];
function runLength(t) {
  if (!t.length) return 0;
  const c = topOf(t); let n = 0;
  for (let i = t.length - 1; i >= 0 && t[i] === c; i--) n++;
  return n;
}
const isUniform = t => t.every(c => c === t[0]);
const isDone = t => t.length === CAP && isUniform(t);
// Won only when every non-empty tube is completely full (4 units) of a single color,
// so a color split across several tubes (e.g. 3 + 1) never counts as sorted.
const isWon = tubes => tubes.every(t => t.length === 0 || isDone(t));
const countEmpty = tubes => tubes.reduce((n, t) => n + (t.length === 0 ? 1 : 0), 0);

const Rules = {
  canPour(tubes, a, b) {
    if (a === b) return false;
    const A = tubes[a], B = tubes[b];
    if (!A.length || B.length >= CAP) return false;
    return B.length === 0 || topOf(B) === topOf(A);
  },
  count(tubes, a, b) { return Math.min(runLength(tubes[a]), CAP - tubes[b].length); },
  apply(tubes, a, b) {
    const n = this.count(tubes, a, b);
    for (let k = 0; k < n; k++) tubes[b].push(tubes[a].pop());
    return n;
  },
  /** All legal moves. With prune=true, pointless moves are skipped (used by the solver). */
  moves(tubes, prune) {
    const out = [];
    for (let i = 0; i < tubes.length; i++) {
      const A = tubes[i];
      if (!A.length) continue;
      const uniform = isUniform(A);
      if (prune && uniform && A.length === CAP) continue;
      for (let j = 0; j < tubes.length; j++) {
        if (i === j) continue;
        const B = tubes[j];
        if (B.length >= CAP) continue;
        if (B.length && topOf(B) !== topOf(A)) continue;
        if (prune && uniform && !B.length) continue;
        out.push({ from: i, to: j });
      }
    }
    return out;
  }
};

class MinHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(n) {
    const a = this.a; a.push(n);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]]; i = p;
    }
  }
  pop() {
    const a = this.a, r = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        let m = i; const L = 2 * i + 1, R = L + 1;
        if (L < a.length && a[L].f < a[m].f) m = L;
        if (R < a.length && a[R].f < a[m].f) m = R;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return r;
  }
}

/* Weighted best-first search. Used for hints and to verify generated levels. */
const Solver = {
  key: tubes => tubes.map(t => t.join('')).sort().join('|'),
  heuristic(tubes) {
    let h = 0;
    for (const t of tubes) {
      if (!t.length) continue;
      let base = 1;
      while (base < t.length && t[base] === t[0]) base++;
      h += t.length - base;
    }
    return h;
  },
  solve(start, opts = {}) {
    const maxNodes = opts.maxNodes || 30000, maxMs = opts.maxMs || 250;
    const t0 = performance.now();
    if (isWon(start)) return [];
    const heap = new MinHeap(), seen = new Map();
    heap.push({ tubes: start, g: 0, f: this.heuristic(start) * 3, parent: null, move: null });
    seen.set(this.key(start), 0);
    let nodes = 0;
    while (heap.size) {
      const node = heap.pop();
      if (isWon(node.tubes)) {
        const path = [];
        for (let n = node; n.parent; n = n.parent) path.push(n.move);
        return path.reverse();
      }
      if (++nodes > maxNodes) break;
      if ((nodes & 127) === 0 && performance.now() - t0 > maxMs) break;
      for (const m of Rules.moves(node.tubes, true)) {
        const next = clone(node.tubes);
        Rules.apply(next, m.from, m.to);
        const k = this.key(next), g = node.g + 1, prev = seen.get(k);
        if (prev !== undefined && prev <= g) continue;
        seen.set(k, g);
        heap.push({ tubes: next, g, f: g + 3 * this.heuristic(next), parent: node, move: m });
      }
    }
    return null;
  }
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function levelParams(level) {
  const colors = Math.min(3 + Math.floor((level - 1) / 4), PALETTE.length);
  const steps = Math.min(40 + colors * 12 + level * 2, 420);
  return { colors, steps };
}

/* Levels are built by scrambling a solved board with *reverse* pours, so every
   level is solvable by construction. The solver double-checks it afterwards. */
function scramble(tubes, rng, steps) {
  const minEmpty = CONFIG.startEmptyTubes;
  const budget = steps + 500;
  for (let s = 0; s < budget; s++) {
    if (s >= steps && countEmpty(tubes) >= minEmpty) break;
    const empties = countEmpty(tubes);
    const moves = [];
    for (let y = 0; y < tubes.length; y++) {
      const Y = tubes[y];
      if (!Y.length) continue;
      const c = topOf(Y);
      // The matching forward move must be legal: what remains in Y must be empty or end in c.
      if (Y.length > 1 && Y[Y.length - 2] !== c) continue;
      for (let x = 0; x < tubes.length; x++) {
        if (x === y) continue;
        const X = tubes[x];
        if (X.length >= CAP) continue;
        if (X.length) { if (topOf(X) === c) continue; }       // only moves that mix colors
        else {
          if (Y.length === 1) continue;                        // pointless relocation
          if (empties - 1 < 1) continue;                       // keep one tube free as workspace
        }
        moves.push([y, x]);
      }
    }
    if (!moves.length) break;
    const [y, x] = moves[Math.floor(rng() * moves.length)];
    tubes[x].push(tubes[y].pop());
  }
}

function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}
const mixScore = tubes => tubes.reduce((s, t) => {
  for (let i = 1; i < t.length; i++) if (t[i] !== t[i - 1]) s++;
  return s;
}, 0);

const levelCache = new Map();
function generateLevel(level) {
  if (levelCache.has(level)) {
    const c = levelCache.get(level);
    return { tubes: clone(c.tubes), par: c.par };
  }
  const { colors, steps } = levelParams(level);
  const candidates = [];
  for (let attempt = 0; attempt < 40 && candidates.length < 5; attempt++) {
    const rng = mulberry32(level * 7919 + attempt * 104729 + 17);
    const tubes = [];
    for (let c = 0; c < colors; c++) tubes.push(new Array(CAP).fill(c));
    for (let e = 0; e < CONFIG.startEmptyTubes; e++) tubes.push([]);
    scramble(tubes, rng, steps);
    if (countEmpty(tubes) < CONFIG.startEmptyTubes || isWon(tubes)) continue;
    shuffleInPlace(tubes, rng);
    candidates.push({ tubes, score: mixScore(tubes) });
  }
  candidates.sort((a, b) => b.score - a.score);

  let chosen = null;
  for (const c of candidates) {
    const path = Solver.solve(clone(c.tubes), { maxNodes: 25000, maxMs: 120 });
    if (path) { chosen = { tubes: c.tubes, par: path.length }; break; }
  }
  if (!chosen) {
    const c = candidates[0] || { tubes: fallbackLevel(colors) };
    chosen = { tubes: c.tubes, par: Math.round(colors * 3.5) };
  }
  levelCache.set(level, chosen);
  return { tubes: clone(chosen.tubes), par: chosen.par };
}

/* Extremely unlikely last resort: a hand-made easy board. */
function fallbackLevel(colors) {
  const tubes = [];
  for (let c = 0; c < colors; c++) tubes.push(new Array(CAP).fill(c));
  tubes.push([], []);
  Rules.apply(tubes, 0, colors); tubes[1].push(tubes[colors].pop());
  return tubes;
}

/* --------------------------------------------- 6. GAME STATE & RENDERING */
let tubes = [], tubeEls = [];
let currentLevel = 1, par = null;
let moves = 0, history = [];
let selected = -1;
let paused = false, won = false, playing = false;
/* Pour animations run concurrently. The model (`tubes`) changes the instant a move is made;
   `visTubes` is what the DOM currently shows, and only catches up when a pour animation ends.
   Animations touching the same tube are chained (tubeTail) so they never overlap on it. */
let visTubes = [], tubeTail = [], activeTasks = 0, animEpoch = 0;
let celebrate = null, celebrateTimer = 0;
let hintMove = null, hintTimer = 0, hintBusy = false;
let elapsed = 0, runStart = 0;
let currentScreen = 'menu';

const currentElapsed = () => elapsed + (runStart ? performance.now() - runStart : 0);
const stopClock = () => { if (runStart) { elapsed += performance.now() - runStart; runStart = 0; } };
const startClock = () => { if (!runStart) runStart = performance.now(); };

function makeLayer(color) {
  const d = make('layer');
  d.style.setProperty('--c', PALETTE[color]);
  return d;
}

/* (Re)build the inside of a tube element from an array of colors. */
function fillTubeEl(el, tube) {
  const vial = make('vial'), liquid = make('liquid');
  tube.forEach(c => liquid.appendChild(makeLayer(c)));
  vial.appendChild(liquid);
  while (el.firstChild) el.removeChild(el.firstChild);
  el.appendChild(vial);
  el.appendChild(make('shine'));
  const done = isDone(tube);
  el.classList.toggle('done', done);
  if (done) {
    const cap = make('cap');
    cap.style.setProperty('--c', PALETTE[tube[0]]);
    el.appendChild(cap);
  }
}

function buildTubeEl(tube, index) {
  const el = make('tube');
  el.dataset.i = index;
  fillTubeEl(el, tube);
  return el;
}

/* Drop every in-flight pour (they are cosmetic) and make the drawn state equal the model again.
   Callers re-render straight afterwards. */
function resetAnimations() {
  animEpoch++;
  tubeTail = [];
  activeTasks = 0;
  visTubes = clone(tubes);
  document.querySelectorAll('.stream').forEach(el => el.remove());
  if (celebrate) fireCelebrate();
}

function render(intro) {
  const board = $('board');
  const W = board.clientWidth, H = board.clientHeight;
  if (!board || W <= 0 || H <= 0) return;

  const n = tubes.length;
  const perRow = n <= 6 ? n : Math.ceil(n / 2);
  const rows = Math.ceil(n / perRow);
  const gx = W < 380 ? 10 : 14;
  const gy = clamp(H * 0.05, 18, 30);
  let tw = Math.min(74, (W - 16 - gx * (perRow - 1)) / perRow);
  const availH = (H - 20 - gy * (rows - 1)) / rows;
  let th = Math.min(tw * 3.3, availH);
  tw = Math.min(tw, th / 2.7);
  tw = Math.max(24, tw); th = Math.max(80, th);
  board.style.setProperty('--tw', tw.toFixed(1) + 'px');
  board.style.setProperty('--th', th.toFixed(1) + 'px');
  board.style.setProperty('--gx', gx + 'px');
  board.style.setProperty('--gy', gy + 'px');

  board.innerHTML = '';
  tubeEls = [];
  let idx = 0;
  for (let r = 0; r < rows; r++) {
    const row = make('row');
    const count = Math.min(perRow, n - idx);
    for (let k = 0; k < count; k++, idx++) {
      const el = buildTubeEl(tubes[idx], idx);
      if (intro) {
        el.classList.add('enter');
        el.style.setProperty('--n', idx);
        el.addEventListener('animationend', e => { if (e.target === el) el.classList.remove('enter'); }, { once: true });
      }
      tubeEls[idx] = el;
      row.appendChild(el);
    }
    board.appendChild(row);
  }
  if (selected >= 0 && tubeEls[selected]) tubeEls[selected].classList.add('selected');
  applyHintClasses();
}

function queueRender() {
  if (currentScreen !== 'game') return;
  resetAnimations(); // layout changed: restart drawing from the true state
  requestAnimationFrame(() => render(false));
}

function updateHUD() {
  $('hud-level').textContent = currentLevel;
  $('hud-moves').textContent = moves;
  $('btn-undo').disabled = history.length === 0;
}
function bumpMoves() {
  const m = $('hud-moves');
  m.classList.remove('bump'); void m.offsetWidth; m.classList.add('bump');
}

/* --- saving the level in progress (so the player can close the browser and resume) --- */
function saveProgress() {
  if (!playing || won) return;
  Store.data.current = {
    level: currentLevel, tubes: clone(tubes), moves, par,
    history: history.slice(-200).map(h => ({ tubes: clone(h.tubes), moves: h.moves })),
    elapsed: Math.round(currentElapsed())
  };
  Store.save();
}
function validSavedState(s) {
  if (!s || !Array.isArray(s.tubes) || !s.tubes.length) return false;
  const counts = {};
  for (const t of s.tubes) {
    if (!Array.isArray(t) || t.length > CAP) return false;
    for (const c of t) {
      if (!Number.isInteger(c) || c < 0 || c >= PALETTE.length) return false;
      counts[c] = (counts[c] || 0) + 1;
    }
  }
  return Object.values(counts).every(n => n === CAP) && countEmpty(s.tubes) >= 1;
}

function startLevel(level, fresh) {
  currentLevel = clamp(level, 1, CONFIG.totalLevels);
  const saved = Store.data.current;
  if (!fresh && saved && saved.level === currentLevel && validSavedState(saved)) {
    tubes = clone(saved.tubes);
    moves = saved.moves || 0;
    par = saved.par || null;
    history = (saved.history || []).filter(h => h && Array.isArray(h.tubes)).map(h => ({ tubes: clone(h.tubes), moves: h.moves || 0 }));
    elapsed = saved.elapsed || 0;
  } else {
    const lv = generateLevel(currentLevel);
    tubes = lv.tubes; par = lv.par;
    moves = 0; history = []; elapsed = 0;
    Store.data.current = null;
  }
  selected = -1; won = false; paused = false;
  celebrate = null; clearTimeout(celebrateTimer);
  playing = true;
  resetAnimations();
  clearHint();
  closeAllModals();
  showScreen('game');
  updateHUD();
  runStart = 0; startClock();
  requestAnimationFrame(() => render(true));
  saveProgress();
}

function leaveGame() {
  if (playing && !won) { stopClock(); saveProgress(); }
  playing = false; paused = false; selected = -1;
  resetAnimations();
  clearHint();
}

/* --- tapping tubes --- */
function onTubeTap(i) {
  if (paused || won || !playing || !tubeEls[i]) return;
  clearHint();
  if (selected === -1) {
    if (!tubes[i].length) return;
    selected = i;
    tubeEls[i].classList.add('selected');
    Sound.select(); Haptics.tap();
  } else if (selected === i) {
    tubeEls[i].classList.remove('selected');
    selected = -1;
    Sound.deselect();
  } else {
    const from = selected;
    if (Rules.canPour(tubes, from, i)) {
      doPour(from, i);
    } else {
      tubeEls[from].classList.remove('selected');
      selected = -1;
      Sound.error(); Haptics.error();
      const el = tubeEls[i];
      el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
    }
  }
}

/* Validates nothing (onTubeTap already did); updates the real state immediately, then queues the animation. */
function doPour(a, b) {
  const n = Rules.count(tubes, a, b);
  const color = topOf(tubes[a]);
  history.push({ tubes: clone(tubes), moves });
  Rules.apply(tubes, a, b);
  moves++;
  if (tubeEls[a]) tubeEls[a].classList.remove('selected');
  selected = -1;
  updateHUD(); bumpMoves();
  Haptics.pour();
  saveProgress();
  scheduleAnimation(a, b, n, color);
  if (isWon(tubes)) winLevel();   // progress is stored now; the celebration waits for the pours to finish
}

/* Queue the visual side of a move. It starts once every earlier animation that uses tube a or b is done,
   so one tube never has two animations at once, while pours between other tubes run in parallel. */
function scheduleAnimation(a, b, n, color) {
  const epoch = animEpoch;
  const alive = () => epoch === animEpoch;
  activeTasks++;
  const task = Promise.all([tubeTail[a], tubeTail[b]])
    .then(async () => {
      if (!alive()) return;
      await animatePour(a, b, n, color, alive);
      if (!alive()) return;
      // Commit: the drawn tubes now catch up with the model for this move.
      Rules.apply(visTubes, a, b);
      if (tubeEls[a]) fillTubeEl(tubeEls[a], visTubes[a]);
      if (tubeEls[b]) {
        fillTubeEl(tubeEls[b], visTubes[b]);
        if (isDone(visTubes[b])) {
          Sound.tubeDone();
          const el = tubeEls[b];
          el.classList.add('pop');
          el.addEventListener('animationend', () => el.classList.remove('pop'), { once: true });
          const cap = el.querySelector('.cap');
          if (cap) cap.classList.add('drop');
        }
      }
    })
    .catch(() => { /* animation is cosmetic; the model is already correct */ })
    .then(() => {
      if (!alive()) return;
      if (--activeTasks === 0) onAnimationsIdle();
    });
  tubeTail[a] = tubeTail[b] = task;
}

function onAnimationsIdle() {
  if (celebrate) { fireCelebrate(); return; }
  if (won || !playing) return;
  if (Rules.moves(tubes, false).length === 0) {
    toast('No moves left — try Undo or Restart');
    const u = $('btn-undo'); u.classList.remove('attn'); void u.offsetWidth; u.classList.add('attn');
  }
}

function fireCelebrate() {
  const fn = celebrate; celebrate = null;
  if (fn) fn();
}

/* Resolves when the animation ends. The timer is a safety net (hidden tab, cancelled animation)
   so a queued pour can never get stuck forever. */
const waitFor = anim => new Promise(res => {
  let done = false;
  const finish = () => { if (!done) { done = true; res(); } };
  anim.onfinish = finish; anim.oncancel = finish;
  let total = 400;
  try { total = anim.effect.getComputedTiming().endTime + 300; } catch (e) { /* default */ }
  setTimeout(finish, total);
});

/* Animates the DOM for one pour: lift + tilt the source over the destination, stream liquid across,
   drain/fill layers, return. It never touches game state. At the start the source/destination elements
   show exactly the state the model had before this move (earlier animations on them are finished). */
async function animatePour(a, b, n, color, alive) {
  const src = tubeEls[a], dst = tubeEls[b], board = $('board');
  if (!src || !dst || !HAS_WAAPI) return;
  const anims = [];
  // When the player taps faster than the pours play, later pours speed up so the drawing never lags far behind.
  const speed = Math.min(2.5, 1 + Math.max(0, activeTasks - 2) * 0.35);
  const run = (el, frames, o) => {
    const opts = Object.assign({}, o, { duration: o.duration / speed });
    if (o.delay) opts.delay = o.delay / speed;
    const an = el.animate(frames, opts); anims.push(an); return waitFor(an);
  };
  let stream = null;
  try {
    const H = src.offsetHeight, Wd = src.offsetWidth;
    const dstW = dst.offsetWidth;
    const srcCx = src.offsetLeft + Wd / 2, srcCy = src.offsetTop + H / 2;
    const dstCx = dst.offsetLeft + dstW / 2, dstTop = dst.offsetTop;

    const side = srcCx < dstCx ? 1 : srcCx > dstCx ? -1 : (dstCx > board.clientWidth / 2 ? 1 : -1);
    const deg = 62, th = deg * Math.PI / 180;
    const lipX = dstCx - side * dstW * 0.18;
    const lipY = dstTop - 6;
    const cx = lipX - side * (Wd / 2 * Math.cos(th) + H / 2 * Math.sin(th));
    const cy = lipY - (Wd / 2 * Math.sin(th) - H / 2 * Math.cos(th));
    const dx = cx - srcCx, dy = cy - srcCy;
    const lift = H * 0.13;
    const pose = `translate(${dx}px, ${dy}px) rotate(${side * deg}deg)`;
    const EASE = 'cubic-bezier(.4, 0, .2, 1)';

    src.style.zIndex = 40;
    src.classList.add('pouring');   // taps pass through the tilted tube to whatever is under it

    // 1. lift and tilt over the destination
    await run(src, [{ transform: `translate(0px, ${-lift}px) rotate(0deg)` }, { transform: pose }],
      { duration: 340, easing: EASE, fill: 'forwards' });
    if (!alive()) return;

    // 2. liquid stream
    stream = make('stream');
    const sw = Math.max(6, Math.round(dstW * 0.16));
    stream.style.setProperty('--c', PALETTE[color]);
    stream.style.left = (lipX - sw / 2) + 'px';
    stream.style.top = lipY + 'px';
    stream.style.width = sw + 'px';
    stream.style.height = Math.max(10, dst.offsetTop + dst.offsetHeight - 8 - lipY) + 'px';
    board.appendChild(stream);
    Sound.pour(n);
    await run(stream, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], { duration: 130, fill: 'forwards' });
    if (!alive()) return;

    // 3. drain the source (top layer first) while filling the destination
    const dur = 260 + n * 170, per = dur / n;
    const srcLayers = src.querySelectorAll('.layer');
    const dstLiquid = dst.querySelector('.liquid');
    const waits = [];
    for (let k = 0; k < n; k++) {
      const layer = srcLayers[srcLayers.length - 1 - k];
      if (layer) waits.push(run(layer, [{ height: '25%' }, { height: '0%' }],
        { duration: per, delay: k * per, easing: 'ease-in-out', fill: 'forwards' }));
      const add = makeLayer(color);
      add.style.height = '0%';
      dstLiquid.appendChild(add);
      waits.push(run(add, [{ height: '0%' }, { height: '25%' }],
        { duration: per, delay: k * per, easing: 'ease-in-out', fill: 'forwards' }));
    }
    await Promise.all(waits);
    if (!alive()) return;

    // 4. retract the stream and return the tube
    await run(stream, [{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' });
    stream.remove(); stream = null;
    if (!alive()) return;
    await run(src, [{ transform: pose }, { transform: 'translate(0px, 0px) rotate(0deg)' }],
      { duration: 300, easing: 'cubic-bezier(.34, 1.3, .64, 1)', fill: 'forwards' });
  } finally {
    // Always leave the elements clean; the caller then redraws the two tubes from the state.
    anims.forEach(an => { try { an.cancel(); } catch (e) { /* ignored */ } });
    if (stream) stream.remove();
    src.style.zIndex = '';
    src.classList.remove('pouring');
  }
}

/* --- undo / hint --- */
function undo() {
  if (paused || won || !history.length) return;
  const snap = history.pop();
  tubes = clone(snap.tubes); moves = snap.moves;
  selected = -1;
  clearHint();
  resetAnimations();   // cut any pours still playing; the redraw below shows the restored state
  render(false);
  updateHUD();
  Sound.undo();
  saveProgress();
}

function applyHintClasses() {
  if (!hintMove) return;
  if (tubeEls[hintMove.from]) tubeEls[hintMove.from].classList.add('hint-from');
  if (tubeEls[hintMove.to]) tubeEls[hintMove.to].classList.add('hint-to');
}
function clearHint() {
  clearTimeout(hintTimer);
  hintMove = null;
  tubeEls.forEach(el => el && el.classList.remove('hint-from', 'hint-to'));
}

function fallbackHint() {
  let ms = Rules.moves(tubes, true);
  if (!ms.length) ms = Rules.moves(tubes, false);
  if (!ms.length) return null;
  const score = m => (tubes[m.to].length ? 2 : 0) - (isUniform(tubes[m.from]) ? 1 : 0);
  ms.sort((x, y) => score(y) - score(x));
  const best = score(ms[0]);
  const pool = ms.filter(m => score(m) === best);
  return pool[Math.floor(Math.random() * pool.length)];
}

function hint() {
  if (paused || won || !playing || hintBusy) return;
  const give = () => {
    hintBusy = true;
    if (selected >= 0) { tubeEls[selected].classList.remove('selected'); selected = -1; }
    clearHint();
    setTimeout(() => {
      const path = Solver.solve(clone(tubes), { maxNodes: 40000, maxMs: 350 });
      const mv = (path && path.length) ? path[0] : fallbackHint();
      hintBusy = false;
      if (!mv) { toast('No moves left — try Undo'); return; }
      hintMove = mv;
      applyHintClasses();
      Sound.hint();
      hintTimer = setTimeout(clearHint, 3500);
    }, 20);
  };
  if (CONFIG.ads.hintsRequireRewardedAd) AdManager.requestRewardedHint(give, () => toast('Hint unavailable right now'));
  else give();
}

/* --- pause --- */
function pauseGame() {
  if (!playing || won || paused || currentScreen !== 'game') return;
  paused = true; stopClock(); saveProgress();
  openModal('pause');
}
function resumeGame() {
  closeModal('pause');
  paused = false;
  if (playing && !won) startClock();
}

/* --- winning --- */
function calcStars(m, p) {
  const base = p || 1;
  if (m <= Math.ceil(base * 1.35) + 1) return 3;
  if (m <= Math.ceil(base * 2) + 3) return 2;
  return 1;
}
const fmtTime = ms => { const s = Math.round(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

function winLevel() {
  won = true; playing = false; selected = -1;
  stopClock();
  const d = Store.data, lvl = currentLevel;
  const stars = calcStars(moves, par);
  const prevBest = d.best[lvl];
  d.best[lvl] = prevBest ? Math.min(prevBest, moves) : moves;
  d.stars[lvl] = Math.max(d.stars[lvl] || 0, stars);
  d.unlocked = Math.max(d.unlocked, Math.min(CONFIG.totalLevels, lvl + 1));
  d.current = null;
  Store.save();
  celebrate = () => {
    Sound.win(); Haptics.win(); Confetti.burst();
    clearTimeout(celebrateTimer);
    celebrateTimer = setTimeout(() => showComplete(stars, elapsed, prevBest), 800);
  };
  if (activeTasks === 0) fireCelebrate();   // otherwise onAnimationsIdle() fires it
}

function showComplete(stars, timeMs, prevBest) {
  const lvl = currentLevel;
  $('cmp-level').textContent = 'Level ' + lvl;
  $('cmp-moves').textContent = moves;
  $('cmp-time').textContent = fmtTime(timeMs);
  $('cmp-best').textContent = Store.data.best[lvl];
  $('cmp-newbest').hidden = !(prevBest !== undefined && moves < prevBest);
  document.querySelectorAll('#cmp-stars .star').forEach((s, i) => {
    s.classList.remove('on'); void s.getBoundingClientRect();
    if (i < stars) { s.style.setProperty('--sd', (0.25 + i * 0.22) + 's'); s.classList.add('on'); }
  });
  const last = lvl >= CONFIG.totalLevels;
  $('cmp-title').textContent = last ? 'All Levels Done!' : 'Level Complete!';
  $('btn-next').hidden = last;
  openModal('complete');
}

function nextLevel() {
  const done = currentLevel;
  closeModal('complete');
  AdManager.maybeShowInterstitial(done, () => {
    if (done < CONFIG.totalLevels) startLevel(done + 1, true);
    else openLevels();
  });
}

/* --- confetti --- */
const Confetti = {
  raf: 0,
  burst() {
    const cv = $('confetti');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = window.innerWidth, H = window.innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d');
    ctx.scale(dpr, dpr);
    const parts = Array.from({ length: 150 }, () => ({
      x: Math.random() * W, y: -20 - Math.random() * H * 0.6,
      vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 4,
      s: 6 + Math.random() * 8, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.3,
      c: PALETTE[(Math.random() * PALETTE.length) | 0]
    }));
    cancelAnimationFrame(this.raf);
    const step = () => {
      ctx.clearRect(0, 0, W, H);
      let alive = 0;
      for (const p of parts) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.04; p.r += p.vr;
        if (p.y < H + 20) {
          alive++;
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
          ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6);
          ctx.restore();
        }
      }
      if (alive) this.raf = requestAnimationFrame(step); else ctx.clearRect(0, 0, W, H);
    };
    step();
  }
};

/* ------------------------------------------------ 7. SCREENS, MODALS, UI */
let toastTimer = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

function showScreen(name) {
  currentScreen = name;
  ['menu', 'levels', 'game'].forEach(s => $('screen-' + s).classList.toggle('active', s === name));
  if (name === 'menu') refreshMenu();
}

function openModal(name) { $('modal-' + name).classList.add('open'); }
function closeModal(nameOrEl) {
  const el = typeof nameOrEl === 'string' ? $('modal-' + nameOrEl) : nameOrEl;
  if (el) el.classList.remove('open');
}
function closeAllModals() { document.querySelectorAll('.modal.open').forEach(m => m.classList.remove('open')); }

function refreshMenu() {
  const d = Store.data;
  const done = Object.keys(d.stars).length;
  let stars = 0; for (const k in d.stars) stars += d.stars[k];
  $('menu-level').textContent = d.unlocked;
  $('menu-stars').textContent = stars;
  $('menu-stars-max').textContent = CONFIG.totalLevels * 3;
  $('menu-done').textContent = done;
  $('menu-total').textContent = CONFIG.totalLevels;
  $('menu-bar').style.width = (done / CONFIG.totalLevels * 100) + '%';
}

function renderMenuTubes() {
  const box = $('menu-tubes');
  box.innerHTML = '';
  [[0, 0, 2, 4], [2, 3, 3, 1], [4, 1, 1, 0]].forEach((t, i) => box.appendChild(buildTubeEl(t, i)));
}

function buildBubbles() {
  const box = $('bubbles');
  for (let i = 0; i < 14; i++) {
    const s = make('', 'span');
    const size = 18 + Math.random() * 46;
    s.style.cssText = `width:${size}px;height:${size}px;left:${Math.random() * 100}%;` +
      `--c:${PALETTE[i % PALETTE.length]};--dx:${(Math.random() - 0.5) * 80}px;` +
      `animation-duration:${9 + Math.random() * 12}s;animation-delay:${-Math.random() * 20}s`;
    box.appendChild(s);
  }
}

function openLevels() {
  const grid = $('level-grid'), d = Store.data;
  grid.innerHTML = '';
  for (let l = 1; l <= CONFIG.totalLevels; l++) {
    const b = make('lvl', 'button');
    b.dataset.level = l;
    const locked = l > d.unlocked, st = d.stars[l] || 0;
    if (locked) {
      b.classList.add('locked');
      b.innerHTML = '<svg class="ic"><use href="#i-lock"/></svg>';
      b.setAttribute('aria-label', 'Level ' + l + ' locked');
    } else {
      if (st) b.classList.add('cleared');
      if (l === d.unlocked && !st) b.classList.add('current');
      let stars = '';
      for (let i = 1; i <= 3; i++) stars += i <= st ? '<em>★</em>' : '★';
      b.innerHTML = `<b>${l}</b><span class="mini-stars">${stars}</span>`;
    }
    grid.appendChild(b);
  }
  showScreen('levels');
  const cur = grid.querySelector('.current') || grid.querySelector('.cleared:last-of-type');
  if (cur) grid.scrollTop = Math.max(0, cur.offsetTop - grid.clientHeight / 2 + cur.offsetHeight / 2);
}

function updateSoundIcons() {
  const href = Store.data.settings.sound ? '#i-sound-on' : '#i-sound-off';
  document.querySelectorAll('[data-sound-icon] use').forEach(u => u.setAttribute('href', href));
  document.querySelectorAll('[data-switch="sound"]').forEach(s => s.setAttribute('aria-checked', String(Store.data.settings.sound)));
  document.querySelectorAll('[data-switch="vibration"]').forEach(s => s.setAttribute('aria-checked', String(Store.data.settings.vibration)));
}

function toggleSound() {
  Store.data.settings.sound = !Store.data.settings.sound;
  Store.save(); updateSoundIcons();
  if (Store.data.settings.sound) Sound.click();
}
function toggleVibration() {
  Store.data.settings.vibration = !Store.data.settings.vibration;
  Store.save(); updateSoundIcons();
  Haptics.tap();
}
function resetProgress() {
  const settings = Store.data.settings;
  Store.data = Store.defaults();
  Store.data.settings = settings;
  Store.save();
  levelCache.clear();
  closeAllModals();
  refreshMenu();
  toast('Progress reset');
}

function restartLevel() {
  startLevel(currentLevel, true);
}

const ACTIONS = {
  'play': () => startLevel(Store.data.unlocked, false),
  'open-levels': openLevels,
  'back-menu': () => showScreen('menu'),
  'toggle-sound': toggleSound,
  'toggle-vibration': toggleVibration,
  'open-settings': () => openModal('settings'),
  'close-modal': el => closeModal(el.closest('.modal')),
  'pause': pauseGame,
  'resume': resumeGame,
  'undo': undo,
  'restart': restartLevel,
  'hint': hint,
  'next': nextLevel,
  'replay': () => startLevel(currentLevel, true),
  'to-levels': () => { closeAllModals(); leaveGame(); openLevels(); },
  'to-menu': () => { closeAllModals(); leaveGame(); showScreen('menu'); },
  'reset-ask': () => openModal('confirm'),
  'reset-yes': resetProgress
};

function ripple(btn, e) {
  const r = btn.getBoundingClientRect();
  const size = Math.max(r.width, r.height);
  const d = make('ripple', 'span');
  d.style.width = d.style.height = size + 'px';
  d.style.left = (e.clientX - r.left - size / 2) + 'px';
  d.style.top = (e.clientY - r.top - size / 2) + 'px';
  btn.appendChild(d);
  setTimeout(() => d.remove(), 600);
}

/* Which tube slot is at this point? Uses layout positions, which ignore the pour transforms. */
function tubeAtPoint(x, y) {
  const br = $('board').getBoundingClientRect();
  for (let i = 0; i < tubeEls.length; i++) {
    const el = tubeEls[i];
    if (!el) continue;
    const l = br.left + el.offsetLeft - 4, t = br.top + el.offsetTop - 14;
    if (x >= l && x <= l + el.offsetWidth + 8 && y >= t && y <= t + el.offsetHeight + 22) return i;
  }
  return -1;
}

function setAppHeight() {
  document.documentElement.style.setProperty('--app-h', window.innerHeight + 'px');
}

function init() {
  Store.load();
  setAppHeight();
  buildBubbles();
  renderMenuTubes();
  refreshMenu();
  updateSoundIcons();
  AdManager.init();

  document.addEventListener('click', e => {
    const lvl = e.target.closest('.lvl[data-level]');
    if (lvl) { Sound.click(); startLevel(parseInt(lvl.dataset.level, 10), false); return; }
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    const fn = ACTIONS[btn.dataset.action];
    if (fn) { Sound.click(); fn(btn); }
  });

  $('board').addEventListener('click', e => {
    const t = e.target.closest('.tube');
    if (t) { onTubeTap(parseInt(t.dataset.i, 10)); return; }
    const i = tubeAtPoint(e.clientX, e.clientY);   // e.g. the empty slot of a tube that is mid-pour
    if (i >= 0) onTubeTap(i);
  });

  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn, .icon-btn, .lvl:not(.locked)');
    if (b) ripple(b, e);
  });

  window.addEventListener('resize', () => { setAppHeight(); queueRender(); });
  window.addEventListener('orientationchange', () => setTimeout(() => { setAppHeight(); queueRender(); }, 250));
  if (typeof ResizeObserver === 'function') new ResizeObserver(queueRender).observe($('board'));

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (playing && !won && !paused && currentScreen === 'game') pauseGame();
      saveProgress();
    }
  });
  window.addEventListener('pagehide', saveProgress);
}

document.addEventListener('DOMContentLoaded', init);
})();
