// ASTRAEA SURVEY — canvas renderer: the star system, the ship and every
// HUD panel. All art is procedural: gradients, circles and polygons drawn
// from the seeded system, so the game needs no image assets at all.

import { STAR, WORLD_RADIUS, SCAN_RANGE, dist, fmt } from './world.js';
import { shipSpeed } from './ship.js';
import { panel, bar, mono, wrapText } from './ui.js';

const FONT = 'ui-monospace, Menlo, Consolas, monospace';

function drawPlanet(ctx, site, t) {
  ctx.save();
  ctx.translate(site.x, site.y);

  // Ring for the gas giant.
  if (site.ring) {
    ctx.save();
    ctx.rotate(-0.35);
    ctx.strokeStyle = 'rgba(236, 208, 150, 0.55)';
    ctx.lineWidth = site.radius * 0.16;
    ctx.beginPath();
    ctx.ellipse(0, 0, site.radius * 1.7, site.radius * 0.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(236, 208, 150, 0.28)';
    ctx.lineWidth = site.radius * 0.07;
    ctx.beginPath();
    ctx.ellipse(0, 0, site.radius * 1.95, site.radius * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Body: radial gradient, light from the star (top-left of the system).
  const g = ctx.createRadialGradient(-site.radius * 0.35, -site.radius * 0.35, site.radius * 0.1, 0, 0, site.radius);
  g.addColorStop(0, site.accent);
  g.addColorStop(0.45, site.color);
  g.addColorStop(1, site.dark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, site.radius, 0, Math.PI * 2);
  ctx.fill();

  // Clip everything decorative to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, site.radius, 0, Math.PI * 2);
  ctx.clip();
  // Bands for gas / ocean worlds.
  for (const b of site.bands) {
    ctx.fillStyle = `rgba(255,255,255,${b.a})`;
    ctx.fillRect(-site.radius, b.y - b.h / 2, site.radius * 2, b.h);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (const c of site.craters) {
    ctx.beginPath();
    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Terminator shadow on the far side from the star.
  const sh = ctx.createLinearGradient(-site.radius, -site.radius, site.radius, site.radius);
  sh.addColorStop(0, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = sh;
  ctx.fillRect(-site.radius, -site.radius, site.radius * 2, site.radius * 2);
  ctx.restore();

  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, site.radius, 0, Math.PI * 2);
  ctx.stroke();

  // Anomaly: a pulsing crystal shard marker.
  if (site.kind === 'anomaly') {
    const pulse = 1 + Math.sin(t * 2.2) * 0.12;
    ctx.fillStyle = site.accent;
    ctx.beginPath();
    ctx.moveTo(0, -site.radius * 0.7 * pulse);
    ctx.lineTo(site.radius * 0.28, 0);
    ctx.lineTo(0, site.radius * 0.7 * pulse);
    ctx.lineTo(-site.radius * 0.28, 0);
    ctx.closePath();
    ctx.fill();
  }

  // Scanned marker.
  if (site.scanned) {
    ctx.fillStyle = '#7ee2a0';
    ctx.font = `700 ${Math.max(13, site.radius * 0.42)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✓', site.radius * 0.72, -site.radius * 0.72);
  }
  ctx.restore();
}

function drawShip(ctx, ship, t) {
  // Engine trail.
  ctx.save();
  for (const p of ship.trail) {
    ctx.globalAlpha = Math.max(0, p.life) * 0.35;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5 * p.life + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);

  // Thrust flame.
  if (ship.thrusting) {
    const f = 14 + Math.sin(t * 42) * 4 + Math.random() * 3;
    const fg = ctx.createLinearGradient(-10, 0, -10 - f, 0);
    fg.addColorStop(0, 'rgba(255, 214, 120, 0.95)');
    fg.addColorStop(1, 'rgba(255, 90, 40, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-9, -4.5);
    ctx.lineTo(-10 - f, 0);
    ctx.lineTo(-9, 4.5);
    ctx.closePath();
    ctx.fill();
  }
  if (ship.braking) {
    ctx.fillStyle = 'rgba(124, 192, 242, 0.7)';
    ctx.beginPath();
    ctx.moveTo(11, -4);
    ctx.lineTo(20, 0);
    ctx.lineTo(11, 4);
    ctx.closePath();
    ctx.fill();
  }

  // Hull: a survey dart with a glass cockpit.
  ctx.fillStyle = '#dfe9f5';
  ctx.strokeStyle = '#8fa8c4';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(16, 0);
  ctx.lineTo(-10, -8);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#57b6e8';
  ctx.beginPath();
  ctx.arc(6, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Autopilot halo.
  if (ship.autopilot) {
    ctx.save();
    ctx.strokeStyle = 'rgba(126, 226, 160, 0.5)';
    ctx.setLineDash([4, 6]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(ship.x, ship.y, 24 + Math.sin(t * 3) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

/** Convert a screen point to world coordinates for the current camera. */
export function screenToWorld(sx, sy, view) {
  return {
    x: view.camX + (sx - view.w / 2) / view.zoom,
    y: view.camY + (sy - view.h / 2) / view.zoom,
  };
}

export function draw(state, view) {
  const { ctx, w, h, t } = view;
  const { ship, system, phase, resources, log, sol, stats } = state;
  const zoom = view.zoom;

  // --- background ---
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#04060f');
  bg.addColorStop(0.55, '#070b1a');
  bg.addColorStop(1, '#0a0d20');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-view.camX, -view.camY);

  // Nebulae (far background wash).
  for (const n of system.nebulae) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = n.alpha;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Starfield with a slow twinkle.
  for (const s of system.stars) {
    const tw = 0.75 + Math.sin(t * 1.4 + s.tw) * 0.25;
    ctx.globalAlpha = s.b * tw;
    ctx.fillStyle = '#e8f0ff';
    ctx.fillRect(s.x - s.r / 2, s.y - s.r / 2, s.r, s.r);
  }
  ctx.globalAlpha = 1;

  // Survey boundary.
  ctx.strokeStyle = 'rgba(124, 192, 242, 0.14)';
  ctx.setLineDash([3, 14]);
  ctx.lineWidth = 2 / zoom;
  ctx.beginPath();
  ctx.arc(0, 0, WORLD_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Orbit guides from the star.
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1 / zoom;
  for (const site of system.sites) {
    ctx.beginPath();
    ctx.arc(0, 0, dist(0, 0, site.x, site.y), 0, Math.PI * 2);
    ctx.stroke();
  }

  // The star.
  const sg = ctx.createRadialGradient(STAR.x, STAR.y, 0, STAR.x, STAR.y, STAR.radius * 3.2);
  sg.addColorStop(0, 'rgba(255, 214, 120, 0.9)');
  sg.addColorStop(0.25, 'rgba(255, 160, 60, 0.28)');
  sg.addColorStop(1, 'rgba(255, 160, 60, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(STAR.x, STAR.y, STAR.radius * 3.2, 0, Math.PI * 2);
  ctx.fill();
  const core = ctx.createRadialGradient(-30, -30, 8, 0, 0, STAR.radius);
  core.addColorStop(0, '#fff6d8');
  core.addColorStop(0.6, '#ffd678');
  core.addColorStop(1, '#ff9a3c');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(STAR.x, STAR.y, STAR.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9b0';
  mono(ctx, Math.max(13, 15 / zoom), 600);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ASTRAEA', STAR.x, STAR.y + STAR.radius + 22 / zoom);

  // Sites.
  for (const site of system.sites) drawPlanet(ctx, site, t);

  // Nav line to the autopilot target.
  if (ship.autopilot) {
    ctx.save();
    ctx.strokeStyle = 'rgba(126, 226, 160, 0.75)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 1.6 / zoom;
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(ship.autopilot.x, ship.autopilot.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#7ee2a0';
    ctx.lineWidth = 2 / zoom;
    ctx.beginPath();
    ctx.arc(ship.autopilot.x, ship.autopilot.y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Selection ring + scan radius on the targeted site.
  if (state.selected) {
    const s = state.selected;
    ctx.save();
    ctx.strokeStyle = '#ffd678';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.6 / zoom;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius + 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255, 214, 120, 0.25)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.radius + SCAN_RANGE, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawShip(ctx, ship, t);
  ctx.restore();

  // --- HUD (screen space) ---
  drawHud(state, view);
}

function drawHud(state, view) {
  const { ctx, w, h } = view;
  const { ship, resources, log, sol, stats, phase, selected, action } = state;
  const scanned = state.system.sites.filter((s) => s.primary && s.scanned).length;

  // Top bar.
  panel(ctx, 0, 0, w, 44, 'rgba(124, 192, 242, 0.18)');
  ctx.fillStyle = '#ffd678';
  mono(ctx, 15, 700);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ASTRAEA SURVEY', 14, 23);
  ctx.fillStyle = '#9fb4cc';
  mono(ctx, 12, 400);
  ctx.fillText(`SOL ${sol}  ·  SURVEY ${scanned}/6  ·  SPEED ${Math.round(shipSpeed(ship))} m/s`, 210, 23);
  const fuelColor = ship.fuel > 40 ? '#7ee2a0' : ship.fuel > 18 ? '#ffd678' : '#ff6b6b';
  ctx.textAlign = 'right';
  ctx.fillStyle = ship.fuel <= 18 ? '#ff6b6b' : '#dfe9f5';
  mono(ctx, 12, 700);
  ctx.fillText(`FUEL ${Math.ceil(ship.fuel)}%`, w - 14, 23);
  bar(ctx, w - 214, 30, 120, 6, ship.fuel / 100, fuelColor, null);
  ctx.textAlign = 'left';

  // Left: resources panel.
  panel(ctx, 12, 56, 218, 148);
  ctx.fillStyle = '#ffd678';
  mono(ctx, 12, 700);
  ctx.fillText('CARGO & SURVEY', 24, 74);
  const rows = [
    ['Helium-3', `${fmt(resources.he3)} u`, '#7cc0f2'],
    ['Ferrite', `${fmt(resources.ferrite)} t`, '#e8b478'],
    ['Survey Data', `${fmt(resources.data)} pts`, '#c9aef7'],
    ['Credits', `${fmt(resources.credits)} cr`, '#7ee2a0'],
  ];
  let ry = 98;
  for (const [name, val, color] of rows) {
    ctx.fillStyle = '#9fb4cc';
    mono(ctx, 12, 400);
    ctx.fillText(name, 24, ry);
    ctx.fillStyle = color;
    mono(ctx, 13, 700);
    ctx.textAlign = 'right';
    ctx.fillText(val, 218, ry);
    ctx.textAlign = 'left';
    ry += 24;
  }
  ctx.fillStyle = '#5d748f';
  mono(ctx, 11, 400);
  ctx.fillText(`Distance flown ${fmt(stats.distance)} km`, 24, ry + 2);

  // Right: discovery log. The panel is sized from the entries' real
  // wrapped line count, so no line ever spills past its border.
  const logW = 300;
  const logX = w - logW - 12;
  const logLines = [];
  if (log.entries.length > 0) {
    mono(ctx, 11, 400);
    let total = 0;
    for (const e of log.entries.slice(0, 8)) {
      const lines = wrapText(ctx, e.text, logW - 52);
      for (const line of lines) {
        if (total >= 12) break;
        logLines.push({ sol: e.sol, text: line, first: line === lines[0] });
        total += 1;
      }
      if (total >= 12) break;
    }
  }
  const logH = log.entries.length === 0 ? 84 : 24 + logLines.length * 19 + 14;
  panel(ctx, logX, 56, logW, Math.max(72, logH));
  ctx.fillStyle = '#ffd678';
  mono(ctx, 12, 700);
  ctx.fillText('DISCOVERY LOG', logX + 12, 74);
  if (log.entries.length === 0) {
    ctx.fillStyle = '#5d748f';
    mono(ctx, 11, 400);
    ctx.fillText('No discoveries yet. Fly to a', logX + 12, 98);
    ctx.fillText('site and press E to scan it.', logX + 12, 116);
  } else {
    let ly = 96;
    for (const row of logLines) {
      if (row.first) {
        ctx.fillStyle = '#7cc0f2';
        mono(ctx, 11, 700);
        ctx.fillText(`S${String(row.sol).padStart(2, '0')}`, logX + 12, ly);
      }
      ctx.fillStyle = '#dfe9f5';
      mono(ctx, 11, 400);
      ctx.fillText(row.text, logX + 44, ly);
      ly += 19;
    }
  }

  // Selected site card (bottom-left, above the controls bar).
  if (selected && phase === 'play') {
    const d = dist(ship.x, ship.y, selected.x, selected.y);
    const inRange = d < selected.radius + SCAN_RANGE;
    const cardW = 340;
    const cardH = selected.scanned ? 108 : 84;
    const cx = 12;
    const cy = h - 148 - cardH + 84;
    panel(ctx, cx, cy, cardW, cardH, inRange ? 'rgba(126, 226, 160, 0.6)' : 'rgba(124, 192, 242, 0.35)');
    ctx.fillStyle = '#ffd678';
    mono(ctx, 13, 700);
    ctx.fillText(selected.name.toUpperCase(), cx + 12, cy + 20);
    ctx.fillStyle = '#9fb4cc';
    mono(ctx, 11, 400);
    ctx.fillText(`${selected.kind} · ${Math.round(d)} km away`, cx + 12, cy + 38);
    if (selected.scanned) {
      ctx.fillStyle = '#dfe9f5';
      mono(ctx, 11, 400);
      ctx.fillText(`He-3 ${fmt(selected.he3)} u   Ferrite ${fmt(selected.ferrite)} t   Data ${fmt(selected.data)} pts`, cx + 12, cy + 58);
      ctx.fillStyle = selected.harvested ? '#5d748f' : '#7ee2a0';
      ctx.fillText(selected.harvested ? 'Depleted — nothing left to harvest.' : inRange ? 'Press E to HARVEST this site.' : 'Fly into the gold ring, then press E.', cx + 12, cy + 78);
    } else {
      ctx.fillStyle = inRange ? '#7ee2a0' : '#dfe9f5';
      mono(ctx, 11, 400);
      ctx.fillText(inRange ? 'Press E to SCAN this site.' : 'Uncharted — fly closer to scan it.', cx + 12, cy + 58);
    }
    if (action) {
      ctx.fillStyle = '#ffd678';
      mono(ctx, 11, 700);
      ctx.fillText(`${action.label}… ${Math.round(action.progress * 100)}%`, cx + 12, cy + cardH - 14);
      bar(ctx, cx + 12, cy + cardH - 10, cardW - 24, 5, action.progress, '#ffd678', null);
    }
  }

  // Center toast message.
  if (state.toast && state.toast.until > performance.now()) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (state.toast.until - performance.now()) / 400);
    mono(ctx, 14, 700);
    const tw = ctx.measureText(state.toast.text).width;
    panel(ctx, (w - tw) / 2 - 16, 58, tw + 32, 32);
    ctx.fillStyle = '#ffd678';
    ctx.textAlign = 'center';
    ctx.fillText(state.toast.text, w / 2, 75);
    ctx.restore();
  }

  // Bottom controls bar.
  panel(ctx, 0, h - 36, w, 36, 'rgba(124, 192, 242, 0.18)');
  ctx.fillStyle = '#9fb4cc';
  mono(ctx, 12, 400);
  ctx.textAlign = 'center';
  ctx.fillText('W A S D / ←↑→↓ thrust & steer   ·   CLICK set nav target / select site   ·   E scan & harvest   ·   M map zoom   ·   ENTER start / restart', w / 2, h - 18);
  ctx.textAlign = 'left';

  // Low-fuel warning.
  if (phase === 'play' && ship.fuel <= 18 && ship.fuel > 0) {
    ctx.fillStyle = '#ff6b6b';
    mono(ctx, 13, 700);
    ctx.textAlign = 'center';
    ctx.fillText('⚠ LOW FUEL — finish the survey or drift home', w / 2, h - 52);
    ctx.textAlign = 'left';
  }

  if (phase === 'title') drawTitle(state, view);
  if (phase === 'debrief') drawDebrief(state, view);
}

function drawTitle(state, view) {
  const { ctx, w, h } = view;
  ctx.save();
  ctx.fillStyle = 'rgba(3, 6, 14, 0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd678';
  mono(ctx, 44, 700);
  ctx.fillText('ASTRAEA SURVEY', w / 2, h / 2 - 110);
  ctx.fillStyle = '#7cc0f2';
  mono(ctx, 16, 400);
  ctx.fillText('A solo survey of the Astraea star system', w / 2, h / 2 - 72);
  ctx.fillStyle = '#dfe9f5';
  mono(ctx, 14, 400);
  const lines = [
    'Six primary sites await charting. Fuel is finite — every burn is a decision.',
    'Scan a site to reveal its riches, harvest what you can carry,',
    'and bring the survey home before the tanks run dry.',
  ];
  let y = h / 2 - 34;
  for (const l of lines) { ctx.fillText(l, w / 2, y); y += 22; }
  ctx.fillStyle = '#7ee2a0';
  mono(ctx, 16, 700);
  ctx.fillText('— PRESS ENTER OR CLICK TO LAUNCH —', w / 2, h / 2 + 62);
  ctx.fillStyle = '#9fb4cc';
  mono(ctx, 12, 400);
  ctx.fillText('WASD / arrows to fly · click to set a nav target · E to scan & harvest · M to zoom the map', w / 2, h / 2 + 94);
  ctx.restore();
}

function drawDebrief(state, view) {
  const { ctx, w, h } = view;
  const { debrief } = state;
  ctx.save();
  ctx.fillStyle = 'rgba(3, 6, 14, 0.72)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 330, h / 2 - 170, 660, 340, debrief.win ? 'rgba(126, 226, 160, 0.6)' : 'rgba(255, 107, 107, 0.6)');
  ctx.textAlign = 'center';
  ctx.fillStyle = debrief.win ? '#7ee2a0' : '#ff6b6b';
  mono(ctx, 30, 700);
  ctx.fillText(debrief.win ? 'SURVEY COMPLETE' : 'MISSION STRANDED', w / 2, h / 2 - 118);
  ctx.fillStyle = '#dfe9f5';
  mono(ctx, 14, 400);
  const sub = debrief.win
    ? 'All six primary sites charted. The Astraea system is yours.'
    : 'The tanks ran dry before the survey was finished.';
  ctx.fillText(sub, w / 2, h / 2 - 84);
  const rows = [
    ['Sites charted', `${debrief.scanned} / 6`],
    ['Sites harvested', `${debrief.harvested}`],
    ['Helium-3', `${fmt(debrief.he3)} u`],
    ['Ferrite', `${fmt(debrief.ferrite)} t`],
    ['Survey Data', `${fmt(debrief.data)} pts`],
    ['Sols elapsed', `${debrief.sols}`],
    ['FINAL SCORE', `${fmt(debrief.score)}`],
  ];
  let y = h / 2 - 48;
  for (const [k, v] of rows) {
    const bold = k === 'FINAL SCORE';
    ctx.fillStyle = bold ? '#ffd678' : '#9fb4cc';
    mono(ctx, bold ? 16 : 13, bold ? 700 : 400);
    ctx.textAlign = 'right';
    ctx.fillText(k, w / 2 - 12, y);
    ctx.fillStyle = bold ? '#ffd678' : '#dfe9f5';
    ctx.textAlign = 'left';
    ctx.fillText(v, w / 2 + 12, y);
    y += bold ? 30 : 24;
  }
  ctx.fillStyle = '#7ee2a0';
  mono(ctx, 14, 700);
  ctx.fillText('PRESS ENTER TO FLY AGAIN', w / 2, h / 2 + 138);
  ctx.restore();
}
