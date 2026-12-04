// ASTRAEA SURVEY — the survey ship: thrust, drift, rotation and autopilot.
// Physics are deliberately simple and readable: Newtonian drift with a
// small damping term so the ship stays controllable, and a hard speed cap.

import { WORLD_RADIUS } from './world.js';

export const THRUST_ACCEL = 170; // px / s^2
export const ROT_SPEED = 3.4; // rad / s
export const MAX_SPEED = 340; // px / s
export const THRUST_FUEL = 1.1; // fuel per second of thrust
export const BRAKE_FUEL = 0.7; // fuel per second of retro burn
export const DAMPING = 0.05; // velocity damping per second

export function createShip() {
  return {
    x: 0,
    y: 380,
    vx: 0,
    vy: 0,
    angle: -Math.PI / 2, // nose up, towards Vireo Prime
    fuel: 100,
    thrusting: false,
    braking: false,
    autopilot: null, // { x, y, name } or null
    arrivedAt: null,
    trail: [], // recent positions, for the engine trail
  };
}

/** Steer one step towards a heading; returns the new angle. */
function turnTowards(angle, target, maxStep) {
  let d = target - angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  if (Math.abs(d) <= maxStep) return target;
  return angle + Math.sign(d) * maxStep;
}

export function updateShip(ship, input, dt) {
  const manual = input.left || input.right || input.thrust || input.brake;
  if (manual) ship.autopilot = null; // any manual input cancels autopilot
  ship.thrusting = false;
  ship.braking = false;

  // --- rotation ---
  if (input.left) ship.angle -= ROT_SPEED * dt;
  if (input.right) ship.angle += ROT_SPEED * dt;

  // --- autopilot: a seek-with-arrival controller. It aims the nose at
  // the steering vector (desired velocity minus current velocity), which
  // kills sideways drift instead of feeding it: steering only at the
  // target's position would put the ship into orbit around the site.
  // NOTE: the autopilot's own thrust is a local flag, never written back
  // into `input` — writing input.thrust here would read as manual input
  // on the next frame and cancel the autopilot immediately.
  let autoThrust = false;
  let autoBraking = false;
  if (ship.autopilot && !manual) {
    const dx = ship.autopilot.x - ship.x;
    const dy = ship.autopilot.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < 70) {
      ship.arrivedAt = ship.autopilot.name;
      ship.autopilot = null;
    } else {
      const desiredSpeed = Math.min(220, Math.max(18, d * 0.55));
      const steerX = (dx / d) * desiredSpeed - ship.vx;
      const steerY = (dy / d) * desiredSpeed - ship.vy;
      const steerMag = Math.hypot(steerX, steerY);
      if (steerMag > 6) {
        const want = Math.atan2(steerY, steerX);
        ship.angle = turnTowards(ship.angle, want, ROT_SPEED * dt);
        let aligned = want - ship.angle;
        while (aligned > Math.PI) aligned -= Math.PI * 2;
        while (aligned < -Math.PI) aligned += Math.PI * 2;
        if (Math.abs(aligned) < 0.5 && ship.fuel > 0) {
          autoThrust = true;
          // Decelerating: the steering push opposes our motion.
          if (ship.vx * steerX + ship.vy * steerY < -30) autoBraking = true;
        }
      }
    }
  }

  // --- thrust / retro burn ---
  if ((input.thrust || autoThrust) && ship.fuel > 0) {
    ship.vx += Math.cos(ship.angle) * THRUST_ACCEL * dt;
    ship.vy += Math.sin(ship.angle) * THRUST_ACCEL * dt;
    ship.fuel = Math.max(0, ship.fuel - THRUST_FUEL * dt);
    ship.thrusting = true;
    if (autoBraking) ship.braking = true;
  } else if (input.brake && ship.fuel > 0) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 4) {
      const bx = -ship.vx / speed;
      const by = -ship.vy / speed;
      ship.vx += bx * THRUST_ACCEL * 0.8 * dt;
      ship.vy += by * THRUST_ACCEL * 0.8 * dt;
      ship.fuel = Math.max(0, ship.fuel - BRAKE_FUEL * dt);
      ship.braking = true;
    }
  }

  // --- integrate, damp, cap, soft world edge ---
  const damp = Math.exp(-DAMPING * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > MAX_SPEED) {
    ship.vx = (ship.vx / speed) * MAX_SPEED;
    ship.vy = (ship.vy / speed) * MAX_SPEED;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  const r = Math.hypot(ship.x, ship.y);
  if (r > WORLD_RADIUS) {
    const push = (r - WORLD_RADIUS) / WORLD_RADIUS;
    ship.vx -= (ship.x / r) * 90 * push * dt * 60;
    ship.vy -= (ship.y / r) * 90 * push * dt * 60;
  }

  // --- engine trail (visual only) ---
  ship.trail.push({ x: ship.x, y: ship.y, life: 1 });
  if (ship.trail.length > 26) ship.trail.shift();
  for (const p of ship.trail) p.life -= dt * 1.6;
  ship.trail = ship.trail.filter((p) => p.life > 0);
}

export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}
