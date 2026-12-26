// PORTOLAN — Authentic Sailboat Polar Curve Physics, Bell Echolocation & Live Cartography Fog

import { WORLD_W, WORLD_H, pointInIsland } from './charts.js';

export const FOG_COLS = 64;
export const FOG_ROWS = 40;

export const TRIM = {
  FURL: 0,
  REEF: 1,
  FULL: 2,
};

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Compute authentic point-of-sail speed multiplier from angle between ship heading and wind-from direction
// windBlowAngle = direction wind blows TOWARD (radians).
// Wind comes FROM (windBlowAngle + PI).
export function evaluatePointOfSail(shipAngle, windBlowAngle) {
  const windFrom = wrapAngle(windBlowAngle + Math.PI);
  const rel = Math.abs(wrapAngle(shipAngle - windFrom)); // 0 = dead into wind, PI = dead downwind
  const deg = (rel * 180) / Math.PI;

  if (deg < 32) {
    // In Irons (no-go zone) — sails luff!
    const frac = deg / 32;
    return {
      factor: 0.16 + frac * 0.24,
      label: 'In Irons',
      inIrons: true,
      sweetSpot: false,
      deg,
      tackSign: Math.sign(wrapAngle(shipAngle - windFrom)) || 1,
    };
  }
  if (deg < 68) {
    // Close-Hauled (upwind tacking!)
    const t = (deg - 32) / 36;
    return {
      factor: 0.56 + t * 0.32,
      label: 'Close-Hauled',
      inIrons: false,
      sweetSpot: false,
      deg,
      tackSign: Math.sign(wrapAngle(shipAngle - windFrom)) || 1,
    };
  }
  if (deg < 132) {
    // Beam Reach & Broad Reach — PEAK SPEED!
    const peak = 1 - Math.abs(deg - 100) / 52;
    return {
      factor: 0.94 + Math.max(0, peak) * 0.24,
      label: deg < 108 ? 'Beam Reach' : 'Broad Reach',
      inIrons: false,
      sweetSpot: true,
      deg,
      tackSign: Math.sign(wrapAngle(shipAngle - windFrom)) || 1,
    };
  }
  // Running Downwind
  const t = (deg - 132) / 48;
  return {
    factor: 0.94 - t * 0.16,
    label: 'Running',
    inIrons: false,
    sweetSpot: false,
    deg,
    tackSign: Math.sign(wrapAngle(shipAngle - windFrom)) || 1,
  };
}

export class PortolanSim {
  constructor(chart, audio, callbacks = {}) {
    this.chart = chart;
    this.audio = audio;
    this.cb = callbacks;

    this.windAngle = chart.voyage.windAngle;
    this.windBaseAngle = chart.voyage.windAngle;
    this.windSpeed = chart.voyage.windSpeed;
    this.time = 0;
    this.elapsed = 0;
    this.finished = false;
    this.sunk = false;

    // Caravel state
    this.ship = {
      x: chart.harbor.x,
      y: chart.harbor.y,
      vx: 0,
      vy: 0,
      angle: 0, // facing east out of Porto Franco
      speed: 0,
      trim: TRIM.FULL,
      sailAngle: 0,
      heel: 0,
      hull: 4,
      maxHull: 4,
      invuln: 0,
      lastTackSign: 0,
      tacks: 0,
      posInfo: evaluatePointOfSail(0, this.windAngle),
    };

    this.track = [{ x: chart.harbor.x, y: chart.harbor.y }];
    this.wake = [];
    this.bellRings = []; // { x, y, r, maxR, alpha }
    this.echoArcs = []; // { x, y, angle, color, alpha, label }
    this.bellCooldown = 0;
    this.shake = 0;

    // Cartography ink-reveal grid (0 = blank vellum, 1 = fully inked sea)
    this.fog = new Float32Array(FOG_COLS * FOG_ROWS);
    this.chartedPct = 0;
    this._revealAround(chart.harbor.x, chart.harbor.y, 175, 1.0);

    // Pre-reveal slight coastal outline on gentle voyages
    if (chart.voyage.fogDensity < 0.55) {
      for (const b of chart.beacons) {
        this._revealAround(b.x, b.y, 65, 0.55);
      }
    }
    this._recomputeCharted();

    // Ambient wind streak particles
    this.windStreaks = [];
    for (let i = 0; i < 42; i++) {
      this.windStreaks.push({
        x: Math.random() * WORLD_W,
        y: Math.random() * WORLD_H,
        len: 26 + Math.random() * 44,
        life: Math.random(),
      });
    }
  }

  _revealAround(wx, wy, radius, strength = 1.0) {
    const cellW = WORLD_W / FOG_COLS;
    const cellH = WORLD_H / FOG_ROWS;
    const r2 = radius * radius;
    const minC = Math.max(0, Math.floor((wx - radius) / cellW));
    const maxC = Math.min(FOG_COLS - 1, Math.ceil((wx + radius) / cellW));
    const minR = Math.max(0, Math.floor((wy - radius) / cellH));
    const maxR = Math.min(FOG_ROWS - 1, Math.ceil((wy + radius) / cellH));

    for (let r = minR; r <= maxR; r++) {
      const cy = (r + 0.5) * cellH;
      for (let c = minC; c <= maxC; c++) {
        const cx = (c + 0.5) * cellW;
        const d2 = (cx - wx) * (cx - wx) + (cy - wy) * (cy - wy);
        if (d2 < r2) {
          const fall = Math.pow(1 - Math.sqrt(d2) / radius, 0.7) * strength;
          const idx = r * FOG_COLS + c;
          if (fall > this.fog[idx]) this.fog[idx] = Math.min(1, fall);
        }
      }
    }
  }

  _recomputeCharted() {
    let sum = 0;
    for (let i = 0; i < this.fog.length; i++) {
      if (this.fog[i] > 0.45) sum++;
    }
    this.chartedPct = Math.round((sum / this.fog.length) * 100);
  }

  fogAt(wx, wy) {
    const c = Math.max(0, Math.min(FOG_COLS - 1, Math.floor((wx / WORLD_W) * FOG_COLS)));
    const r = Math.max(0, Math.min(FOG_ROWS - 1, Math.floor((wy / WORLD_H) * FOG_ROWS)));
    return this.fog[r * FOG_COLS + c];
  }

  ringBell() {
    if (this.bellCooldown > 0 || this.finished || this.sunk) return false;
    this.bellCooldown = 1.35;
    this.bellRings.push({
      x: this.ship.x,
      y: this.ship.y,
      r: 12,
      maxR: 470,
      alpha: 1,
      hitIds: new Set(),
    });
    if (this.audio) this.audio.playBrassBell(523.25, 0.18, 0);
    return true;
  }

  setTrim(delta) {
    this.ship.trim = Math.max(TRIM.FURL, Math.min(TRIM.FULL, this.ship.trim + delta));
  }

  allBeaconsLit() {
    return this.chart.beacons.every((b) => b.lit);
  }

  step(dt, input, isDemo = false) {
    const clampedDt = Math.min(0.05, dt);
    this.time += clampedDt;
    if (!this.finished && !this.sunk && !isDemo) {
      this.elapsed += clampedDt;
    }

    if (this.bellCooldown > 0) this.bellCooldown = Math.max(0, this.bellCooldown - clampedDt);
    if (this.ship.invuln > 0) this.ship.invuln = Math.max(0, this.ship.invuln - clampedDt);
    if (this.shake > 0.05) this.shake *= 0.85;
    else this.shake = 0;

    // Graceful wind shifts on advanced voyages
    if (this.chart.voyage.windShiftRate > 0) {
      this.windAngle = wrapAngle(
        this.windBaseAngle + Math.sin(this.time * this.chart.voyage.windShiftRate * 2.2) * 0.95
      );
    }

    // Update ambient wind streaks across the chart
    const wxDir = Math.cos(this.windAngle);
    const wyDir = Math.sin(this.windAngle);
    const wSpd = 65 * this.windSpeed;
    for (const s of this.windStreaks) {
      s.x += wxDir * wSpd * clampedDt;
      s.y += wyDir * wSpd * clampedDt;
      s.life += clampedDt * 0.38;
      if (s.x < -60) s.x += WORLD_W + 120;
      if (s.x > WORLD_W + 60) s.x -= WORLD_W + 120;
      if (s.y < -60) s.y += WORLD_H + 120;
      if (s.y > WORLD_H + 60) s.y -= WORLD_H + 120;
      if (s.life > 1) s.life -= 1;
    }

    // Update bell echolocation rings
    for (let i = this.bellRings.length - 1; i >= 0; i--) {
      const ring = this.bellRings[i];
      ring.r += 290 * clampedDt;
      ring.alpha = Math.max(0, 1 - ring.r / ring.maxR);

      // Reveal nearby shoals & ping unlit lighthouses!
      for (const s of this.chart.shoals) {
        const d = Math.hypot(s.x - ring.x, s.y - ring.y);
        if (Math.abs(d - ring.r) < 18 && !ring.hitIds.has(`s_${s.x}`)) {
          ring.hitIds.add(`s_${s.x}`);
          s.revealed = Math.max(s.revealed, 0.95);
          s.echoAlpha = 1.0;
          this._revealAround(s.x, s.y, 44, 0.72);
        }
      }
      for (const b of this.chart.beacons) {
        if (b.lit) continue;
        const d = Math.hypot(b.x - ring.x, b.y - ring.y);
        if (Math.abs(d - ring.r) < 22 && !ring.hitIds.has(`b_${b.id}`)) {
          ring.hitIds.add(`b_${b.id}`);
          b.echoAlpha = 1.0;
          const ang = Math.atan2(b.y - this.ship.y, b.x - this.ship.x);
          this.echoArcs.push({
            x: b.x,
            y: b.y,
            fromX: this.ship.x,
            fromY: this.ship.y,
            angle: ang,
            alpha: 1.0,
            label: b.label,
          });
          this._revealAround(b.x, b.y, 58, 0.65);
          if (this.audio) this.audio.playEchoReply(d / ring.maxR);
        }
      }
      if (ring.r >= ring.maxR) this.bellRings.splice(i, 1);
    }

    for (let i = this.echoArcs.length - 1; i >= 0; i--) {
      this.echoArcs[i].alpha -= clampedDt * 0.38;
      if (this.echoArcs[i].alpha <= 0) this.echoArcs.splice(i, 1);
    }
    for (const b of this.chart.beacons) {
      if (b.echoAlpha > 0) b.echoAlpha = Math.max(0, b.echoAlpha - clampedDt * 0.35);
      if (b.lit && b.litAnim < 1) b.litAnim = Math.min(1, b.litAnim + clampedDt * 2.2);
    }
    for (const s of this.chart.shoals) {
      if (s.echoAlpha > 0) s.echoAlpha = Math.max(0, s.echoAlpha - clampedDt * 0.35);
    }

    if (this.finished || this.sunk) {
      this.audio && this.audio.updateSeaMotion(0.05, false, 0);
      return;
    }

    // Demo autopilot for live title backdrop
    let steer = input.steer || 0;
    if (isDemo) {
      const nextB = this.chart.beacons.find((b) => !b.lit) || this.chart.harbor;
      const desired = Math.atan2(nextB.y - this.ship.y, nextB.x - this.ship.x);
      let diff = wrapAngle(desired - this.ship.angle);
      steer = Math.max(-1, Math.min(1, diff * 1.8));
      this.ship.trim = TRIM.FULL;
      if (Math.random() < 0.008) this.ringBell();
    }

    // Helm turning (reefing sail gives sharper maneuverability!)
    const turnRate = this.ship.trim === TRIM.REEF ? 2.45 : this.ship.trim === TRIM.FURL ? 2.1 : 1.9;
    this.ship.angle = wrapAngle(this.ship.angle + steer * turnRate * clampedDt);

    // Evaluate real sailing polar speed
    const pos = evaluatePointOfSail(this.ship.angle, this.windAngle);
    this.ship.posInfo = pos;

    // Count deliberate tacks across the wind
    if (!pos.inIrons && this.ship.lastTackSign !== 0 && pos.tackSign !== this.ship.lastTackSign) {
      this.ship.tacks++;
    }
    if (!pos.inIrons) this.ship.lastTackSign = pos.tackSign;

    const trimFactor = this.ship.trim === TRIM.FULL ? 1.0 : this.ship.trim === TRIM.REEF ? 0.62 : 0.08;
    const maxCruise = 148 * this.windSpeed;
    const targetSpeed = maxCruise * pos.factor * trimFactor;

    // Smooth sail visual boom angle & heel
    const targetSail = pos.inIrons
      ? Math.sin(this.time * 28) * 0.25
      : pos.tackSign * (0.28 + (pos.deg / 180) * 0.85);
    this.ship.sailAngle += (targetSail - this.ship.sailAngle) * Math.min(1, clampedDt * 6);
    this.ship.heel += (pos.tackSign * pos.factor * trimFactor - this.ship.heel) * Math.min(1, clampedDt * 4);

    // Apply forward keel propulsion + water drag
    const thrustX = Math.cos(this.ship.angle) * targetSpeed;
    const thrustY = Math.sin(this.ship.angle) * targetSpeed;
    const accel = 2.6;
    this.ship.vx += (thrustX - this.ship.vx) * Math.min(1, accel * clampedDt);
    this.ship.vy += (thrustY - this.ship.vy) * Math.min(1, accel * clampedDt);

    // Swirling ocean gyre forces
    for (const g of this.chart.gyres) {
      const dx = this.ship.x - g.x;
      const dy = this.ship.y - g.y;
      const dist = Math.hypot(dx, dy);
      if (dist < g.r && dist > 6) {
        const norm = 1 - dist / g.r;
        const tx = (-dy / dist) * g.spin;
        const ty = (dx / dist) * g.spin;
        // Tangential slingshot + gentle inward pull
        const pull = g.strength * norm;
        this.ship.vx += (tx * pull * 1.45 - (dx / dist) * pull * 0.35) * clampedDt * 2.2;
        this.ship.vy += (ty * pull * 1.45 - (dy / dist) * pull * 0.35) * clampedDt * 2.2;
      }
    }

    const nextX = Math.max(24, Math.min(WORLD_W - 24, this.ship.x + this.ship.vx * clampedDt));
    const nextY = Math.max(24, Math.min(WORLD_H - 24, this.ship.y + this.ship.vy * clampedDt));

    // Island coastline collision (smooth elastic bounce off shoreline)
    let collided = false;
    for (const isl of this.chart.islands) {
      if (pointInIsland(nextX, nextY, isl, 10)) {
        const ang = Math.atan2(this.ship.y - isl.y, this.ship.x - isl.x);
        this.ship.vx = Math.cos(ang) * 58;
        this.ship.vy = Math.sin(ang) * 58;
        this.ship.x += Math.cos(ang) * 5;
        this.ship.y += Math.sin(ang) * 5;
        collided = true;
        if (this.ship.invuln <= 0 && !isDemo) {
          this._takeHullDamage('Grazed rocky headland!');
        }
        break;
      }
    }
    if (!collided) {
      this.ship.x = nextX;
      this.ship.y = nextY;
    }

    // Submerged shoals collision (reveal permanently once discovered!)
    for (const s of this.chart.shoals) {
      const d = Math.hypot(this.ship.x - s.x, this.ship.y - s.y);
      if (d < s.r + 75) {
        s.revealed = Math.min(1, s.revealed + clampedDt * 1.8);
      }
      if (d < s.r + 7 && this.ship.invuln <= 0 && !isDemo) {
        const ang = Math.atan2(this.ship.y - s.y, this.ship.x - s.x);
        this.ship.vx = Math.cos(ang) * 65;
        this.ship.vy = Math.sin(ang) * 65;
        s.revealed = 1;
        this._takeHullDamage('Struck submerged shoal!');
      }
    }

    this.ship.speed = Math.hypot(this.ship.vx, this.ship.vy);

    // Reveal parchment sea around ship (ink the chart!)
    const visionR = 148 - this.chart.voyage.fogDensity * 36;
    this._revealAround(this.ship.x, this.ship.y, visionR, 1.0);
    if (Math.floor(this.time * 10) !== Math.floor((this.time - clampedDt) * 10)) {
      this._recomputeCharted();
    }

    // Record crisp vermilion rhumb trail & foam wake
    const lastPt = this.track[this.track.length - 1];
    if (Math.hypot(this.ship.x - lastPt.x, this.ship.y - lastPt.y) > 9) {
      this.track.push({ x: this.ship.x, y: this.ship.y });
      if (this.track.length > 900) this.track.shift();
    }
    if (this.ship.speed > 24 && Math.random() < 0.65) {
      this.wake.push({
        x: this.ship.x - Math.cos(this.ship.angle) * 12,
        y: this.ship.y - Math.sin(this.ship.angle) * 12,
        r: 2.5 + (this.ship.speed / 160) * 3,
        alpha: 0.65,
      });
    }
    for (let i = this.wake.length - 1; i >= 0; i--) {
      this.wake[i].r += clampedDt * 8;
      this.wake[i].alpha -= clampedDt * 0.55;
      if (this.wake[i].alpha <= 0) this.wake.splice(i, 1);
    }

    // Check coastal lighthouse beacons
    for (const b of this.chart.beacons) {
      if (b.lit) continue;
      if (Math.hypot(this.ship.x - b.x, this.ship.y - b.y) < b.r + 16) {
        b.lit = true;
        this._revealAround(b.x, b.y, 175, 1.0);
        this._recomputeCharted();
        if (!isDemo) {
          this.audio && this.audio.playLuteChord(false);
          this.cb.onBeaconLit && this.cb.onBeaconLit(b);
          if (this.allBeaconsLit() && !this.chart.voyage.returnToHarbor) {
            this._completeVoyage();
          }
        }
      }
    }

    // Check return to Home Harbor if required
    if (!isDemo && this.chart.voyage.returnToHarbor && this.allBeaconsLit()) {
      if (Math.hypot(this.ship.x - this.chart.harbor.x, this.ship.y - this.chart.harbor.y) < this.chart.harbor.r + 14) {
        this._completeVoyage();
      }
    }

    this.audio && this.audio.updateSeaMotion(Math.min(1, this.ship.speed / 160), pos.inIrons && this.ship.trim !== TRIM.FURL, this.chart.voyage.windShiftRate * 6);
  }

  _takeHullDamage(msg) {
    this.ship.invuln = 1.4;
    this.ship.hull = Math.max(0, this.ship.hull - 1);
    this.shake = 7;
    this.audio && this.audio.playHullBump();
    this.cb.onHullHit && this.cb.onHullHit(msg, this.ship.hull);
    if (this.ship.hull <= 0) {
      this.sunk = true;
      this.cb.onSunk && this.cb.onSunk();
    }
  }

  _completeVoyage() {
    this.finished = true;
    this._recomputeCharted();
    const par = this.chart.voyage.parTime;
    let grade = 'C';
    if (this.elapsed <= par && this.ship.hull >= 4) grade = 'S';
    else if (this.elapsed <= par * 1.28 && this.ship.hull >= 3) grade = 'A';
    else if (this.elapsed <= par * 1.65) grade = 'B';
    this.audio && this.audio.playLuteChord(true);
    this.cb.onComplete &&
      this.cb.onComplete({
        elapsed: this.elapsed,
        grade,
        chartedPct: this.chartedPct,
        hull: this.ship.hull,
        tacks: this.ship.tacks,
      });
  }
}
