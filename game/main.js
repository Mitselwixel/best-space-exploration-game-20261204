// ASTRAEA SURVEY — boot, game loop, input and the mission rules.
// One mission: chart all six primary sites before the fuel runs out.
// Scanning reveals a site's riches and banks its Survey Data; harvesting
// banks its Helium-3 and Ferrite. Fuel is spent on every burn, scan and
// harvest, so every route is a decision.

import { buildSystem, dist, fmt, SCAN_RANGE } from './world.js';
import { createShip, updateShip, shipSpeed } from './ship.js';
import { draw, screenToWorld } from './render.js';
import { ensureAudio, sfx, blip, setThrustHum } from './audio.js';
import { createLog, addLog } from './ui.js';

const SOL_SECONDS = 12; // one sol passes every 12 seconds of play
const SCAN_COST = 2; // fuel per scan
const HARVEST_COST = 5; // fuel per harvest
const SCAN_TIME = 1.4; // seconds a scan takes
const HARVEST_TIME = 2.2; // seconds a harvest takes
const FUEL_OUT_GRACE = 6; // seconds of drifting before a stranded debrief

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function newState() {
  return {
    phase: 'title', // 'title' | 'play' | 'debrief'
    system: buildSystem(),
    ship: createShip(),
    resources: { he3: 0, ferrite: 0, data: 0, credits: 0 },
    log: createLog(),
    sol: 1,
    solTime: 0,
    selected: null,
    action: null, // { type: 'scan'|'harvest', site, progress, label } or null
    toast: null,
    debrief: null,
    stats: { distance: 0, scanned: 0, harvested: 0 },
    mapZoom: false,
    fuelOutTimer: null,
    t: 0,
  };
}

let state = newState();

const input = {
  left: false, right: false, thrust: false, brake: false,
};

const view = {
  ctx, w: window.innerWidth, h: window.innerHeight, t: 0,
  camX: 0, camY: 0, zoom: 0.55,
};

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * dpr);
  canvas.height = Math.round(view.h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function toast(text, ms = 2600) {
  state.toast = { text, until: performance.now() + ms };
}

function creditsFor(r) {
  return Math.round(r.data * 10 + r.he3 * 6 + r.ferrite * 3);
}

function scoreFor(debrief) {
  return debrief.data * 10 + debrief.he3 * 6 + debrief.ferrite * 3
    + debrief.scanned * 500 + debrief.harvested * 250
    + (debrief.win ? 1500 : 0) + Math.max(0, Math.round(debrief.fuelLeft)) * 5;
}

function nearestSite(x, y, maxD) {
  let best = null;
  let bestD = maxD;
  for (const s of state.system.sites) {
    const d = dist(x, y, s.x, s.y) - s.radius;
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
}

function startAction() {
  const s = state.selected;
  if (!s || state.action || state.phase !== 'play') return;
  const d = dist(state.ship.x, state.ship.y, s.x, s.y);
  if (d > s.radius + SCAN_RANGE) {
    toast(`${s.name} is out of range — fly inside the gold ring.`);
    sfx.warn();
    return;
  }
  if (!s.scanned) {
    state.action = { type: 'scan', site: s, progress: 0, label: `Scanning ${s.name}` };
    state.ship.fuel = Math.max(0, state.ship.fuel - SCAN_COST);
    sfx.scanStart();
  } else if (!s.harvested) {
    state.action = { type: 'harvest', site: s, progress: 0, label: `Harvesting ${s.name}` };
    state.ship.fuel = Math.max(0, state.ship.fuel - HARVEST_COST);
    sfx.scanStart();
  } else {
    toast(`${s.name} is depleted.`);
  }
}

function finishAction() {
  const a = state.action;
  if (!a) return;
  const s = a.site;
  if (a.type === 'scan') {
    s.scanned = true;
    state.resources.data += s.data;
    state.stats.scanned += 1;
    addLog(state.log, state.sol, `Scanned ${s.name} — ${s.find}`);
    toast(`${s.name} charted! +${s.data} Survey Data`);
    sfx.scanDone();
    announce(`${s.name} scanned. ${s.find}`);
    if (state.stats.scanned >= 6) return endMission(true);
  } else {
    s.harvested = true;
    state.resources.he3 += s.he3;
    state.resources.ferrite += s.ferrite;
    state.stats.harvested += 1;
    state.solTime += SOL_SECONDS * 0.5; // harvesting costs half a sol
    addLog(state.log, state.sol, `Harvested ${s.name} — +${fmt(s.he3)} He-3, +${fmt(s.ferrite)} Ferrite.`);
    toast(`${s.name} harvested! +${fmt(s.he3)} He-3, +${fmt(s.ferrite)} Ferrite`);
    sfx.harvest();
    announce(`${s.name} harvested.`);
  }
  state.resources.credits = creditsFor(state.resources);
  state.action = null;
}

function endMission(win) {
  state.phase = 'debrief';
  state.action = null;
  setThrustHum(false);
  const r = state.resources;
  state.debrief = {
    win,
    scanned: state.stats.scanned,
    harvested: state.stats.harvested,
    he3: r.he3,
    ferrite: r.ferrite,
    data: r.data,
    sols: state.sol,
    fuelLeft: state.ship.fuel,
    score: 0,
  };
  state.debrief.score = scoreFor(state.debrief);
  if (win) sfx.win(); else sfx.fail();
  announce(win ? 'Survey complete.' : 'Mission stranded. Out of fuel.');
}

function startMission() {
  const keepLog = state.phase === 'debrief';
  state = newState();
  state.phase = 'play';
  addLog(state.log, 1, 'Launched from the Astraea relay. Six sites to chart.');
  addLog(state.log, 1, 'Fuel is finite — plot routes that earn their burn.');
  if (keepLog) void 0;
  ensureAudio();
  announce('Mission started. Fly to a site and press E to scan.');
}

function announce(text) {
  if (statusEl) statusEl.textContent = `ASTRAEA SURVEY — ${text}`;
}

// --- input ---

const KEYMAP = {
  ArrowUp: 'thrust', KeyW: 'thrust',
  ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = KEYMAP[e.code];
  if (k) { input[k] = true; e.preventDefault(); return; }
  if (e.code === 'KeyE' || e.code === 'Space') {
    if (state.phase === 'play' && !state.frozen) { startAction(); e.preventDefault(); }
    return;
  }
  if (e.code === 'KeyM') {
    state.mapZoom = !state.mapZoom;
    toast(state.mapZoom ? 'System map — full view' : 'Close view');
    return;
  }
  if (e.code === 'Enter') {
    if (state.phase !== 'play') startMission();
  }
});

window.addEventListener('keyup', (e) => {
  const k = KEYMAP[e.code];
  if (k) input[k] = false;
});

canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (state.phase !== 'play') { startMission(); return; }
  const rect = canvas.getBoundingClientRect();
  const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top, view);
  const clicked = nearestSite(w.x, w.y, 90);
  if (clicked) {
    state.selected = clicked;
    state.ship.autopilot = { x: clicked.x, y: clicked.y, name: clicked.name };
    toast(`Nav locked: ${clicked.name}`);
    sfx.click();
  } else {
    state.selected = null;
    state.ship.autopilot = { x: w.x, y: w.y, name: 'waypoint' };
    toast('Nav target set');
    sfx.click();
  }
});

// --- screenshot modes ---
// ?shot=cover|flight|scan|log renders a fixed, real game state so the
// entry's screenshots are true renders of this code. The seed is fixed,
// so every shot is identical on every run.

function applyShot(shot) {
  state.phase = 'play';
  state.frozen = true; // a tableau: no physics, clock or action progress
  const ship = state.ship;
  const byId = (id) => state.system.sites.find((s) => s.id === id);
  const scanSite = (site, harvest = false) => {
    site.scanned = true;
    state.resources.data += site.data;
    state.stats.scanned += 1;
    if (harvest) {
      site.harvested = true;
      state.resources.he3 += site.he3;
      state.resources.ferrite += site.ferrite;
      state.stats.harvested += 1;
    }
  };
  if (shot === 'cover') {
    state.mapZoom = true;
    ship.x = 240; ship.y = 60; ship.angle = -0.5;
    ship.vx = 40; ship.vy = -18;
    addLog(state.log, 1, 'Launched from the Astraea relay. Six sites to chart.');
    addLog(state.log, 1, 'Vireo Prime dead ahead — ferrite veins on the scope.');
    state.selected = byId('vireo');
    state.ship.autopilot = { x: 620, y: -420, name: 'Vireo Prime' };
  } else if (shot === 'flight') {
    ship.x = -640; ship.y = -190; ship.angle = -2.6;
    ship.vx = -150; ship.vy = -60;
    ship.thrusting = true;
    ship.fuel = 81;
    state.ship.autopilot = { x: -420, y: 700, name: 'Nereid' };
    scanSite(byId('vireo'), true);
    scanSite(byId('kalder'));
    addLog(state.log, 2, 'Harvested Vireo Prime — +60 He-3, +420 Ferrite.');
    addLog(state.log, 2, 'Scanned Kalder — helium seep beneath the dune sea.');
    addLog(state.log, 2, 'Burning for Nereid. Ocean world, deep vent field.');
    state.selected = byId('kalder');
  } else if (shot === 'scan') {
    ship.x = 1180; ship.y = 470; ship.angle = 0.6;
    ship.vx = 12; ship.vy = 8;
    ship.fuel = 64;
    scanSite(byId('vireo'), true);
    scanSite(byId('kalder'), true);
    scanSite(byId('nereid'));
    addLog(state.log, 3, 'Harvested Kalder — +180 He-3, +260 Ferrite.');
    addLog(state.log, 3, 'Scanned Nereid — deep-water vent field found.');
    addLog(state.log, 4, 'Thessa on the scope. Helium plume rising.');
    const thessa = byId('thessa');
    state.selected = thessa;
    state.action = { type: 'scan', site: thessa, progress: 0.55, label: 'Scanning Thessa' };
    toast('Scanning Thessa…');
  } else if (shot === 'log') {
    state.mapZoom = true;
    ship.x = -1180; ship.y = 300; ship.angle = 2.4;
    ship.vx = -20; ship.vy = 10;
    ship.fuel = 47;
    scanSite(byId('vireo'), true);
    scanSite(byId('kalder'), true);
    scanSite(byId('nereid'), true);
    scanSite(byId('thessa'), true);
    scanSite(byId('shard'));
    addLog(state.log, 5, 'Harvested Thessa — +640 He-3 from the storm plume.');
    addLog(state.log, 5, 'Scanned The Shard — ancient structure, 480 data.');
    addLog(state.log, 4, 'Harvested Nereid — +240 He-3, +90 Ferrite.');
    addLog(state.log, 4, 'Scanned Glaciem — helium locked in blue ice.');
    addLog(state.log, 3, 'Harvested Kalder — +180 He-3, +260 Ferrite.');
    addLog(state.log, 2, 'Harvested Vireo Prime — +60 He-3, +420 Ferrite.');
    state.selected = byId('glaciem');
    state.ship.autopilot = { x: -1350, y: 380, name: 'Glaciem' };
    toast('One site left: Glaciem');
  }
  state.resources.credits = creditsFor(state.resources);
  state.sol = shot === 'log' ? 5 : shot === 'scan' ? 4 : shot === 'flight' ? 2 : 1;
  state.stats.distance = shot === 'log' ? 9240 : shot === 'scan' ? 3810 : shot === 'flight' ? 1240 : 0;
  // Snap the camera so the framing is identical on every capture.
  view.zoom = state.mapZoom ? 0.16 : 0.55;
  view.camX = state.mapZoom ? 0 : ship.x;
  view.camY = state.mapZoom ? 0 : ship.y;
  if (state.toast) state.toast.until = Number.POSITIVE_INFINITY;
}

// --- loop ---

let last = performance.now();
let tickCount = 0;

function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  state.t += dt;
  view.t = state.t;
  tickCount += 1;

  if (state.phase === 'play' && !state.frozen) {
    const px = state.ship.x;
    const py = state.ship.y;
    updateShip(state.ship, input, dt);
    state.stats.distance += dist(px, py, state.ship.x, state.ship.y);
    setThrustHum(state.ship.thrusting);

    // Sol clock.
    state.solTime += dt;
    const sol = Math.floor(state.solTime / SOL_SECONDS) + 1;
    if (sol !== state.sol) {
      state.sol = sol;
      addLog(state.log, sol, `Sol ${sol} begins. Fuel ${Math.ceil(state.ship.fuel)}%.`);
    }

    // Arrival toast.
    if (state.ship.arrivedAt) {
      toast(`Arrived: ${state.ship.arrivedAt}`);
      addLog(state.log, state.sol, `Arrived at ${state.ship.arrivedAt}.`);
      sfx.arrive();
      state.ship.arrivedAt = null;
    }

    // Scan / harvest progress.
    if (state.action) {
      const a = state.action;
      const dur = a.type === 'scan' ? SCAN_TIME : HARVEST_TIME;
      a.progress += dt / dur;
      if (tickCount % 24 === 0) blip(880, 0.03, 'sine', 0.25);
      if (a.progress >= 1) finishAction();
    }

    // Fuel-out: drift, then the stranded debrief.
    if (state.ship.fuel <= 0) {
      if (state.fuelOutTimer === null) {
        state.fuelOutTimer = FUEL_OUT_GRACE;
        toast('FUEL DEPLETED — drifting…', 4000);
        sfx.warn();
      } else {
        state.fuelOutTimer -= dt;
        if (state.fuelOutTimer <= 0) endMission(false);
      }
    } else {
      state.fuelOutTimer = null;
    }

    // Auto-select the nearest site when nothing is selected.
    if (!state.selected) {
      state.selected = nearestSite(state.ship.x, state.ship.y, 400);
    }
  }

  // Camera: follow the ship; map zoom pulls back to the whole system.
  const targetZoom = state.mapZoom ? 0.16 : 0.55;
  view.zoom += (targetZoom - view.zoom) * Math.min(1, dt * 4);
  if (state.mapZoom) {
    view.camX += (0 - view.camX) * Math.min(1, dt * 4);
    view.camY += (0 - view.camY) * Math.min(1, dt * 4);
  } else {
    view.camX += (state.ship.x - view.camX) * Math.min(1, dt * 6);
    view.camY += (state.ship.y - view.camY) * Math.min(1, dt * 6);
  }

  draw(state, view);
  requestAnimationFrame(frame);
}

// Test / automation hook (read-only state for the entry's own checks).
window.__astraea = {
  get state() { return state; },
  get view() { return view; },
  startMission,
  version: '1.0.0',
};

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  applyShot(shot);
} else {
  addLog(state.log, 1, 'Awaiting launch orders.');
}
announce('ASTRAEA SURVEY loaded. Press Enter to launch.');
requestAnimationFrame(frame);
