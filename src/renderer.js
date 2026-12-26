// PORTOLAN — 1311 Illuminated Vellum, Iron-Gall Ink, Lapis & Vermilion Chart Renderer

import { WORLD_W, WORLD_H } from './charts.js';
import { FOG_COLS, FOG_ROWS, TRIM } from './physics.js';

const PAL = {
  vellum: '#f3ead6',
  vellumDark: '#e4d4b4',
  vellumEdge: '#cbb489',
  ink: '#211811',
  inkSoft: 'rgba(33, 24, 17, 0.55)',
  inkFaint: 'rgba(33, 24, 17, 0.16)',
  vermilion: '#b83b2a',
  vermilionSoft: 'rgba(184, 59, 42, 0.34)',
  lapis: '#234c74',
  lapisWash: 'rgba(35, 76, 116, 0.15)',
  verdigris: '#387560',
  verdigrisSoft: 'rgba(56, 117, 96, 0.24)',
  gold: '#c9972e',
  goldBright: '#e8bf5a',
  land: '#e7d7b7',
  landShade: '#d5be95',
};

export class PortolanRenderer {
  constructor() {
    this.vellumCache = null;
    this.cachedSeed = null;
    this.fogCanvas = document.createElement('canvas');
    this.fogCanvas.width = FOG_COLS;
    this.fogCanvas.height = FOG_ROWS;
    this.fogCtx = this.fogCanvas.getContext('2d');
  }

  _buildVellumBase(chart) {
    const c = document.createElement('canvas');
    c.width = WORLD_W;
    c.height = WORLD_H;
    const ctx = c.getContext('2d');

    // Warm calfskin vellum base gradient
    const grad = ctx.createRadialGradient(
      WORLD_W * 0.5, WORLD_H * 0.48, 120,
      WORLD_W * 0.5, WORLD_H * 0.5, WORLD_W * 0.68
    );
    grad.addColorStop(0, '#f7f0df');
    grad.addColorStop(0.7, PAL.vellum);
    grad.addColorStop(1, '#dfd0b1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Subtle organic parchment grain speckles
    ctx.fillStyle = 'rgba(130, 98, 56, 0.045)';
    for (let i = 0; i < 1600; i++) {
      const x = ((i * 397) % WORLD_W);
      const y = ((i * 751 + (i % 7) * 19) % WORLD_H);
      ctx.fillRect(x, y, 2 + (i % 3), 1 + (i % 2));
    }

    // Authentic 16-wind Rhumb-Line Network radiating from the primary Compass Rose
    const rx = chart.rose.x;
    const ry = chart.rose.y;
    const maxLen = WORLD_W * 1.3;
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + Math.cos(a) * maxLen, ry + Math.sin(a) * maxLen);
      if (i % 4 === 0) {
        ctx.strokeStyle = 'rgba(184, 59, 42, 0.24)'; // Vermilion cardinal winds
        ctx.lineWidth = 1.1;
      } else if (i % 2 === 0) {
        ctx.strokeStyle = 'rgba(33, 24, 17, 0.16)'; // Iron-gall principal winds
        ctx.lineWidth = 0.85;
      } else {
        ctx.strokeStyle = 'rgba(56, 117, 96, 0.18)'; // Verdigris half-winds
        ctx.lineWidth = 0.7;
      }
      ctx.stroke();
    }

    // Secondary Portolan outer ring vertices (16-gon ring connecting rhumb intersections)
    const ringR = 290;
    ctx.strokeStyle = 'rgba(33, 24, 17, 0.11)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    ctx.arc(rx, ry, ringR, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      const vx = rx + Math.cos((i / 8) * Math.PI * 2) * ringR;
      const vy = ry + Math.sin((i / 8) * Math.PI * 2) * ringR;
      for (let j = 0; j < 8; j++) {
        const a2 = (j / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.lineTo(vx + Math.cos(a2) * 320, vy + Math.sin(a2) * 320);
        ctx.strokeStyle = j % 2 === 0 ? 'rgba(33, 24, 17, 0.055)' : 'rgba(56, 117, 96, 0.06)';
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }
    }
    ctx.restore();

    // Ornate central Portolan Wind Rose
    this._drawDecorativeRose(ctx, rx, ry, chart.rose.r);

    // Double Manuscript Border Frame with Degree Ticks
    ctx.save();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, WORLD_W - 24, WORLD_H - 24);
    ctx.lineWidth = 0.9;
    ctx.strokeRect(18, 18, WORLD_W - 36, WORLD_H - 36);

    // Alternating ink scale bars along border
    for (let x = 24; x < WORLD_W - 36; x += 48) {
      ctx.fillStyle = ((x / 48) | 0) % 2 === 0 ? PAL.ink : PAL.vermilion;
      ctx.fillRect(x, 12, 24, 6);
      ctx.fillRect(x, WORLD_H - 18, 24, 6);
    }
    for (let y = 24; y < WORLD_H - 36; y += 48) {
      ctx.fillStyle = ((y / 48) | 0) % 2 === 0 ? PAL.ink : PAL.vermilion;
      ctx.fillRect(12, y, 6, 24);
      ctx.fillRect(WORLD_W - 18, y, 6, 24);
    }

    // Cartographer's watermark calligraphy in top-left margin
    ctx.font = 'italic 600 13px "Cormorant Garamond", Georgia, serif';
    ctx.fillStyle = 'rgba(33, 24, 17, 0.45)';
    ctx.fillText(`MARE NOSTRUM · ANNO DOMINI ${chart.voyage.year}`, 32, 40);
    ctx.restore();

    this.vellumCache = c;
    this.cachedSeed = chart.voyage.id;
  }

  _drawDecorativeRose(ctx, cx, cy, r) {
    ctx.save();
    ctx.translate(cx, cy);
    // Concentric fine rings
    ctx.strokeStyle = 'rgba(33, 24, 17, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // 16 star points
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 - Math.PI / 2;
      const isCard = i % 4 === 0;
      const isInter = i % 2 === 0 && !isCard;
      const len = isCard ? r : isInter ? r * 0.72 : r * 0.48;
      const w = isCard ? 9 : isInter ? 6 : 3.5;

      // Left half
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a - 0.16) * w, Math.sin(a - 0.16) * w);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.closePath();
      ctx.fillStyle = isCard
        ? i === 0 ? PAL.vermilion : PAL.ink
        : isInter
        ? PAL.lapis
        : PAL.verdigris;
      ctx.globalAlpha = 0.28;
      ctx.fill();

      // Right half (gold leaf / cream)
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a + 0.16) * w, Math.sin(a + 0.16) * w);
      ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
      ctx.closePath();
      ctx.fillStyle = isCard ? PAL.gold : '#f7f0df';
      ctx.globalAlpha = 0.24;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  _drawIsland(ctx, isl, reveal) {
    if (reveal < 0.08) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, reveal * 1.15);

    const tracePoly = (scale = 1) => {
      const pts = isl.pts;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const next = pts[(i + 1) % pts.length];
        const x1 = isl.x + (p.x - isl.x) * scale;
        const y1 = isl.y + (p.y - isl.y) * scale;
        const x2 = isl.x + (next.x - isl.x) * scale;
        const y2 = isl.y + (next.y - isl.y) * scale;
        const mx = (x1 + x2) * 0.5;
        const my = (y1 + y2) * 0.5;
        if (i === 0) ctx.moveTo(mx, my);
        else ctx.quadraticCurveTo(x1, y1, mx, my);
      }
      ctx.closePath();
    };

    // Bathymetric coastal ink ripples outside shoreline
    ctx.strokeStyle = 'rgba(35, 76, 116, 0.28)';
    ctx.lineWidth = 1;
    tracePoly(1.16);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(35, 76, 116, 0.15)';
    tracePoly(1.3);
    ctx.stroke();

    // Parchment land fill with subtle warm wash
    tracePoly(1.0);
    ctx.fillStyle = PAL.land;
    ctx.fill();

    // Inner coastal shadow band (authentic Portolan coastal tint)
    ctx.save();
    ctx.clip();
    tracePoly(0.84);
    ctx.fillStyle = '#efe2c6';
    ctx.fill();

    // Hand-inked tiny medieval hill mounds near island center
    ctx.strokeStyle = 'rgba(33, 24, 17, 0.32)';
    ctx.lineWidth = 1.1;
    for (let h = -1; h <= 1; h++) {
      const hx = isl.x + h * 11;
      const hy = isl.y + Math.abs(h) * 4;
      ctx.beginPath();
      ctx.arc(hx, hy, 8, Math.PI, 0);
      ctx.stroke();
    }
    ctx.restore();

    // Crisp Iron-Gall Coastline Pen Stroke
    tracePoly(1.0);
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.85;
    ctx.stroke();

    // Coastal Latin/Italian place name calligraphy
    if (reveal > 0.35) {
      ctx.font = 'italic 600 12px "Cormorant Garamond", Georgia, serif';
      ctx.fillStyle = 'rgba(33, 24, 17, 0.78)';
      ctx.textAlign = 'center';
      ctx.fillText(isl.name, isl.x, isl.y + isl.maxR + 15);
    }

    ctx.restore();
  }

  _drawGyre(ctx, g, time, reveal) {
    if (reveal < 0.1) return;
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.globalAlpha = Math.min(0.85, reveal);
    const rot = time * 1.1 * g.spin + g.phase;
    ctx.rotate(rot);

    // Subtle lapis vortex wash
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, g.r);
    grad.addColorStop(0, 'rgba(35, 76, 116, 0.26)');
    grad.addColorStop(1, 'rgba(35, 76, 116, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, g.r, 0, Math.PI * 2);
    ctx.fill();

    // Hand-inked twin spiral arms
    ctx.strokeStyle = PAL.lapis;
    ctx.lineWidth = 1.35;
    for (let arm = 0; arm < 3; arm++) {
      ctx.beginPath();
      const baseA = (arm / 3) * Math.PI * 2;
      for (let t = 0.12; t <= 1; t += 0.05) {
        const rr = t * g.r * 0.92;
        const aa = baseA + t * 3.4 * g.spin;
        const px = Math.cos(aa) * rr;
        const py = Math.sin(aa) * rr;
        if (t <= 0.13) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawShoal(ctx, s) {
    const vis = Math.max(s.revealed, s.echoAlpha);
    if (vis < 0.05) return;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.globalAlpha = Math.min(1, vis);

    // Vermilion danger cross-ring on echo
    if (s.echoAlpha > 0.05) {
      ctx.strokeStyle = PAL.vermilion;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, s.r + 6 + (1 - s.echoAlpha) * 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Portolan stippled reef crosses (classic medieval chart shoal markers '+ + +')
    ctx.strokeStyle = PAL.vermilion;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, s.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = 'rgba(184, 59, 42, 0.12)';
    ctx.fill();

    ctx.strokeStyle = PAL.vermilion;
    ctx.lineWidth = 1.4;
    const pts = [
      [-s.r * 0.4, -s.r * 0.2],
      [s.r * 0.35, -s.r * 0.25],
      [0, s.r * 0.32],
    ];
    for (const [px, py] of pts) {
      ctx.beginPath();
      ctx.moveTo(px - 3.5, py);
      ctx.lineTo(px + 3.5, py);
      ctx.moveTo(px, py - 3.5);
      ctx.lineTo(px, py + 3.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawHarbor(ctx, harbor, readyToReturn, time) {
    ctx.save();
    ctx.translate(harbor.x, harbor.y);

    if (readyToReturn) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 4.5);
      ctx.strokeStyle = PAL.gold;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, harbor.r + 6 + pulse * 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Stone jetty arc
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, harbor.r, Math.PI * 0.65, Math.PI * 1.35);
    ctx.stroke();

    // Warm anchor medallion
    ctx.fillStyle = readyToReturn ? 'rgba(201, 151, 46, 0.24)' : 'rgba(184, 59, 42, 0.12)';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = readyToReturn ? PAL.gold : PAL.vermilion;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Hand-drawn Anchor glyph
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.arc(0, -6, 2.6, 0, Math.PI * 2);
    ctx.moveTo(0, -3.4);
    ctx.lineTo(0, 7);
    ctx.moveTo(-5, -1);
    ctx.lineTo(5, -1);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 2, 6.5, 0.22 * Math.PI, 0.78 * Math.PI);
    ctx.stroke();

    ctx.font = '700 11.5px "Cinzel", Georgia, serif';
    ctx.fillStyle = PAL.vermilion;
    ctx.textAlign = 'center';
    ctx.fillText(readyToReturn ? 'RETURN TO PORT' : harbor.name.toUpperCase(), 0, harbor.r + 14);
    ctx.restore();
  }

  _drawBeacon(ctx, b, time, reveal) {
    const vis = Math.max(b.lit ? 1 : 0, b.echoAlpha, reveal * 0.9);
    if (vis < 0.06) return;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.globalAlpha = Math.min(1, vis);

    // Gold-leaf rotating sunbeam rays when lit!
    if (b.lit) {
      ctx.save();
      ctx.rotate(time * 0.55);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, 38 * b.litAnim, a - 0.14, a + 0.14);
        ctx.closePath();
        ctx.fillStyle = 'rgba(232, 191, 90, 0.24)';
        ctx.fill();
      }
      ctx.restore();
    } else if (b.echoAlpha > 0.05) {
      // Echo shimmer halo
      ctx.strokeStyle = PAL.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 22 + (1 - b.echoAlpha) * 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Capture harbor ring
    ctx.strokeStyle = b.lit ? PAL.gold : 'rgba(33, 24, 17, 0.4)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Inked stone lighthouse tower
    ctx.fillStyle = b.lit ? '#f6e4b8' : PAL.land;
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, 9);
    ctx.lineTo(-4, -8);
    ctx.lineTo(4, -8);
    ctx.lineTo(6, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Lantern cupola & flame
    ctx.fillStyle = b.lit ? PAL.goldBright : '#c8bba1';
    ctx.beginPath();
    ctx.arc(0, -10, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (b.lit) {
      ctx.fillStyle = PAL.vermilion;
      ctx.beginPath();
      ctx.arc(0, -10, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = '700 10.5px "Cinzel", Georgia, serif';
    ctx.fillStyle = b.lit ? PAL.vermilion : PAL.inkSoft;
    ctx.textAlign = 'center';
    ctx.fillText(b.label, 0, 23);
    ctx.restore();
  }

  _drawCaravel(ctx, ship, time) {
    ctx.save();
    ctx.translate(ship.x, ship.y);
    ctx.rotate(ship.angle);

    // Invulnerability blink after grazing reef
    if (ship.invuln > 0 && Math.floor(time * 14) % 2 === 0) {
      ctx.globalAlpha = 0.55;
    }

    // Golden reach speed ribbons when in Beam/Broad Reach sweet spot!
    if (ship.posInfo.sweetSpot && ship.trim !== TRIM.FURL && ship.speed > 75) {
      ctx.strokeStyle = 'rgba(201, 151, 46, 0.55)';
      ctx.lineWidth = 1.4;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(-14, s * 8);
        ctx.lineTo(-28 - (ship.speed / 150) * 14, s * 11);
        ctx.stroke();
      }
    }

    // Wooden caravel hull (pointing +X)
    ctx.fillStyle = '#7e4b2b';
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(16, 0); // Bow
    ctx.quadraticCurveTo(8, 8.5, -12, 6.5);
    ctx.lineTo(-14, -6.5);
    ctx.quadraticCurveTo(8, -8.5, 16, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner timber deck plank
    ctx.fillStyle = '#c49663';
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.quadraticCurveTo(5, 5.2, -9.5, 4);
    ctx.lineTo(-11, -4);
    ctx.quadraticCurveTo(5, -5.2, 11, 0);
    ctx.closePath();
    ctx.fill();

    // Bowsprit
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(22, 0);
    ctx.stroke();

    // Billowing Lateen Sail (curved based on tack, trim & luffing!)
    if (ship.trim !== TRIM.FURL) {
      const sailScale = ship.trim === TRIM.FULL ? 1.0 : 0.65;
      const flutter = ship.posInfo.inIrons ? Math.sin(time * 36) * 3.5 : 0;
      const belly = (ship.posInfo.inIrons ? 2 : 9.5) * sailScale * (ship.posInfo.tackSign || 1);

      ctx.save();
      ctx.rotate(ship.sailAngle * 0.55);
      // Yardarm
      ctx.strokeStyle = PAL.ink;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(1, -13 * sailScale);
      ctx.lineTo(1, 13 * sailScale);
      ctx.stroke();

      // Canvas sail billow
      ctx.fillStyle = ship.posInfo.sweetSpot ? '#fffaf0' : '#f4ecd8';
      ctx.strokeStyle = ship.posInfo.inIrons ? PAL.vermilion : PAL.ink;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(1, -12.5 * sailScale);
      ctx.quadraticCurveTo(1 + belly + flutter, 0, 1, 12.5 * sailScale);
      ctx.quadraticCurveTo(1 + belly * 0.38, 0, 1, -12.5 * sailScale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny Venetian vermilion cross on main sail!
      ctx.strokeStyle = PAL.vermilion;
      ctx.lineWidth = 1.3;
      const cx = 1 + belly * 0.64;
      ctx.beginPath();
      ctx.moveTo(cx - 2.6, 0);
      ctx.lineTo(cx + 2.6, 0);
      ctx.moveTo(cx, -2.6);
      ctx.lineTo(cx, 2.6);
      ctx.stroke();
      ctx.restore();
    }

    // Mast pin
    ctx.fillStyle = PAL.ink;
    ctx.beginPath();
    ctx.arc(1, 0, 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // Diegetic Points-of-Sail Polar Rose Dial (bottom-right of parchment)
  _drawPolarDial(ctx, sim) {
    const cx = WORLD_W - 92;
    const cy = WORLD_H - 104;
    const r = 50;
    const windFrom = sim.windAngle + Math.PI;

    ctx.save();
    ctx.translate(cx, cy);

    // Parchment medallion backing
    ctx.fillStyle = 'rgba(247, 240, 223, 0.92)';
    ctx.beginPath();
    ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PAL.ink;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(33, 24, 17, 0.25)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(0, 0, r + 5, 0, Math.PI * 2);
    ctx.stroke();

    // Rotate sectors to align with wind-from direction
    ctx.save();
    ctx.rotate(windFrom);

    // Red "In Irons" No-Go Wedge (+/- 32 deg)
    const noGo = (32 * Math.PI) / 180;
    ctx.fillStyle = 'rgba(184, 59, 42, 0.24)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, -noGo, noGo);
    ctx.closePath();
    ctx.fill();

    // Gold "Beam / Broad Reach" Sweet Spot Arcs (75..132 deg on both tacks)
    const s0 = (75 * Math.PI) / 180;
    const s1 = (132 * Math.PI) / 180;
    ctx.fillStyle = 'rgba(201, 151, 46, 0.28)';
    for (const sign of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r, sign > 0 ? s0 : -s1, sign > 0 ? s1 : -s0);
      ctx.closePath();
      ctx.fill();
    }

    // Wind-from feathered arrow pointing inward from edge
    ctx.strokeStyle = PAL.lapis;
    ctx.fillStyle = PAL.lapis;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(r + 5, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(12, 0);
    ctx.lineTo(20, -4.5);
    ctx.lineTo(20, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Ship heading needle (vermilion / gold)
    ctx.save();
    ctx.rotate(sim.ship.angle);
    ctx.strokeStyle = sim.ship.posInfo.sweetSpot ? PAL.gold : PAL.vermilion;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-10, 0);
    ctx.lineTo(r - 6, 0);
    ctx.stroke();
    ctx.fillStyle = sim.ship.posInfo.sweetSpot ? PAL.gold : PAL.vermilion;
    ctx.beginPath();
    ctx.moveTo(r - 3, 0);
    ctx.lineTo(r - 12, -4);
    ctx.lineTo(r - 12, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Center pin
    ctx.fillStyle = PAL.ink;
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Point-of-sail caption underneath
    ctx.font = '700 10px "Cinzel", Georgia, serif';
    ctx.fillStyle = sim.ship.posInfo.inIrons ? PAL.vermilion : PAL.ink;
    ctx.textAlign = 'center';
    ctx.fillText(sim.ship.posInfo.label.toUpperCase(), 0, r + 21);

    ctx.restore();
  }

  render(ctx, sim, width, height) {
    if (!this.vellumCache || this.cachedSeed !== sim.chart.voyage.id) {
      this._buildVellumBase(sim.chart);
    }

    ctx.save();
    const scaleX = width / WORLD_W;
    const scaleY = height / WORLD_H;
    ctx.scale(scaleX, scaleY);

    if (sim.shake > 0) {
      ctx.translate((Math.random() - 0.5) * sim.shake, (Math.random() - 0.5) * sim.shake);
    }

    // 1. Base illuminated vellum + rhumb network + compass rose
    ctx.drawImage(this.vellumCache, 0, 0);

    // 2. Charted Lapis Watercolor Sea Wash (from live fog grid!)
    const fCtx = this.fogCtx;
    const img = fCtx.createImageData(FOG_COLS, FOG_ROWS);
    const d = img.data;
    for (let i = 0; i < sim.fog.length; i++) {
      const v = sim.fog[i];
      const p4 = i << 2;
      // Ground lapis blue pigment wash proportional to charted ink
      d[p4] = 35;
      d[p4 + 1] = 82;
      d[p4 + 2] = 122;
      d[p4 + 3] = Math.round(v * 52);
    }
    fCtx.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.fogCanvas, 0, 0, WORLD_W, WORLD_H);
    ctx.restore();

    // 3. Subtle wind streaks drifting across the sea (teaching wind direction visually!)
    const wx = Math.cos(sim.windAngle);
    const wy = Math.sin(sim.windAngle);
    ctx.strokeStyle = 'rgba(35, 76, 116, 0.24)';
    ctx.lineWidth = 1.15;
    for (const s of sim.windStreaks) {
      const a = Math.sin(s.life * Math.PI);
      if (a <= 0.05) continue;
      ctx.globalAlpha = a * 0.55;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + wx * s.len, s.y + wy * s.len);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 4. Swirling Gyres
    for (const g of sim.chart.gyres) {
      const rev = Math.max(sim.fogAt(g.x, g.y), 1 - sim.chart.voyage.fogDensity * 0.85);
      this._drawGyre(ctx, g, sim.time, rev);
    }

    // 5. Submerged Shoals
    for (const s of sim.chart.shoals) {
      this._drawShoal(ctx, s);
    }

    // 6. Hand-inked Islands & Coastlines
    for (const isl of sim.chart.islands) {
      const rev = Math.max(
        sim.fogAt(isl.x, isl.y),
        sim.fogAt(isl.x + isl.baseR * 0.7, isl.y),
        sim.fogAt(isl.x - isl.baseR * 0.7, isl.y),
        sim.fogAt(isl.x, isl.y + isl.baseR * 0.7),
        sim.fogAt(isl.x, isl.y - isl.baseR * 0.7),
        1 - sim.chart.voyage.fogDensity * 0.82
      );
      this._drawIsland(ctx, isl, rev);
    }

    // 7. Persistent Vermilion Voyage Track (inked across the Portolan chart!)
    if (sim.track.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(184, 59, 42, 0.52)';
      ctx.lineWidth = 1.7;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(sim.track[0].x, sim.track[0].y);
      for (let i = 1; i < sim.track.length; i++) {
        ctx.lineTo(sim.track[i].x, sim.track[i].y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 8. Expanding Golden Sounding-Bell Rings & Echo Bearing Lines
    for (const ring of sim.bellRings) {
      ctx.save();
      ctx.strokeStyle = PAL.gold;
      ctx.globalAlpha = ring.alpha * 0.85;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (const ea of sim.echoArcs) {
      ctx.save();
      ctx.strokeStyle = PAL.gold;
      ctx.globalAlpha = ea.alpha * 0.75;
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3, 5]);
      ctx.beginPath();
      ctx.moveTo(ea.fromX, ea.fromY);
      ctx.lineTo(ea.x, ea.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 9. Home Harbor & Coastal Beacons
    const readyReturn = sim.chart.voyage.returnToHarbor && sim.allBeaconsLit();
    this._drawHarbor(ctx, sim.chart.harbor, readyReturn, sim.time);

    for (const b of sim.chart.beacons) {
      const rev = Math.max(sim.fogAt(b.x, b.y), 1 - sim.chart.voyage.fogDensity * 0.65);
      this._drawBeacon(ctx, b, sim.time, rev);
    }

    // 10. Crisp White-Ink Bow Wake Rings
    for (const w of sim.wake) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 250, 238, ${w.alpha * 0.8})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 11. The Lateen Caravel
    this._drawCaravel(ctx, sim.ship, sim.time);

    // 12. Live Polar Wind-Rose Gauge
    this._drawPolarDial(ctx, sim);

    ctx.restore();
  }
}
