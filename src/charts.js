// PORTOLAN — 14th-Century Mediterranean Archipelago Generator & 5 Curated Voyages + Daily Chart
// World coordinate space: 1200 x 760 parchment sea units

export const WORLD_W = 1200;
export const WORLD_H = 760;

export function mkRng(seed) {
  let s = Math.floor(seed) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 48271) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function dateSeed(isoDate) {
  let h = 2166136261;
  for (let i = 0; i < isoDate.length; i++) {
    h ^= isoDate.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % 900000 + 10001;
}

const PORTOLAN_NAMES = [
  'Capo Bianco', 'Porto Venere', 'Isola d’Elba', 'Scoglio Rosso', 'Monte Circeo',
  'Punta Licosa', 'Cala Smeralda', 'Torre del Faro', 'Baia di Corfu', 'Capo Spartivento',
  'Rocca Antica', 'Mare Nostrum', 'Golfo di Zante', 'Isola del Vento', 'Porto Santo',
  'Capo Tramontana', 'Scilla', 'Lampedusa', 'Isola d’Oro', 'Capo Levante',
];

function makeIsland(cx, cy, baseR, rng, name) {
  const verts = 18;
  const pts = [];
  const p1 = rng() * Math.PI * 2;
  const p2 = rng() * Math.PI * 2;
  const p3 = rng() * Math.PI * 2;
  let maxR = baseR;
  for (let i = 0; i < verts; i++) {
    const a = (i / verts) * Math.PI * 2;
    const wave =
      1 +
      0.16 * Math.sin(a * 2 + p1) +
      0.11 * Math.cos(a * 3 + p2) +
      0.06 * Math.sin(a * 5 + p3);
    const r = baseR * wave;
    if (r > maxR) maxR = r;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, a, r });
  }
  return { x: cx, y: cy, baseR, maxR, pts, name };
}

export function pointInIsland(px, py, isl, margin = 0) {
  const dx = px - isl.x;
  const dy = py - isl.y;
  const distSq = dx * dx + dy * dy;
  const bound = isl.maxR + margin;
  if (distSq > bound * bound) return false;
  // Angular interpolation along radial polygon
  let ang = Math.atan2(dy, dx);
  if (ang < 0) ang += Math.PI * 2;
  const n = isl.pts.length;
  const f = (ang / (Math.PI * 2)) * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const t = f - Math.floor(f);
  const rAtAng = isl.pts[i0].r * (1 - t) + isl.pts[i1].r * t;
  return Math.sqrt(distSq) < rAtAng + margin;
}

export const VOYAGES = [
  {
    id: 'v1_genoa',
    roman: 'I',
    title: 'Gulf of Genoa',
    year: '1311',
    subtitle: 'Steady Tramontana wind · 3 coastal beacons',
    windAngle: Math.PI * 0.35, // blowing toward SE
    windSpeed: 1.0,
    windShiftRate: 0,
    fogDensity: 0.45,
    parTime: 48,
    seed: 1311,
    beaconCount: 3,
    gyreCount: 0,
    shoalCount: 3,
    islandCount: 6,
    returnToHarbor: false,
  },
  {
    id: 'v2_messina',
    roman: 'II',
    title: 'Strait of the Rhumb',
    year: '1339',
    subtitle: 'Headwind channels · Beat upwind across 4 beacons',
    windAngle: Math.PI * 0.92, // blowing West — forces tacking East!
    windSpeed: 1.08,
    windShiftRate: 0.015,
    fogDensity: 0.62,
    parTime: 64,
    seed: 1339,
    beaconCount: 4,
    gyreCount: 1,
    shoalCount: 5,
    islandCount: 8,
    returnToHarbor: false,
  },
  {
    id: 'v3_ionian',
    roman: 'III',
    title: 'The Ionian Gyres',
    year: '1375',
    subtitle: 'Swirling sea currents · Ride eddies to 4 beacons',
    windAngle: -Math.PI * 0.25,
    windSpeed: 1.05,
    windShiftRate: 0.03,
    fogDensity: 0.72,
    parTime: 72,
    seed: 1375,
    beaconCount: 4,
    gyreCount: 3,
    shoalCount: 6,
    islandCount: 7,
    returnToHarbor: false,
  },
  {
    id: 'v4_sirocco',
    roman: 'IV',
    title: 'Squall of Saint Elmo',
    year: '1418',
    subtitle: 'Shifting Sirocco winds & heavy mist · Trust your Brass Bell',
    windAngle: -Math.PI * 0.75,
    windSpeed: 1.18,
    windShiftRate: 0.075,
    fogDensity: 0.92,
    parTime: 84,
    seed: 1418,
    beaconCount: 5,
    gyreCount: 2,
    shoalCount: 8,
    islandCount: 8,
    returnToHarbor: false,
  },
  {
    id: 'v5_atlas',
    roman: 'V',
    title: 'Pillars of the Atlas',
    year: '1459',
    subtitle: 'Grand Voyage · Chart 5 distant beacons & return to Home Harbor',
    windAngle: Math.PI * 0.65,
    windSpeed: 1.15,
    windShiftRate: 0.055,
    fogDensity: 0.88,
    parTime: 105,
    seed: 1459,
    beaconCount: 5,
    gyreCount: 3,
    shoalCount: 9,
    islandCount: 9,
    returnToHarbor: true,
  },
];

export function makeDailyVoyage(isoDate) {
  const seed = dateSeed(isoDate);
  const rng = mkRng(seed);
  return {
    id: `daily_${isoDate}`,
    roman: '★',
    title: `Daily Chart · ${isoDate}`,
    year: isoDate.slice(0, 4),
    subtitle: 'Deterministic daily archipelago · 4 beacons & return to port',
    windAngle: rng() * Math.PI * 2,
    windSpeed: 1.04 + rng() * 0.16,
    windShiftRate: 0.02 + rng() * 0.05,
    fogDensity: 0.78,
    parTime: 78,
    seed,
    beaconCount: 4,
    gyreCount: 2,
    shoalCount: 6,
    islandCount: 8,
    returnToHarbor: true,
    isDaily: true,
  };
}

export function generateChart(voyage) {
  const rng = mkRng(voyage.seed * 31 + 7);
  const harbor = { x: 130, y: WORLD_H * 0.52, r: 34, name: 'Porto Franco' };
  const islands = [];
  const beacons = [];
  const gyres = [];
  const shoals = [];
  const usedNames = new Set();

  function pickName() {
    for (let k = 0; k < 20; k++) {
      const n = PORTOLAN_NAMES[Math.floor(rng() * PORTOLAN_NAMES.length)];
      if (!usedNames.has(n)) {
        usedNames.add(n);
        return n;
      }
    }
    return `Isola ${islands.length + 1}`;
  }

  // Place organic islands with guaranteed safe navigable channels between them
  let attempts = 0;
  while (islands.length < voyage.islandCount && attempts++ < 400) {
    const r = 34 + rng() * 44;
    const x = 220 + rng() * (WORLD_W - 310);
    const y = 95 + rng() * (WORLD_H - 190);
    if (Math.hypot(x - harbor.x, y - harbor.y) < r + 115) continue;
    let ok = true;
    for (const other of islands) {
      if (Math.hypot(x - other.x, y - other.y) < r + other.baseR + 74) {
        ok = false;
        break;
      }
    }
    if (ok) islands.push(makeIsland(x, y, r, rng, pickName()));
  }

  // Place coastal lighthouse beacons safely near islands or headlands, well spread across the chart
  attempts = 0;
  const sectors = voyage.beaconCount;
  while (beacons.length < voyage.beaconCount && attempts++ < 500) {
    const idx = beacons.length;
    const bandX0 = 260 + ((WORLD_W - 360) * idx) / sectors;
    const bandX1 = 260 + ((WORLD_W - 360) * (idx + 1)) / sectors;
    const x = bandX0 + rng() * Math.max(40, bandX1 - bandX0);
    const y = 90 + rng() * (WORLD_H - 180);
    if (Math.hypot(x - harbor.x, y - harbor.y) < 170) continue;
    let blocked = false;
    for (const isl of islands) {
      if (pointInIsland(x, y, isl, 28)) {
        blocked = true;
        break;
      }
    }
    for (const b of beacons) {
      if (Math.hypot(x - b.x, y - b.y) < 155) {
        blocked = true;
        break;
      }
    }
    if (!blocked) {
      beacons.push({
        id: idx + 1,
        x,
        y,
        r: 28,
        lit: false,
        litAnim: 0,
        echoAlpha: 0,
        label: `Faro ${['I', 'II', 'III', 'IV', 'V', 'VI'][idx]}`,
      });
    }
  }

  // Place swirling ocean gyres (currents) in open water
  attempts = 0;
  while (gyres.length < voyage.gyreCount && attempts++ < 350) {
    const r = 64 + rng() * 24;
    const x = 260 + rng() * (WORLD_W - 380);
    const y = 115 + rng() * (WORLD_H - 230);
    if (Math.hypot(x - harbor.x, y - harbor.y) < r + 110) continue;
    let ok = true;
    for (const isl of islands) {
      if (Math.hypot(x - isl.x, y - isl.y) < r + isl.maxR + 24) { ok = false; break; }
    }
    for (const b of beacons) {
      if (Math.hypot(x - b.x, y - b.y) < r + 42) { ok = false; break; }
    }
    for (const g of gyres) {
      if (Math.hypot(x - g.x, y - g.y) < r + g.r + 50) { ok = false; break; }
    }
    if (ok) {
      gyres.push({
        x,
        y,
        r,
        spin: rng() < 0.5 ? 1 : -1, // CW or CCW
        strength: 52 + rng() * 22,
        phase: rng() * Math.PI * 2,
      });
    }
  }

  // Place submerged rocky shoals (revealed by proximity or Brass Bell echoes!)
  attempts = 0;
  while (shoals.length < voyage.shoalCount && attempts++ < 400) {
    const r = 18 + rng() * 14;
    const x = 230 + rng() * (WORLD_W - 310);
    const y = 80 + rng() * (WORLD_H - 160);
    if (Math.hypot(x - harbor.x, y - harbor.y) < 190) continue;
    let ok = true;
    for (const isl of islands) {
      if (Math.hypot(x - isl.x, y - isl.y) < r + isl.maxR + 28) { ok = false; break; }
    }
    for (const b of beacons) {
      if (Math.hypot(x - b.x, y - b.y) < r + 62) { ok = false; break; }
    }
    for (const s of shoals) {
      if (Math.hypot(x - s.x, y - s.y) < r + s.r + 48) { ok = false; break; }
    }
    if (ok) {
      shoals.push({ x, y, r, revealed: 0, echoAlpha: 0 });
    }
  }

  // Primary decorative compass rose center (in open space)
  const rose = { x: WORLD_W * 0.52, y: WORLD_H * 0.5, r: 62 };

  return {
    voyage,
    harbor,
    islands,
    beacons,
    gyres,
    shoals,
    rose,
  };
}
