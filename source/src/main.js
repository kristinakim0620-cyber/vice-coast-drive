import * as THREE from 'three';
import { Track, wrapDelta, angleDiff, ROAD_HALF_WIDTH, SIDEWALK_WIDTH } from './track.js';
import { createSky } from './sky.js';
import { createWorld } from './world.js';
import { Car } from './car.js';
import { createCrowd } from './crowd.js';
import { createBeachLife } from './beach.js';
import { detectLang, normalizeLang, storeLang, t, zoneNameFor, applyStaticLanguage } from './i18n.js';

window.__VICE_ERRORS__ = [];
window.addEventListener('error', (event) => {
  window.__VICE_ERRORS__.push(String(event.message || event.error || 'error'));
});
window.addEventListener('unhandledrejection', (event) => {
  window.__VICE_ERRORS__.push(String(event.reason || 'unhandled rejection'));
});

const $ = (id) => document.getElementById(id);
const BEST_KEY = 'vice-coast-drive.best.v1';
const ZERO_INPUT = Object.freeze({ throttle: false, brake: false, steer: 0, handbrake: false });

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--.---';
  const totalMs = Math.round(seconds * 1000);
  const m = Math.floor(totalMs / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    const final = typeof data === 'number' ? data : data.final;
    if (!Number.isFinite(final) || final <= 0) return null;
    return {
      final,
      raw: Number.isFinite(data.raw) ? data.raw : final,
      resets: Number.isFinite(data.resets) ? data.resets : 0,
      date: data.date || null,
    };
  } catch {
    return null;
  }
}

function saveBest(entry) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(entry));
  } catch {
    /* storage can be unavailable in private mode; best stays in memory */
  }
}

function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v));
}

/* ====================================================================== minimap */
function createMinimap(track, canvas) {
  const size = 440;
  const ctx = canvas.getContext('2d');
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < track.count; i++) {
    minX = Math.min(minX, track.x[i]);
    maxX = Math.max(maxX, track.x[i]);
    minZ = Math.min(minZ, track.z[i]);
    maxZ = Math.max(maxZ, track.z[i]);
  }
  const pad = 34;
  const scale = Math.min((size - pad * 2) / (maxX - minX), (size - pad * 2) / (maxZ - minZ));
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  const toMap = (x, z) => [size / 2 + (x - midX) * scale, size / 2 + (z - midZ) * scale];

  const base = document.createElement('canvas');
  base.width = size;
  base.height = size;
  const b = base.getContext('2d');

  // soft ocean-side tint
  const bg = b.createLinearGradient(0, 0, 0, size);
  bg.addColorStop(0, 'rgba(17,20,58,0.35)');
  bg.addColorStop(0.55, 'rgba(17,31,64,0.2)');
  bg.addColorStop(1, 'rgba(10,63,74,0.33)');
  b.fillStyle = bg;
  b.fillRect(0, 0, size, size);

  b.save();
  b.strokeStyle = 'rgba(255,255,255,0.035)';
  b.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    b.beginPath();
    b.moveTo(0, (size / 6) * i);
    b.lineTo(size, (size / 6) * i);
    b.stroke();
    b.beginPath();
    b.moveTo((size / 6) * i, 0);
    b.lineTo((size / 6) * i, size);
    b.stroke();
  }
  b.restore();

  const tracePath = (from, to, step = 10) => {
    b.beginPath();
    const i0 = Math.floor(from * track.count);
    const i1 = Math.ceil(to * track.count);
    let first = true;
    for (let i = i0; i <= i1; i += step) {
      const idx = ((i % track.count) + track.count) % track.count;
      const [px, py] = toMap(track.x[idx], track.z[idx]);
      if (first) {
        b.moveTo(px, py);
        first = false;
      } else b.lineTo(px, py);
    }
  };

  // dark outline + road bed
  tracePath(0, 1, 8);
  b.closePath();
  b.lineJoin = 'round';
  b.lineCap = 'round';
  b.strokeStyle = 'rgba(3,4,16,0.72)';
  b.lineWidth = 24;
  b.stroke();
  b.strokeStyle = 'rgba(255,255,255,0.17)';
  b.lineWidth = 14;
  b.stroke();

  // zone colours from the same centerline data
  const zoneDefs = [
    { a: 0.0, b: 0.3, color: '#ffb36b' },
    { a: 0.3, b: 0.6, color: '#ff62b6' },
    { a: 0.6, b: 1.0, color: '#56e0d2' },
  ];
  for (const z of zoneDefs) {
    tracePath(z.a, z.b, 6);
    b.strokeStyle = z.color;
    b.globalAlpha = 0.9;
    b.lineWidth = 5;
    b.stroke();
    b.globalAlpha = 1;
  }

  // tiny zone letters
  b.font = '800 20px "Avenir Next Condensed", "Arial Narrow", sans-serif';
  b.textAlign = 'center';
  b.textBaseline = 'middle';
  const labelAt = (t, text, color) => {
    const p = track.sampleAt(t * track.length);
    const [px, py] = toMap(p.x - p.lx * 24, p.z - p.lz * 24);
    b.fillStyle = color;
    b.globalAlpha = 0.78;
    b.fillText(text, px, py);
    b.globalAlpha = 1;
  };
  labelAt(0.105, 'A', '#ffcf92');
  labelAt(0.45, 'B', '#ff9bd2');
  labelAt(0.79, 'C', '#9df5ec');

  // start/finish tick
  const sp = track.sampleAt(track.startS);
  const [sx, sy] = toMap(sp.x, sp.z);
  const nx = sp.lx;
  const nz = sp.lz;
  b.save();
  b.lineCap = 'round';
  b.strokeStyle = 'rgba(95,244,230,0.95)';
  b.lineWidth = 7;
  b.shadowColor = 'rgba(95,244,230,0.9)';
  b.shadowBlur = 12;
  b.beginPath();
  b.moveTo(sx - nx * 11, sy - nz * 11);
  b.lineTo(sx + nx * 11, sy + nz * 11);
  b.stroke();
  b.restore();

  const cpPts = track.checkpoints.map((cp) => toMap(cp.x, cp.z));

  function draw({ x, z, heading, cpIndex, finished, elapsed, view }) {
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(base, 0, 0);

    // checkpoints
    for (let i = 0; i < cpPts.length; i++) {
      if (cpIndex < 0) break;
      const [px, py] = cpPts[i];
      const passed = i < cpIndex || finished;
      const next = i === cpIndex && !finished;
      if (next) {
        const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2);
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, 14 + pulse * 5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,196,90,0.16)';
        ctx.fill();
        ctx.strokeStyle = `rgba(255,205,110,${0.45 + 0.35 * pulse})`;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(px, py, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = '#ffd166';
        ctx.shadowColor = 'rgba(255,180,80,0.9)';
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#2c1535';
        ctx.font = '800 13px "SF Mono", "Menlo", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), px, py + 0.5);
        ctx.restore();
      } else if (passed) {
        ctx.beginPath();
        ctx.arc(px, py, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = '#5ff4e6';
        ctx.fill();
        ctx.strokeStyle = 'rgba(7,18,32,0.8)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(px - 3, py + 0.2);
        ctx.lineTo(px - 0.8, py + 2.4);
        ctx.lineTo(px + 3.4, py - 2.2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(9,12,34,0.9)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,244,232,0.62)';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,244,232,0.8)';
        ctx.font = '700 11px "SF Mono", "Menlo", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), px, py + 0.4);
      }
    }

    // car marker
    const [cx, cy] = toMap(x, z);
    const fx = Math.sin(heading);
    const fz = Math.cos(heading);
    const fl = Math.hypot(fx, fz) || 1;
    const fxn = fx / fl;
    const fzn = fz / fl;
    const rxn = -fzn;
    const rzn = fxn;
    if (view === 'cockpit') {
      // field-of-view wedge for the cockpit camera
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      const spread = 0.55;
      const dx1 = fx * Math.cos(spread) - fz * Math.sin(spread);
      const dz1 = fx * Math.sin(spread) + fz * Math.cos(spread);
      const dx2 = fx * Math.cos(-spread) - fz * Math.sin(-spread);
      const dz2 = fx * Math.sin(-spread) + fz * Math.cos(-spread);
      ctx.lineTo(cx + dx1 * 46, cy + dz1 * 46);
      ctx.lineTo(cx + dx2 * 46, cy + dz2 * 46);
      ctx.closePath();
      const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 48);
      grad.addColorStop(0, 'rgba(95,244,230,0.34)');
      grad.addColorStop(1, 'rgba(95,244,230,0)');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.shadowColor = 'rgba(255,110,180,0.9)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(cx + fxn * 17, cy + fzn * 17);
    ctx.lineTo(cx - fxn * 10 + rxn * 9, cy - fzn * 10 + rzn * 9);
    ctx.lineTo(cx - fxn * 4.5, cy - fzn * 4.5);
    ctx.lineTo(cx - fxn * 10 - rxn * 9, cy - fzn * 10 - rzn * 9);
    ctx.closePath();
    ctx.fillStyle = '#fff9f1';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#291237';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();

    return { carX: cx, carY: cy };
  }

  return { draw, size, toMap };
}

/* ====================================================================== boot */
async function boot() {
  const loading = $('loading');
  const fatal = $('fatal');
  const params = new URLSearchParams(location.search);
  const smashMode = params.get('mode') === 'smash' || location.hash === '#smash';
  let lang = detectLang(location.search);
  if (smashMode) {
    document.body.classList.add('mode-smash');
  }

  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

  const canvas = $('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' });
  const baseDpr = window.devicePixelRatio || 1;
  const qualityLevels = baseDpr > 1.05 ? [1, 0.86, 0.74, 0.62] : [1, 0.88, 0.76];
  let qualityIndex = 0;
  let qualityScale = 1;
  let adaptiveQuality = true;
  let pixelRatio = Math.min(baseDpr, 1.5) * qualityScale;
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.06, 5400);
  const track = new Track();
  const sky = createSky(scene);
  const world = createWorld(scene, renderer, track, sky, { barriers: !smashMode, raceProps: !smashMode });
  const car = new Car(scene, track);
  if (smashMode) car.latLimit = ROAD_HALF_WIDTH + SIDEWALK_WIDTH - 0.55;
  const crowdOptions = smashMode
    ? { obstacles: world.obstacles, startS: track.startS, gridS: track.gridS, lang }
    : {
        obstacles: world.obstacles,
        startS: track.startS,
        gridS: track.gridS,
        count: 72,
        startClusters: 4,
        startClusterSize: 3,
        startSpacing: 17,
        startSpread: 2.2,
        restClusters: 20,
        restClusterSize: 3,
        restStartOffset: 84,
        restSpread: 2.4,
      };
  if (crowdOptions.lang === undefined) crowdOptions.lang = lang;
  const crowd = createCrowd(scene, track, crowdOptions);
  const beachLife = smashMode ? null : createBeachLife(scene, track, { beachPoint: world.beachPoint, obstacles: world.obstacles, startS: track.startS });

  const L = track.length;
  const startS = track.startS;
  const checkpoints = track.checkpoints;

  // ------------------------------------------------------------ DOM refs
  const dom = {
    hud: $('hud'),
    hudTime: $('hud-time'),
    hudBest: $('hud-best'),
    cpCount: $('cp-count'),
    cpDots: Array.from($('cp-dots').children),
    penaltyChip: $('penalty-chip'),
    zoneName: $('zone-name'),
    zoneLabel: $('zone-label'),
    timingPanel: $('timing-panel'),
    viewLabel: $('view-label'),
    modeLabel: $('mode-label'),
    btnView: $('btn-view'),
    btnMode: $('btn-mode'),
    autoLabel: $('auto-label'),
    btnAuto: $('btn-auto'),
    btnAutoToggle: $('btn-auto-toggle'),
    autoToggleNote: $('auto-toggle-note'),
    btnPause: $('btn-pause'),
    wrongway: $('wrongway'),
    toast: $('toast'),
    announce: $('announce'),
    minimap: $('minimap'),
    speedValue: $('speed-value'),
    speedArc: $('speed-arc'),
    gearChip: $('gear-chip'),
    startOverlay: $('start-overlay'),
    btnStart: $('btn-start'),
    bestChipTime: $('best-chip-time'),
    bestChipNote: $('best-chip-note'),
    pauseOverlay: $('pause-overlay'),
    pauseTime: $('pause-time'),
    pauseCp: $('pause-cp'),
    pausePenalty: $('pause-penalty'),
    btnResume: $('btn-resume'),
    btnRestartPause: $('btn-restart-pause'),
    btnMenuPause: $('btn-menu-pause'),
    finishOverlay: $('finish-overlay'),
    resTime: $('res-time'),
    resPenalty: $('res-penalty'),
    resPenaltyNote: $('res-penalty-note'),
    resFinal: $('res-final'),
    resBest: $('res-best'),
    newBestBadge: $('new-best-badge'),
    btnAgain: $('btn-again'),
    btnMenuFinish: $('btn-menu-finish'),
    smashOverlay: $('smash-overlay'),
    btnSmashStart: $('btn-smash-start'),
    linkSmash: $('link-smash'),
    linkSmashBack: $('link-smash-back'),
    smashPedCount: $('smash-ped-count'),
    smashScore: $('smash-score'),
    smashCount: $('smash-count'),
    smashFar: $('smash-far'),
    smashTotal: $('smash-total'),
    smashPop: $('smash-pop'),
    smashHint: $('smash-hint'),
    pauseDesc: $('pause-desc'),
    pauseLabelA: $('pause-label-a'),
    pauseLabelB: $('pause-label-b'),
    pauseLabelC: $('pause-label-c'),
    brandTitle: document.querySelector('.brand-mini strong'),
    brandSub: document.querySelector('.brand-mini div span'),
    btnLang: $('btn-lang'),
    btnLangStart: $('btn-lang-start'),
    btnLangSmash: $('btn-lang-smash'),
    langLabel: $('lang-label'),
  };

  const minimap = createMinimap(track, dom.minimap);

  updateModeLinks();
  applyStaticLanguage(lang, smashMode);
  if (crowd) crowd.setLanguage(lang);
  updateLocalizedChrome();
  const pedChip = document.getElementById('smash-ped-count');
  if (pedChip && crowd) pedChip.textContent = String(crowd.count);
  if (smashMode) {
    dom.smashOverlay.classList.remove('is-hidden');
    dom.startOverlay.classList.add('is-hidden');
    dom.hud.classList.add('is-hidden');
  } else {
    dom.smashOverlay.classList.add('is-hidden');
  }

  // ------------------------------------------------------------ game state
  let state = 'menu';
  let pausedFrom = 'racing';
  let countdown = 3;
  let countdownShown = null;
  let goFlash = 0;
  let raceTime = 0;
  let cpIndex = 0;
  let resets = 0;
  let totalProgress = 0;
  let lastCheckpoint = { s: track.gridS, heading: track.poseAt(track.gridS).heading };
  let best = loadBest();
  let finishedData = null;
  let view = 'chase';
  let mode = 'dusk';
  let autoPilot = false;
  let timeScale = 1;
  let worldElapsed = 0;
  let toastTimer = 0;
  let lastCollisionToast = -10;
  let lastCtrl = ZERO_INPUT;
  let lastBraking = false;
  let lastReverse = false;
  let uiTimerText = '';
  let uiSpeedText = '';
  let uiSmashHits = '';
  let uiSmashFar = '';
  let uiSmashTotal = '';
  let lastZoneShown = -1;
  let firstFrame = true;
  let fpsAccum = 0;
  let fpsFrames = 0;
  let fpsAvg = 0;
  let realAccum = 0;
  let realFrames = 0;
  let realFps = 60;
  let lowFpsStreak = 0;
  let lastFrameTime = performance.now();

  // camera rig
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const desiredPos = new THREE.Vector3();
  const desiredLook = new THREE.Vector3();
  const carPosVec = new THREE.Vector3();
  const carFwdVec = new THREE.Vector3();
  let camFov = 48;
  let camSnap = true;
  let camMode = 'menu';
  let shake = 0;
  let lastShakeAt = -10;

  const keys = new Set();
  const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

  // ------------------------------------------------------------ helpers
  function updateModeLinks() {
    if (dom.linkSmash) dom.linkSmash.setAttribute('href', `${location.pathname}?mode=smash&lang=${lang}`);
    if (dom.linkSmashBack) dom.linkSmashBack.setAttribute('href', `${location.pathname}?lang=${lang}`);
  }

  function updateLocalizedChrome() {
    document.title = t(lang, smashMode ? 'docTitleSmash' : 'docTitleNormal');
    if (dom.brandTitle) dom.brandTitle.textContent = smashMode ? t(lang, 'brandSmash') : 'VICE COAST DRIVE';
    if (dom.brandSub) dom.brandSub.textContent = smashMode ? t(lang, 'brandSubSmash') : 'UNOFFICIAL FAN-MADE DEMO';
    if (dom.langLabel) dom.langLabel.textContent = t(lang, 'switchTo');
    updateModeLinks();
  }

  function setLanguage(next, persist = true) {
    lang = normalizeLang(next);
    if (persist) storeLang(lang);
    applyStaticLanguage(lang, smashMode);
    if (crowd) crowd.setLanguage(lang);
    updateLocalizedChrome();
    const pedChip = document.getElementById('smash-ped-count');
    if (pedChip && crowd) pedChip.textContent = String(crowd.count);
    if (toastTimer > 0) hideToast();
    uiTimerText = '';
    updateBestDisplays();
    updatePenaltyChip();
    updateViewLabel();
    updateModeLabel();
    updateAutoUI();
    updateZoneLabels();
    updateCPDots();
  }

  function toggleLanguage() {
    setLanguage(lang === 'zh' ? 'en' : 'zh');
  }

  function updateBestDisplays() {
    const txt = best ? formatTime(best.final) : '--:--.---';
    dom.bestChipTime.textContent = txt;
    dom.hudBest.textContent = txt;
    if (best) {
      dom.bestChipNote.textContent = best.resets > 0 ? t(lang, 'bestChipResets', { n: best.resets }) : t(lang, 'bestChipNoResets');
    } else {
      dom.bestChipNote.textContent = t(lang, 'noBest');
    }
  }

  function updateCPDots() {
    dom.cpCount.textContent = String(Math.min(cpIndex, checkpoints.length));
    for (let i = 0; i < dom.cpDots.length; i++) {
      const dot = dom.cpDots[i];
      dot.classList.toggle('done', i < cpIndex);
      dot.classList.toggle('next', i === cpIndex && state !== 'menu');
    }
  }

  function updatePenaltyChip() {
    const pen = resets * 3;
    if (pen > 0) {
      dom.penaltyChip.textContent = t(lang, 'penaltyChip', { v: pen.toFixed(3) });
      dom.penaltyChip.classList.remove('is-hidden');
    } else {
      dom.penaltyChip.classList.add('is-hidden');
    }
  }

  function updateZoneLabels() {
    const z = track.zones[track.zoneAt(car.trackS)];
    const nm = zoneNameFor(z, lang);
    if (dom.zoneName.textContent !== nm) dom.zoneName.textContent = nm;
    if (dom.zoneLabel.textContent !== nm) dom.zoneLabel.textContent = nm;
  }

  function updateViewLabel() {
    dom.viewLabel.textContent = t(lang, view === 'cockpit' ? 'viewCockpit' : 'viewChase');
    dom.btnView.setAttribute('aria-label', t(lang, view === 'cockpit' ? 'viewAriaCockpit' : 'viewAriaChase'));
  }

  function updateModeLabel() {
    dom.modeLabel.textContent = t(lang, mode === 'night' ? 'modeNight' : 'modeDusk');
    document.body.classList.toggle('is-night', mode === 'night');
    dom.btnMode.setAttribute('aria-pressed', mode === 'night' ? 'true' : 'false');
  }

  function updateAutoUI() {
    dom.autoLabel.textContent = t(lang, autoPilot ? 'autoOn' : 'autoOff');
    dom.btnAuto.setAttribute('aria-pressed', autoPilot ? 'true' : 'false');
    dom.btnAuto.setAttribute('aria-label', t(lang, autoPilot ? 'autoAriaOn' : 'autoAriaOff'));
    dom.btnAutoToggle.setAttribute('aria-pressed', autoPilot ? 'true' : 'false');
    dom.autoToggleNote.textContent = t(lang, autoPilot ? 'autoNoteOn' : 'autoNoteOff');
    document.body.classList.toggle('is-auto', autoPilot);
  }

  function setAutoPilot(enabled, silent = false) {
    autoPilot = Boolean(enabled);
    keys.clear();
    lastCtrl = ZERO_INPUT;
    lastBraking = false;
    updateAutoUI();
    if (!silent && state !== 'menu' && state !== 'paused') {
      showToast(t(lang, autoPilot ? 'toastAutoOn' : 'toastAutoOff'), autoPilot ? 'cp' : '', 1.8);
    }
  }

  function toggleAutoPilot() {
    if (smashMode || state === 'paused' || state === 'finished') return;
    setAutoPilot(!autoPilot);
  }

  function showAnnounce(text, extra = '') {
    dom.announce.textContent = text;
    dom.announce.className = `announce show${extra ? ` ${extra}` : ''}`;
  }

  function hideAnnounce() {
    dom.announce.className = 'announce';
  }

  function showToast(text, type = '', duration = 1.7) {
    dom.toast.textContent = text;
    dom.toast.className = `toast glass show${type ? ` ${type}` : ''}`;
    toastTimer = duration;
  }

  function hideToast() {
    toastTimer = 0;
    dom.toast.className = 'toast glass';
  }

  function flashTiming() {
    dom.timingPanel.classList.remove('flash');
    // force a reflow so the animation can restart
    void dom.timingPanel.offsetWidth;
    dom.timingPanel.classList.add('flash');
  }

  function showSmashPop(hit) {
    if (!dom.smashPop) return;
    dom.smashPop.textContent = hit.speedKmh >= 70 ? t(lang, 'smashPopKmh', { v: hit.speedKmh }) : t(lang, 'smashPopOne');
    dom.smashPop.classList.remove('show');
    void dom.smashPop.offsetWidth;
    dom.smashPop.classList.add('show');
  }

  function setView(next, snap = true) {
    view = next === 'cockpit' ? 'cockpit' : 'chase';
    car.setView(view);
    updateViewLabel();
    if (snap) {
      camSnap = true;
      camMode = view;
    }
  }

  function setMode(next, silent = false) {
    mode = next === 'night' ? 'night' : 'dusk';
    world.setMode(mode);
    updateModeLabel();
    if (!silent && state !== 'menu' && state !== 'paused') {
      showToast(t(lang, mode === 'night' ? 'toastModeNight' : 'toastModeDusk'), 'zone', 1.6);
    }
  }

  function toggleMode() {
    if (state === 'paused') return;
    setMode(mode === 'dusk' ? 'night' : 'dusk');
  }

  function toggleView() {
    if (state === 'paused' || state === 'menu') return;
    setView(view === 'chase' ? 'cockpit' : 'chase', true);
    showToast(t(lang, view === 'cockpit' ? 'toastViewCockpit' : 'toastViewChase'), '', 1.2);
  }

  // ------------------------------------------------------------ round flow
  function prepareRound() {
    keys.clear();
    if (smashMode && crowd) crowd.reset();
    cpIndex = 0;
    resets = 0;
    raceTime = 0;
    countdown = 3;
    countdownShown = null;
    goFlash = 0;
    totalProgress = 0;
    finishedData = null;
    lastCtrl = ZERO_INPUT;
    lastBraking = false;
    lastReverse = false;
    lastCollisionToast = -10;
    lastCheckpoint = { s: track.gridS, heading: track.poseAt(track.gridS).heading };
    car.placeAt(track, track.gridS, 0);
    car.syncVisual(0, false);
    world.setCheckpointProgress(0, true);
    world.setStartLights('idle');
    hideAnnounce();
    hideToast();
    dom.wrongway.classList.remove('show');
    uiTimerText = '';
    dom.hudTime.textContent = '00:00.000';
    uiSpeedText = '';
    dom.speedValue.textContent = '0';
    dom.speedArc.style.strokeDasharray = '0 100';
    dom.gearChip.textContent = 'N';
    dom.gearChip.classList.remove('is-reverse');
    updatePenaltyChip();
    updateCPDots();
    updateZoneLabels();
    updateBestDisplays();
    lastZoneShown = track.zoneAt(car.trackS);
    shake = 0;
    camSnap = true;
    camMode = view;
  }

  function startCountdown() {
    state = 'countdown';
    prepareRound();
    world.setCheckpointProgress(0, true);
    world.setStartLights('count');
    dom.hud.classList.remove('is-hidden');
    dom.finishOverlay.classList.add('is-hidden');
    dom.pauseOverlay.classList.add('is-hidden');
    const activeOverlay = smashMode ? dom.smashOverlay : dom.startOverlay;
    activeOverlay.classList.add('is-leaving');
    window.setTimeout(() => {
      if (state !== 'menu') activeOverlay.classList.add('is-hidden');
    }, 470);
    countdown = 3;
    countdownShown = 3;
    showAnnounce('3');
    camMode = view;
    camSnap = true;
  }

  function returnToMenu() {
    state = 'menu';
    keys.clear();
    prepareRound();
    world.setCheckpointProgress(0, false);
    world.setStartLights('idle');
    dom.hud.classList.add('is-hidden');
    dom.pauseOverlay.classList.add('is-hidden');
    dom.finishOverlay.classList.add('is-hidden');
    setView('chase', false);
    camMode = 'menu';
    camSnap = true;
    dom.startOverlay.classList.remove('is-leaving');
    dom.smashOverlay.classList.remove('is-leaving');
    dom.startOverlay.classList.toggle('is-hidden', smashMode);
    dom.smashOverlay.classList.toggle('is-hidden', !smashMode);
    updateBestDisplays();
  }

  function pauseGame() {
    if (state !== 'racing' && state !== 'countdown') return;
    pausedFrom = state;
    state = 'paused';
    keys.clear();
    if (smashMode && crowd) {
      const s = crowd.getStats();
      dom.pauseDesc.textContent = t(lang, 'pauseDescSmash');
      dom.pauseLabelA.textContent = t(lang, 'labelLaunched');
      dom.pauseLabelB.textContent = t(lang, 'labelFarthest');
      dom.pauseLabelC.textContent = t(lang, 'labelSpeed');
      dom.pauseTime.textContent = t(lang, 'pausePeople', { n: s.hits });
      dom.pauseCp.textContent = `${s.maxDistance.toFixed(1)} m`;
      dom.pausePenalty.textContent = `${Math.round(Math.abs(car.v) * 3.6)} km/h`;
      dom.btnRestartPause.textContent = t(lang, 'newSmashRun');
    } else {
      dom.pauseDesc.textContent = t(lang, 'pauseDescNormal');
      dom.pauseLabelA.textContent = t(lang, 'labelTime');
      dom.pauseLabelB.textContent = t(lang, 'labelCheckpoint');
      dom.pauseLabelC.textContent = t(lang, 'labelPenalty');
      dom.pauseTime.textContent = formatTime(raceTime);
      dom.pauseCp.textContent = `${cpIndex} / ${checkpoints.length}`;
      dom.pausePenalty.textContent = `+${(resets * 3).toFixed(3)}`;
      dom.btnRestartPause.textContent = t(lang, 'restartLap');
    }
    dom.pauseOverlay.classList.remove('is-hidden');
  }

  function resumeGame() {
    if (state !== 'paused') return;
    state = pausedFrom;
    dom.pauseOverlay.classList.add('is-hidden');
    camSnap = false;
    keys.clear();
  }

  function crossedForward(sBefore, targetS, delta) {
    if (delta <= 0) return false;
    const d = ((targetS - sBefore) % L + L) % L;
    return d > 1e-7 && d <= delta + 1e-6;
  }

  function handleProgress(sBefore, sAfter) {
    if (smashMode) return;
    const delta = wrapDelta(sAfter - sBefore, L);
    totalProgress += delta;
    if (state !== 'racing' || delta <= 0) return;
    const target = checkpoints[cpIndex];
    if (target && crossedForward(sBefore, target.s, delta)) {
      lastCheckpoint = { s: target.s, heading: target.heading };
      cpIndex++;
      world.setCheckpointProgress(cpIndex, true);
      updateCPDots();
      flashTiming();
      const zone = track.zones[track.zoneAt(target.s)];
      if (cpIndex >= checkpoints.length) {
        showToast(t(lang, 'toastAllCps'), 'cp', 2.2);
      } else {
        showToast(t(lang, 'checkpointToast', { i: cpIndex, n: checkpoints.length, zone: zoneNameFor(zone, lang) }), 'cp', 1.6);
      }
    }
    if (state === 'racing' && cpIndex === checkpoints.length && crossedForward(sBefore, startS, delta)) {
      finishLap();
    }
  }

  function finishLap() {
    state = 'finished';
    const raw = raceTime;
    const pen = resets * 3;
    const final = raw + pen;
    const prevBest = best ? best.final : null;
    const isNew = prevBest === null || final < prevBest - 1e-9;
    if (isNew) {
      best = { final, raw, resets, date: Date.now() };
      saveBest(best);
    }
    finishedData = { raw, pen, final, isNew, prevBest };
    world.setCheckpointProgress(checkpoints.length, false);
    world.setStartLights('go');
    hideAnnounce();
    hideToast();
    dom.wrongway.classList.remove('show');
    keys.clear();
    shake = 0;
    updateBestDisplays();
    updateCPDots();

    dom.resTime.textContent = formatTime(raw);
    dom.resPenalty.textContent = `+${pen.toFixed(3)} s`;
    dom.resPenaltyNote.textContent = resets > 0 ? t(lang, 'resultPenaltyResets', { n: resets }) : t(lang, 'noResetsUsed');
    dom.resFinal.textContent = formatTime(final);
    dom.resBest.textContent = formatTime(best.final);
    dom.newBestBadge.classList.toggle('is-hidden', !isNew);
    dom.finishOverlay.classList.remove('is-hidden');
    lastCtrl = ZERO_INPUT;
    lastBraking = false;
    lastReverse = false;
  }

  function resetToCheckpoint() {
    if (state !== 'racing') return;
    car.placeAt(track, lastCheckpoint.s, 0);
    car.syncVisual(0, false);
    if (!smashMode) resets++;
    lastCtrl = ZERO_INPUT;
    lastBraking = false;
    lastReverse = false;
    shake = 0;
    camSnap = true;
    camMode = view;
    updatePenaltyChip();
    updateZoneLabels();
    lastZoneShown = track.zoneAt(car.trackS);
    if (smashMode) {
      showToast(t(lang, 'toastResetSmash'), 'cp', 1.6);
    } else {
      showToast(t(lang, lastCheckpoint.s === track.gridS ? 'toastResetStart' : 'toastResetCheckpoint'), 'warn', 1.9);
      flashTiming();
    }
  }

  // ------------------------------------------------------------ input
  function readInputs() {
    const left = keys.has('KeyA') || keys.has('ArrowLeft');
    const right = keys.has('KeyD') || keys.has('ArrowRight');
    const throttle = keys.has('KeyW') || keys.has('ArrowUp');
    const brake = keys.has('KeyS') || keys.has('ArrowDown');
    const handbrake = keys.has('Space');
    return { throttle, brake, steer: (left ? 1 : 0) - (right ? 1 : 0), handbrake };
  }

  function autopilotControls() {
    const v = car.v;
    const s = car.trackS;
    const look = 8.5 + Math.max(0, v) * 0.52;
    const target = track.sampleAt(s + look);
    const tx = target.x - car.x;
    const tz = target.z - car.z;
    const desired = Math.atan2(tx, tz);
    const err = angleDiff(desired, car.heading);
    let steer = clamp(err * 2.15 - car.lat * 0.028, -1, 1);
    const a0 = track.sampleAt(s + 6);
    const a1 = track.sampleAt(s + 34);
    const bend = Math.abs(angleDiff(a1.heading, a0.heading));
    const targetSpeed = THREE.MathUtils.lerp(38, 22.5, clamp((bend - 0.08) / 0.46, 0, 1));
    const tgt = targetSpeed * (1 - 0.32 * Math.min(1, Math.abs(err) / 0.5));
    let throttle = false;
    let brake = false;
    let handbrake = false;
    if (v < tgt - 0.6) throttle = true;
    else if (v > tgt + 2.2) brake = true;
    if (Math.abs(err) > 0.36 && v > 11) {
      brake = true;
      throttle = false;
    }
    const a2 = track.sampleAt(s + 58);
    const bend2 = Math.abs(angleDiff(a2.heading, a0.heading));
    if (bend2 > 0.52 && v > 26.5) {
      brake = true;
      throttle = false;
    }
    if (Math.abs(err) > 0.24 && v > 22) {
      handbrake = false;
    }
    return { throttle, brake, steer, handbrake };
  }

  window.addEventListener('keydown', (e) => {
    const onButton = document.activeElement && document.activeElement.tagName === 'BUTTON';
    const menuButtonActivation = state === 'menu' && onButton && (e.code === 'Enter' || e.code === 'Space');
    if (MOVE_KEYS.has(e.code) && !menuButtonActivation) e.preventDefault();
    if (e.code === 'Enter') {
      if (state === 'menu' && !onButton) {
        e.preventDefault();
        startCountdown();
        return;
      }
    }
    if (e.code === 'Space' && state === 'menu') {
      if (onButton) return;
      e.preventDefault();
      startCountdown();
      return;
    }
    if (e.code === 'Escape') {
      if (e.repeat) return;
      if (state === 'paused') resumeGame();
      else if (state === 'racing' || state === 'countdown') pauseGame();
      return;
    }
    if (MOVE_KEYS.has(e.code)) {
      keys.add(e.code);
      return;
    }
    if (e.repeat) return;
    switch (e.code) {
      case 'KeyR':
        resetToCheckpoint();
        break;
      case 'KeyC':
        toggleView();
        break;
      case 'KeyN':
        toggleMode();
        break;
      case 'KeyT':
        toggleAutoPilot();
        break;
      case 'KeyL':
        toggleLanguage();
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('blur', () => {
    keys.clear();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      keys.clear();
      if (state === 'racing' || state === 'countdown') pauseGame();
    }
  });

  function bindButton(el, fn) {
    el.addEventListener('click', (e) => {
      fn(e);
      el.blur();
    });
  }

  bindButton(dom.btnStart, () => {
    if (state === 'menu') startCountdown();
  });
  bindButton(dom.btnAgain, () => {
    if (state === 'finished' || state === 'paused') startCountdown();
  });
  bindButton(dom.btnResume, () => resumeGame());
  bindButton(dom.btnRestartPause, () => startCountdown());
  bindButton(dom.btnMenuPause, () => returnToMenu());
  bindButton(dom.btnMenuFinish, () => returnToMenu());
  bindButton(dom.btnPause, () => pauseGame());
  bindButton(dom.btnView, () => toggleView());
  bindButton(dom.btnMode, () => toggleMode());
  bindButton(dom.btnAuto, () => toggleAutoPilot());
  bindButton(dom.btnAutoToggle, () => toggleAutoPilot());
  bindButton(dom.btnLang, () => toggleLanguage());
  bindButton(dom.btnLangStart, () => toggleLanguage());
  bindButton(dom.btnLangSmash, () => toggleLanguage());
  bindButton(dom.btnSmashStart, () => {
    if (smashMode && state === 'menu') startCountdown();
  });

  // ------------------------------------------------------------ resize
  function applyRenderSize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    pixelRatio = Math.min(baseDpr, 1.5) * qualityScale;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function onResize() {
    applyRenderSize();
  }
  window.addEventListener('resize', onResize);

  // ------------------------------------------------------------ camera
  function updateMenuCamera(elapsed) {
    const fx = Math.sin(car.heading);
    const fz = Math.cos(car.heading);
    const rx = -Math.cos(car.heading);
    const rz = Math.sin(car.heading);
    const sway = Math.sin(elapsed * 0.11) * 0.55;
    const cx = car.x;
    const cz = car.z;
    camera.position.set(
      cx + fx * (5.45 + sway * 0.28) + rx * (3.3 + sway * 0.22),
      1.34 + Math.sin(elapsed * 0.17) * 0.07,
      cz + fz * (5.45 + sway * 0.28) + rz * (3.3 + sway * 0.22)
    );
    camera.fov = 47;
    camera.updateProjectionMatrix();
    const center = new THREE.Vector3(cx + fx * 0.1, 0.7, cz + fz * 0.1);
    camera.lookAt(center);
    camera.updateMatrixWorld();
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const aim = center.clone().addScaledVector(right, -2.0);
    aim.y += 0.05;
    camera.lookAt(aim);
    camFov = 47;
  }

  function updateCamera(dt, elapsed, snap) {
    if (state === 'menu') {
      updateMenuCamera(elapsed);
      return;
    }
    let targetFov;
    const cockpit = view === 'cockpit';
    if (cockpit) {
      car.group.updateMatrixWorld(true);
      desiredPos.copy(car.cockpitEye).applyMatrix4(car.group.matrixWorld);
      desiredLook.copy(car.cockpitLook).applyMatrix4(car.group.matrixWorld);
      // rigidly mounted camera: no positional lag, otherwise the roof/pillars drift into view at speed
      camPos.copy(desiredPos);
      camLook.copy(desiredLook);
      targetFov = 68;
    } else {
      const fx = Math.sin(car.heading);
      const fz = Math.cos(car.heading);
      const lx = fz;
      const lz = -fx;
      const sp = Math.min(1, Math.abs(car.v) / car.maxSpeed);
      const back = 5.85 + sp * 1.0;
      const height = 2.6 + sp * 0.28;
      const revFactor = car.v < -0.5 ? Math.min(1, Math.abs(car.v) / 10) : 0;
      const lateral = car.steer * (0.55 + revFactor * 0.4);
      desiredPos.set(car.x - fx * back - lx * lateral, height, car.z - fz * back - lz * lateral);
      desiredLook.set(car.x + fx * (3.35 + sp * 2.0), 1.02, car.z + fz * (3.35 + sp * 2.0));
      if (smashMode) {
        // Keep the chase camera over the road when the car climbs the pavement.
        const smp = track.sampleAt(car.trackS);
        const absLat = Math.abs(car.lat);
        const over = absLat > 5.8 ? (absLat - 5.8) * Math.sign(car.lat) : 0;
        if (over !== 0) {
          desiredPos.x -= smp.lx * over * 0.58;
          desiredPos.z -= smp.lz * over * 0.58;
          desiredPos.y += Math.abs(over) * 0.045;
        }
      }
      const aPos = snap ? 1 : 1 - Math.exp(-dt * 4.9);
      const aLook = snap ? 1 : 1 - Math.exp(-dt * 7.2);
      camPos.lerp(desiredPos, aPos);
      camLook.lerp(desiredLook, aLook);
      targetFov = 60 + sp * 5;
    }
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    const oldFov = camera.fov;
    camFov = snap ? targetFov : camFov + (targetFov - camFov) * (1 - Math.exp(-dt * 4.5));
    if (Math.abs(camFov - oldFov) > 0.01) {
      camera.fov = camFov;
      camera.updateProjectionMatrix();
    }
    if (shake > 0.001) {
      const amp = shake * (cockpit ? 0.11 : 0.27);
      camera.position.x += Math.sin(elapsed * 61.7) * amp;
      camera.position.y += Math.cos(elapsed * 47.3) * amp * 0.7;
      camera.position.z += Math.sin(elapsed * 53.1 + 1.3) * amp;
    }
    // Collision shake is a short impact response, never a persistent camera state.
    shake *= Math.exp(-dt * 7.2);
    if (shake < 0.0008) shake = 0;
  }

  // ------------------------------------------------------------ simulation
  function onCollision(impact) {
    if (impact < 2.2) return;
    if (worldElapsed - lastShakeAt > 0.09) {
      shake = Math.min(0.36, Math.max(shake, 0.03 + impact * 0.011));
      lastShakeAt = worldElapsed;
    }
    if (worldElapsed - lastCollisionToast > 1.25) {
      showToast(t(lang, smashMode ? 'toastEdge' : 'toastGuardrail'), 'warn', 1.15);
      lastCollisionToast = worldElapsed;
    }
  }

  function updateGame(rawDt) {
    if (state === 'menu') return;

    if (state === 'countdown') {
      countdown -= rawDt;
      const num = Math.ceil(countdown);
      if (countdown > 0 && num !== countdownShown) {
        countdownShown = num;
        showAnnounce(String(num));
      }
      if (countdown <= 0) {
        state = 'racing';
        raceTime = 0;
        goFlash = 0.85;
        showAnnounce('GO!', 'go');
        world.setStartLights('go');
        countdownShown = null;
      }
      lastCtrl = ZERO_INPUT;
      lastBraking = false;
      lastReverse = false;
      return;
    }

    if (state === 'racing') {
      const ctrl = autoPilot && !smashMode ? autopilotControls() : readInputs();
      lastCtrl = ctrl;
      lastBraking = ctrl.brake || ctrl.handbrake;
      lastReverse = car.v < -0.25 || (ctrl.brake && car.v <= 0.35);
      const sim = rawDt * timeScale;
      raceTime += sim;
      let remaining = sim;
      let guard = 0;
      while (remaining > 1e-6 && guard++ < 30 && state === 'racing') {
        const sub = Math.min(remaining, 1 / 90);
        const sBefore = car.trackS;
        const res = car.step(sub, ctrl, track);
        const sAfter = car.trackS;
        handleProgress(sBefore, sAfter);
        if (res.collided) onCollision(res.impact);
        remaining -= sub;
      }
      lastReverse = car.v < -0.25;
      return;
    }

    if (state === 'finished') {
      lastCtrl = ZERO_INPUT;
      lastBraking = false;
      lastReverse = car.v < -0.2;
      const subCount = 2;
      for (let i = 0; i < subCount; i++) car.step(rawDt / subCount, ZERO_INPUT, track);
    }
  }

  // ------------------------------------------------------------ HUD / minimap
  function updateHUD(rawDt) {
    // go flash / toast timers use wall-clock dt so they stay smooth
    if (goFlash > 0) {
      goFlash -= rawDt;
      if (goFlash <= 0) hideAnnounce();
    }
    if (toastTimer > 0) {
      toastTimer -= rawDt;
      if (toastTimer <= 0) hideToast();
    }

    if (smashMode && crowd) {
      const stats = crowd.getStats();
      const hitsText = String(stats.hits);
      if (hitsText !== uiSmashHits) {
        uiSmashHits = hitsText;
        dom.smashCount.textContent = hitsText;
      }
      const farText = stats.maxDistance.toFixed(1);
      if (farText !== uiSmashFar) {
        uiSmashFar = farText;
        dom.smashFar.textContent = farText;
      }
      const totalText = String(Math.round(stats.totalDistance));
      if (totalText !== uiSmashTotal) {
        uiSmashTotal = totalText;
        dom.smashTotal.textContent = totalText;
      }
    }

    if (state === 'menu') return;

    if (!smashMode) {
      const shownTime = state === 'finished' && finishedData ? finishedData.raw : raceTime;
      const timeText = formatTime(shownTime);
      if (timeText !== uiTimerText) {
        uiTimerText = timeText;
        dom.hudTime.textContent = timeText;
      }
    }

    const kmh = Math.round(Math.abs(car.v) * 3.6);
    const speedText = String(kmh);
    if (speedText !== uiSpeedText) {
      uiSpeedText = speedText;
      dom.speedValue.textContent = speedText;
      dom.speedArc.style.strokeDasharray = `${(clamp(kmh / 190, 0, 1) * 76).toFixed(1)} 100`;
    }

    const gear = lastReverse ? 'R' : Math.abs(car.v) < 0.18 ? (state === 'finished' ? 'P' : 'N') : 'D';
    if (dom.gearChip.textContent !== gear) dom.gearChip.textContent = gear;
    dom.gearChip.classList.toggle('is-reverse', gear === 'R');

    updateZoneLabels();
    const zoneIdx = track.zoneAt(car.trackS);
    if (zoneIdx !== lastZoneShown) {
      const z = track.zones[zoneIdx];
      lastZoneShown = zoneIdx;
      if (state === 'racing' && !smashMode) showToast(t(lang, 'enteringZone', { zone: zoneNameFor(z, lang) }), 'zone', 1.6);
    }

    // wrong-way warning
    let wrong = false;
    if (!smashMode && state === 'racing' && Math.abs(car.v) > 1.5) {
      const smp = track.sampleAt(car.trackS);
      const dot = Math.sin(car.heading) * smp.tx + Math.cos(car.heading) * smp.tz;
      wrong = dot < -0.25;
    }
    dom.wrongway.classList.toggle('show', wrong);
  }

  function drawMinimapFrame() {
    if (state === 'menu') return;
    minimap.draw({
      x: car.x,
      z: car.z,
      heading: car.heading,
      cpIndex: smashMode ? -1 : cpIndex,
      finished: state === 'finished',
      elapsed: worldElapsed,
      view,
    });
  }

  // ------------------------------------------------------------ debug / automation helpers
  const debug = {
    teleport(s, opts = {}) {
      if (state === 'menu') return false;
      const lat = opts.lat || 0;
      const ss = ((s % L) + L) % L;
      car.placeAt(track, ss, lat);
      if (typeof opts.headingOffset === 'number') {
        car.heading = track.sampleAt(ss).heading + opts.headingOffset;
      }
      car.syncVisual(0, false);
      lastZoneShown = track.zoneAt(car.trackS);
      camSnap = true;
      camMode = view;
      return true;
    },
    skipCountdown() {
      if (state === 'countdown') countdown = Math.min(countdown, 0.02);
    },
    setAuto(v) {
      if (smashMode) return false;
      setAutoPilot(v === undefined ? !autoPilot : Boolean(v), true);
      return autoPilot;
    },
    setTimeScale(v) {
      if (Number.isFinite(v) && v > 0) timeScale = Math.min(8, v);
    },
    setAdaptive(v) {
      adaptiveQuality = Boolean(v);
      return adaptiveQuality;
    },
    setQuality(scale) {
      const idx = qualityLevels.findIndex((q) => Math.abs(q - scale) < 0.03);
      if (idx >= 0) {
        qualityIndex = idx;
        qualityScale = qualityLevels[idx];
        applyRenderSize();
      }
      return qualityScale;
    },
    reset() {
      resetToCheckpoint();
    },
    getState() {
      return {
        state,
        pausedFrom,
        countdown: Number(countdown.toFixed(3)),
        raceTime: Number(raceTime.toFixed(3)),
        penalty: resets * 3,
        resets,
        cpIndex,
        totalProgress: Number(totalProgress.toFixed(2)),
        lastCheckpointS: Number(lastCheckpoint.s.toFixed(2)),
        startS: Number(startS.toFixed(2)),
        car: {
          x: Number(car.x.toFixed(3)),
          z: Number(car.z.toFixed(3)),
          heading: Number(car.heading.toFixed(4)),
          speed: Number(car.v.toFixed(3)),
          speedKmh: Math.round(Math.abs(car.v) * 3.6),
          steer: Number(car.steer.toFixed(4)),
          trackS: Number(car.trackS.toFixed(2)),
          lat: Number(car.lat.toFixed(3)),
          lastIndex: car.lastIndex,
        },
        view,
        mode,
        nightT: Number(world.refs.nightT.toFixed(3)),
        best: best ? { ...best } : null,
        finishedData: finishedData ? { ...finishedData } : null,
        auto: autoPilot,
        timeScale,
        smash: smashMode,
        lang,
        crowd: crowd ? crowd.getStats() : null,
        beach: beachLife ? beachLife.getStats() : null,
        fps: Math.round(fpsAvg * 10) / 10,
        shake: Number(shake.toFixed(4)),
        render: {
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          pixelRatio: Number(pixelRatio.toFixed(3)),
          qualityScale,
          realFps: Math.round(realFps * 10) / 10,
          width: window.innerWidth,
          height: window.innerHeight,
        },
        track: { length: Number(L.toFixed(2)), checkpointCount: checkpoints.length },
        errors: window.__VICE_ERRORS__.slice(),
        minimap: minimap.toMap(car.x, car.z),
      };
    },
    getTrack() {
      return {
        length: L,
        startS,
        gridS: track.gridS,
        checkpoints: checkpoints.map((c) => ({ s: c.s, x: c.x, z: c.z, heading: c.heading })),
        zones: track.zones.map((z) => ({ ...z })),
      };
    },
  };
  debug.THREE = THREE;
  window.__VICE__ = debug;

  // ------------------------------------------------------------ main loop
  const clock = new THREE.Clock();
  function loop() {
    requestAnimationFrame(loop);
    const frameNow = performance.now();
    const realDt = Math.min(0.25, Math.max(0.0001, (frameNow - lastFrameTime) / 1000));
    lastFrameTime = frameNow;
    const rawDt = Math.min(clock.getDelta(), 0.05);
    if (firstFrame) {
      firstFrame = false;
      loading.classList.add('is-done');
    }
    if (state === 'paused') {
      // Freeze simulation, timer and rendering. The CSS overlay handles the dimmed backdrop.
      return;
    }

    // real-time FPS sampling + conservative adaptive resolution
    realAccum += realDt;
    realFrames += 1;
    if (realAccum >= 0.6) {
      realFps = realFrames / realAccum;
      realAccum = 0;
      realFrames = 0;
      if (adaptiveQuality) {
        if (realFps < 42 && qualityIndex < qualityLevels.length - 1) lowFpsStreak += 1;
        else if (realFps > 54 || qualityIndex >= qualityLevels.length - 1) lowFpsStreak = 0;
        if (lowFpsStreak >= 3) {
          qualityIndex += 1;
          qualityScale = qualityLevels[qualityIndex];
          lowFpsStreak = 0;
          applyRenderSize();
        }
      }
    }

    const dt = rawDt;
    worldElapsed += dt;

    updateGame(dt);
    if (crowd) {
      const hits = crowd.update(dt, worldElapsed, car, smashMode && state === 'racing');
      for (const hit of hits) {
        shake = Math.min(0.36, Math.max(shake, 0.055 + hit.speedKmh * 0.002));
        showSmashPop(hit);
      }
    }
    if (beachLife) beachLife.update(dt, worldElapsed);
    updateCamera(dt, worldElapsed, camSnap);
    camSnap = false;

    carPosVec.set(car.x, 0, car.z);
    carFwdVec.set(Math.sin(car.heading), 0, Math.cos(car.heading));
    world.update(dt, camera, worldElapsed, carPosVec, carFwdVec);

    const kmh = Math.abs(car.v) * 3.6;
    const gearNow = lastReverse ? 'R' : Math.abs(car.v) < 0.18 ? (state === 'finished' ? 'P' : 'N') : 'D';
    car.updateLights(world.refs.nightT, lastBraking, lastReverse, kmh, gearNow, `${Math.min(cpIndex, checkpoints.length)}/6`);

    updateHUD(rawDt);
    drawMinimapFrame();

    renderer.render(scene, camera);

    // fps measurement only while actively rendering
    fpsAccum += rawDt;
    fpsFrames += 1;
    if (fpsAccum >= 0.5) {
      fpsAvg = fpsFrames / fpsAccum;
      fpsAccum = 0;
      fpsFrames = 0;
    }
  }

  // ------------------------------------------------------------ init and go
  computeInitialTransforms();
  updateBestDisplays();
  updateCPDots();
  updatePenaltyChip();
  updateViewLabel();
  updateModeLabel();
  updateAutoUI();
  setView('chase', false);
  updateLocalizedChrome();
  world.setMode('dusk');
  requestAnimationFrame(loop);

  function computeInitialTransforms() {
    car.placeAt(track, track.gridS, 0);
    car.syncVisual(0, false);
    lastCheckpoint = { s: track.gridS, heading: track.poseAt(track.gridS).heading };
    updateZoneLabels();
    updateMenuCamera(0);
    world.update(0.016, camera, 0, new THREE.Vector3(car.x, 0, car.z), new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading)));
    renderer.render(scene, camera);
  }

  // expose for debug
  debug._internals = { renderer, scene, camera, world, car, track, sky, crowd, beachLife };
  debug.setLang = (value) => { setLanguage(value); return lang; };
  void fatal;
}

boot().catch((err) => {
  console.error(err);
  const fatal = document.getElementById('fatal');
  const loading = document.getElementById('loading');
  if (loading) loading.classList.add('is-done');
  if (fatal) {
    fatal.classList.remove('is-hidden');
    fatal.textContent = t(detectLang(location.search), 'fatal', { err: err && err.message ? err.message : String(err) });
  }
  window.__VICE_ERRORS__ = window.__VICE_ERRORS__ || [];
  window.__VICE_ERRORS__.push(String(err && err.stack ? err.stack : err));
});
