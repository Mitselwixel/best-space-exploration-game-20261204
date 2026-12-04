// ASTRAEA SURVEY — the surveyed star system.
// Deterministic by construction: the fixed seed drives the starfield, the
// nebulae and the decorative craters, while every site's position and
// composition is fixed, so two runs of the game draw the same system.

export const SEED = 20261204;

/** mulberry32: a small deterministic PRNG. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const WORLD_RADIUS = 2600;
export const STAR = { x: 0, y: 0, radius: 110, name: 'Astraea' };
/** Extra distance beyond a site's radius inside which scanning works. */
export const SCAN_RANGE = 170;

/**
 * The six primary survey sites. Charting all six (scanning each one) wins
 * the mission; the two asteroid fields are optional bonus harvests.
 * Resources are the site's full yield; a scan banks its Survey Data, a
 * harvest banks its Helium-3 and Ferrite.
 */
export const SITES = [
  {
    id: 'vireo', name: 'Vireo Prime', kind: 'rocky', primary: true,
    x: 620, y: -420, radius: 46,
    color: '#c98a4b', dark: '#7a4a22', accent: '#e8b478',
    he3: 60, ferrite: 420, data: 120,
    blurb: 'Iron-rich highlands under a thin amber sky.',
    find: 'Ferrite veins mapped across the northern highlands.',
  },
  {
    id: 'kalder', name: 'Kalder', kind: 'desert', primary: true,
    x: -780, y: -260, radius: 58,
    color: '#d8a24a', dark: '#8a5c1d', accent: '#f2c879',
    he3: 180, ferrite: 260, data: 150,
    blurb: 'Dune seas hide shallow helium pockets.',
    find: 'Helium-3 seep detected beneath the dune sea.',
  },
  {
    id: 'nereid', name: 'Nereid', kind: 'ocean', primary: true,
    x: -420, y: 700, radius: 52,
    color: '#3f8fd2', dark: '#1c4f80', accent: '#7cc0f2',
    he3: 240, ferrite: 90, data: 260,
    blurb: 'A world ocean. Something glints below the ice shelf.',
    find: 'Deep-water survey beacons triangulated a vent field.',
  },
  {
    id: 'thessa', name: 'Thessa', kind: 'gas', primary: true,
    x: 1250, y: 620, radius: 84, ring: true,
    color: '#c9a35e', dark: '#7d5f2c', accent: '#ecd096',
    he3: 640, ferrite: 40, data: 200,
    blurb: 'A banded giant. Scoopable helium in the upper clouds.',
    find: 'Helium-3 plume rising from the equatorial storm.',
  },
  {
    id: 'shard', name: 'The Shard', kind: 'anomaly', primary: true,
    x: 150, y: 1180, radius: 34,
    color: '#9d7bea', dark: '#4a2f86', accent: '#c9aef7',
    he3: 120, ferrite: 0, data: 480,
    blurb: 'Not a planet. A signal, folded into crystal.',
    find: 'Ancient structure: survey data beyond any chart.',
  },
  {
    id: 'glaciem', name: 'Glaciem', kind: 'ice', primary: true,
    x: -1350, y: 380, radius: 48,
    color: '#a8d4e6', dark: '#5d8ba3', accent: '#d8f0fa',
    he3: 380, ferrite: 210, data: 140,
    blurb: 'Glacier world, helium trapped in blue ice.',
    find: 'Helium locked in the equatorial ice shelf.',
  },
  {
    id: 'kessler', name: 'Kessler Field', kind: 'belt', primary: false,
    x: -150, y: -1150, radius: 26,
    color: '#8d8d99', dark: '#55555f', accent: '#c4c4d0',
    he3: 0, ferrite: 160, data: 40,
    blurb: 'A shattered moon, still drifting in formation.',
    find: 'Ferrite-rich rubble, easy pickings.',
  },
  {
    id: 'hollow', name: 'Hollow Rock', kind: 'belt', primary: false,
    x: 1150, y: -900, radius: 22,
    color: '#7d7d8a', dark: '#4c4c55', accent: '#b0b0be',
    he3: 30, ferrite: 120, data: 60,
    blurb: 'A hollowed asteroid, old mining tunnels inside.',
    find: 'Abandoned diggings with ore left in the walls.',
  },
];

/** Build a fresh, fully independent copy of the system (sites are mutable). */
export function buildSystem() {
  const rng = mulberry32(SEED);
  const stars = [];
  for (let i = 0; i < 520; i++) {
    const a = rng() * Math.PI * 2;
    const r = 300 + Math.pow(rng(), 0.6) * (WORLD_RADIUS + 700);
    stars.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      r: 0.6 + rng() * 1.7,
      b: 0.35 + rng() * 0.65,
      tw: rng() * Math.PI * 2,
    });
  }
  const nebulae = [];
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2;
    const r = 500 + rng() * 2200;
    const hues = ['#2a3f7a', '#5a2a6e', '#1d5a54', '#6e3a1d'];
    nebulae.push({
      x: Math.cos(a) * r,
      y: Math.sin(a) * r,
      r: 260 + rng() * 420,
      color: hues[i % hues.length],
      alpha: 0.05 + rng() * 0.05,
    });
  }
  const sites = SITES.map((s) => {
    const craters = [];
    const n = s.kind === 'gas' ? 0 : 5 + Math.floor(rng() * 5);
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2;
      const d = rng() * s.radius * 0.55;
      craters.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 2 + rng() * s.radius * 0.16 });
    }
    const bands = [];
    if (s.kind === 'gas' || s.kind === 'ocean') {
      for (let i = 0; i < 5; i++) bands.push({ y: -s.radius + ((i + 0.5) / 5) * s.radius * 2, h: s.radius * 0.28, a: 0.10 + rng() * 0.12 });
    }
    return { ...s, scanned: false, harvested: false, craters, bands };
  });
  return { stars, nebulae, sites };
}

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Format an integer with a thousands separator. */
export function fmt(n) {
  return Math.round(n).toLocaleString('en-US');
}
