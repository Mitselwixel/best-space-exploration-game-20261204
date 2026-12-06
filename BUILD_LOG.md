# BUILD LOG — Stellar Drift (Motion rebuild)

## What was built
A fresh 2D space-exploration game, **Stellar Drift — Survey of the Kestrel System**,
written from scratch for the best-space-exploration-game bounty. The player pilots
the survey skiff **SS Kestrel** through a seeded star system (same layout every run):
five distinct planets (rocky Virelia, ocean Thalassa, garden Kestrel Prime, volcanic
Pyrrhos, ice moon Nyx), a central star, an asteroid belt, two radiation storms.

Full loop, all playable: thrust-fly with inertia → fly close to a planet → scan it
(E / SCAN button) to reveal its resource → harvest it (Space) for ore / crystal /
data → watch hull, fuel and score on the HUD → dodge asteroids and radiation →
survey all 5 planets and bank 60 resources to win; hull or fuel at zero ends the
mission with a game-over screen and restart (R).

## How Motion is used (vendored UMD 15.0.1, game/vendor/motion.js, 205036 bytes)
- **Ship spring glide:** the rendered ship position is a Motion spring that chases
  the physics position (stiffness 110, damping 15), so the skiff visibly overshoots
  and settles instead of snapping — the core "alive" feel.
- **Springy inertia:** velocity eases toward rest exponentially, so thrust and
  deceleration feel weighty rather than linear.
- **Drag to pan:** the star-map minimap is a Motion `drag` surface — drag it to pan
  the camera across the system; release snaps the camera back to the ship.
- **Hover springs + stagger:** planet cards spring-scale on hover and stagger in on
  load; menu items stagger in with springs; screen transitions (menu → play →
  game over / win) run as Motion timelines.
- **Parallax starfield:** two star layers are driven by Motion springs following the
  camera, so the background breathes as you fly.
- **Micro-feedback:** toast pop-ins, scan-button states and harvest card pulses all
  run through Motion springs. No motion-plus (paid) is used anywhere, and the game
  makes zero network requests — everything is local, including the vendored library.

## How to run
```bash
node main.ts        # serves the game at http://localhost:8080/
# or for play-testing:
node serve.ts       # serves the game at http://localhost:4173/
```
Open in desktop Chrome. Screenshot seed states: `?shot=menu`, `?shot=flight`,
`?shot=scan`, `?shot=log`.

## Verification performed
- `game/vendor/motion.js` verified at exactly 205036 bytes (Motion 15.0.1 UMD).
- Served via `node serve.ts`; page loaded in headless Chrome with no console
  errors and no external network requests (all assets local).
- Played the loop headlessly via the `window.__game` hooks: launch → thrust →
  teleport to Thalassa → scan (+150) → harvest (+8 Data) → asteroid damage →
  hull to 0 → game-over screen → restart. All states reached as designed.
- Screenshots rendered from the real game code (menu, flight, scan, discovery log)
  at 1280x720 in `screenshots/`.
