// PORTOLAN — Main Game Loop, Keyboard/Touch Helm Controls, Daily Chart & PNG Export

import { VOYAGES, makeDailyVoyage, generateChart, WORLD_W, WORLD_H } from './charts.js';
import { PortolanSim, TRIM } from './physics.js';
import { PortolanRenderer } from './renderer.js';
import { MaritimeAudio } from './audio.js';

const SAVE_KEY = 'portolan-jam-save-v1';

const app = {
  voyageIdx: 0,
  isDaily: false,
  titleOpen: true,
  bestGrades: {},
  keys: new Set(),
  touchSteer: 0,
  toastTimer: null,
  sim: null,
};

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) app.bestGrades = JSON.parse(raw) || {};
  } catch (_) {}
}

function saveProgress() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(app.bestGrades));
  } catch (_) {}
}

// DOM
const canvas = document.getElementById('chart-canvas');
const ctx = canvas.getContext('2d');
const titleOverlay = document.getElementById('title-overlay');
const resultOverlay = document.getElementById('result-overlay');
const voyageSelect = document.getElementById('voyage-select');

const hudBeacons = document.getElementById('hud-beacons');
const hudCharted = document.getElementById('hud-charted');
const hudHull = document.getElementById('hud-hull');
const hudTime = document.getElementById('hud-time');
const voyageHint = document.getElementById('voyage-hint');

const logBanner = document.getElementById('log-banner');
const logKicker = document.getElementById('log-kicker');
const logMsg = document.getElementById('log-msg');

const resEyebrow = document.getElementById('res-eyebrow');
const resTitle = document.getElementById('res-title');
const resGrade = document.getElementById('res-grade');
const resMetrics = document.getElementById('res-metrics');
const btnResNext = document.getElementById('btn-res-next');
const btnResExport = document.getElementById('btn-res-export');
const btnResRetry = document.getElementById('btn-res-retry');

const btnHome = document.getElementById('btn-home');
const btnPlayCampaign = document.getElementById('btn-play-campaign');
const btnPlayDaily = document.getElementById('btn-play-daily');
const btnDaily = document.getElementById('btn-daily');
const btnBellTop = document.getElementById('btn-bell-top');
const btnExport = document.getElementById('btn-export');
const btnRestart = document.getElementById('btn-restart');
const btnMute = document.getElementById('btn-mute');
const padLeft = document.getElementById('pad-left');
const padRight = document.getElementById('pad-right');
const padBell = document.getElementById('pad-bell');

const audio = new MaritimeAudio();
const renderer = new PortolanRenderer();

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = String(s % 60).padStart(2, '0');
  return `${m}:${rem}`;
}

function showLog(kicker, msg) {
  logKicker.textContent = kicker;
  logMsg.textContent = msg;
  logBanner.classList.remove('is-hidden');
  clearTimeout(app.toastTimer);
  app.toastTimer = setTimeout(() => logBanner.classList.add('is-hidden'), 3000);
}

function populateVoyageSelect() {
  voyageSelect.innerHTML = '';
  VOYAGES.forEach((v, idx) => {
    const opt = document.createElement('option');
    opt.value = String(idx);
    const g = app.bestGrades[v.id];
    opt.textContent = `${v.roman}. ${v.title}${g ? ` [${g}]` : ''}`;
    voyageSelect.appendChild(opt);
  });
  voyageSelect.value = String(app.voyageIdx);
}

function syncTrimButtons() {
  if (!app.sim) return;
  document.querySelectorAll('.trim-btn').forEach((btn) => {
    btn.classList.toggle('is-active', Number(btn.dataset.trim) === app.sim.ship.trim);
  });
}

function updateHUD() {
  if (!app.sim) return;
  const s = app.sim;
  const lit = s.chart.beacons.filter((b) => b.lit).length;
  hudBeacons.textContent = `${lit} / ${s.chart.beacons.length}`;
  hudCharted.textContent = `${s.chartedPct}%`;
  hudTime.textContent = fmtTime(s.elapsed);

  let pips = '';
  for (let i = 0; i < s.ship.maxHull; i++) {
    pips += `<span class="hull-pip${i >= s.ship.hull ? ' is-lost' : ''}"></span>`;
  }
  hudHull.innerHTML = pips;
}

function exportChartPNG() {
  if (!app.sim) return;
  const link = document.createElement('a');
  link.download = `portolan-${app.sim.chart.voyage.id}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showLog('CHART EXPORTED', 'Saved your hand-inked Portolan chart as PNG');
}

function startVoyage(voyageObj) {
  resultOverlay.classList.add('is-hidden');
  const chart = generateChart(voyageObj);
  voyageHint.textContent = voyageObj.subtitle;

  app.sim = new PortolanSim(chart, audio, {
    onBeaconLit(b) {
      const rem = app.sim.chart.beacons.filter((x) => !x.lit).length;
      if (rem === 0 && voyageObj.returnToHarbor) {
        showLog('ALL BEACONS LIT', 'Sail back to Porto Franco to seal the chart!');
      } else {
        showLog('BEACON IGNITED', `${b.label} illuminated · ${rem} remaining`);
      }
    },
    onHullHit(msg, hull) {
      showLog('HULL TIMBER STRAINED', `${msg} (${hull} timbers left)`);
    },
    onSunk() {
      resEyebrow.textContent = 'LOST AT SEA';
      resTitle.textContent = voyageObj.title;
      resGrade.textContent = '✕';
      resMetrics.innerHTML = `
        <div class="res-stat"><span>Time</span><strong>${fmtTime(app.sim.elapsed)}</strong></div>
        <div class="res-stat"><span>Charted</span><strong>${app.sim.chartedPct}%</strong></div>
        <div class="res-stat"><span>Tacks</span><strong>${app.sim.ship.tacks}</strong></div>
      `;
      btnResNext.classList.add('is-hidden');
      resultOverlay.classList.remove('is-hidden');
    },
    onComplete(stats) {
      const rankOrder = { S: 4, A: 3, B: 2, C: 1 };
      const prev = app.bestGrades[voyageObj.id];
      if (!prev || (rankOrder[stats.grade] || 0) > (rankOrder[prev] || 0)) {
        app.bestGrades[voyageObj.id] = stats.grade;
        saveProgress();
        populateVoyageSelect();
      }
      resEyebrow.textContent = voyageObj.isDaily ? 'DAILY CHART SEALED' : `VOYAGE ${voyageObj.roman} COMPLETED`;
      resTitle.textContent = voyageObj.title;
      resGrade.textContent = stats.grade;
      resMetrics.innerHTML = `
        <div class="res-stat"><span>Time</span><strong>${fmtTime(stats.elapsed)}</strong></div>
        <div class="res-stat"><span>Charted</span><strong>${stats.chartedPct}%</strong></div>
        <div class="res-stat"><span>Tacks</span><strong>${stats.tacks}</strong></div>
      `;
      btnResNext.classList.toggle('is-hidden', voyageObj.isDaily || app.voyageIdx >= VOYAGES.length - 1);
      resultOverlay.classList.remove('is-hidden');
    },
  });

  syncTrimButtons();
  updateHUD();
}

function launchCampaign(idx) {
  app.isDaily = false;
  app.voyageIdx = Math.max(0, Math.min(VOYAGES.length - 1, idx));
  voyageSelect.value = String(app.voyageIdx);
  btnDaily.classList.remove('is-active');
  startVoyage(VOYAGES[app.voyageIdx]);
}

function launchDaily() {
  app.isDaily = true;
  btnDaily.classList.add('is-active');
  startVoyage(makeDailyVoyage(todayISO()));
}

// Responsive Hi-DPI Canvas Sizing
function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.max(600, Math.round(rect.width * dpr));
  const h = Math.max(380, Math.round(rect.height * dpr));
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
}

window.addEventListener('resize', resizeCanvas);

// Keyboard & UI Controls
window.addEventListener('keydown', (e) => {
  if (e.target && e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) {
    e.preventDefault();
  }
  audio.unlock();

  if (app.titleOpen) {
    if (k === 'enter' || k === ' ') {
      app.titleOpen = false;
      titleOverlay.classList.add('is-hidden');
      launchCampaign(app.voyageIdx);
    }
    return;
  }

  app.keys.add(k);
  if (k === ' ') {
    app.sim && app.sim.ringBell();
  } else if (k === 'w' || k === 'arrowup') {
    app.sim && app.sim.setTrim(1);
    syncTrimButtons();
  } else if (k === 's' || k === 'arrowdown') {
    app.sim && app.sim.setTrim(-1);
    syncTrimButtons();
  } else if (k === 'r') {
    if (app.isDaily) launchDaily();
    else launchCampaign(app.voyageIdx);
  } else if (k === 'e') {
    exportChartPNG();
  } else if (k === 'm') {
    btnMute.click();
  }
});

window.addEventListener('keyup', (e) => {
  app.keys.delete(e.key.toLowerCase());
});

// Buttons
btnPlayCampaign.addEventListener('click', () => {
  audio.unlock();
  app.titleOpen = false;
  titleOverlay.classList.add('is-hidden');
  launchCampaign(app.voyageIdx);
});

btnPlayDaily.addEventListener('click', () => {
  audio.unlock();
  app.titleOpen = false;
  titleOverlay.classList.add('is-hidden');
  launchDaily();
});

btnHome.addEventListener('click', () => {
  app.titleOpen = true;
  resultOverlay.classList.add('is-hidden');
  titleOverlay.classList.remove('is-hidden');
  launchCampaign(0);
});

voyageSelect.addEventListener('change', () => {
  audio.unlock();
  app.titleOpen = false;
  titleOverlay.classList.add('is-hidden');
  launchCampaign(Number(voyageSelect.value));
});

btnDaily.addEventListener('click', () => {
  audio.unlock();
  app.titleOpen = false;
  titleOverlay.classList.add('is-hidden');
  launchDaily();
});

btnBellTop.addEventListener('click', () => {
  audio.unlock();
  app.sim && app.sim.ringBell();
});

btnExport.addEventListener('click', exportChartPNG);
btnResExport.addEventListener('click', exportChartPNG);

btnRestart.addEventListener('click', () => {
  audio.unlock();
  if (app.isDaily) launchDaily();
  else launchCampaign(app.voyageIdx);
});

btnResRetry.addEventListener('click', () => {
  audio.unlock();
  if (app.isDaily) launchDaily();
  else launchCampaign(app.voyageIdx);
});

btnResNext.addEventListener('click', () => {
  audio.unlock();
  launchCampaign(app.voyageIdx + 1);
});

btnMute.addEventListener('click', () => {
  audio.unlock();
  const next = !audio.muted;
  audio.setMuted(next);
  btnMute.setAttribute('aria-pressed', String(next));
  btnMute.textContent = next ? 'Muted' : 'Sound';
});

document.querySelectorAll('.trim-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    if (!app.sim) return;
    app.sim.ship.trim = Number(btn.dataset.trim);
    syncTrimButtons();
  });
});

// Touch Helm Hold Controls
function bindHold(el, dir) {
  const down = (e) => {
    e.preventDefault();
    audio.unlock();
    app.touchSteer = dir;
  };
  const up = () => {
    if (app.touchSteer === dir) app.touchSteer = 0;
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointerleave', up);
  el.addEventListener('pointercancel', up);
}
bindHold(padLeft, -1);
bindHold(padRight, 1);
padBell.addEventListener('click', () => {
  audio.unlock();
  app.sim && app.sim.ringBell();
});

// Animation Loop
let lastTs = performance.now();
let hudAccum = 0;

function tick(now) {
  const dt = Math.min(0.05, (now - lastTs) / 1000);
  lastTs = now;

  resizeCanvas();

  let steer = app.touchSteer;
  if (app.keys.has('a') || app.keys.has('arrowleft')) steer -= 1;
  if (app.keys.has('d') || app.keys.has('arrowright')) steer += 1;
  steer = Math.max(-1, Math.min(1, steer));

  if (app.sim) {
    app.sim.step(dt, { steer }, app.titleOpen);
    renderer.render(ctx, app.sim, canvas.width, canvas.height);

    hudAccum += dt;
    if (hudAccum >= 0.12) {
      hudAccum = 0;
      updateHUD();
    }
  }
  requestAnimationFrame(tick);
}

// Boot
loadSave();
populateVoyageSelect();
launchCampaign(0); // Live caravel sailing behind title folio!
requestAnimationFrame(tick);
