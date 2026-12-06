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

## Fix 6 Des ~18:10 WIB — main.ts grade-run (run_completes)
Submission 01a24b09 (commit 584c843) passed intake (thinking_reproduces 99,2%)
but the server grade run failed `run_completes` ("ended timeout"): main.ts was
a static HTTP server that never exits, and the grader runs `node /bot/main.ts`
from cwd `/` with a 10 s wall budget. Rewrote main.ts (only file changed besides
this note): it locates the repo from its own URL (never cwd), builds the entry
dossier with the vendored runner (`buildDossier` from vendor/makefun-game.ts)
and writes `$MAKEFUN_OUTPUT_DIR/dossier.json`, then exits 0. No server, no
network, no wall-clock, no randomness — deterministic by construction.
Caps follow the runner's documented example (text 163840, game 993 files /
48 MiB) except screenshots.max_bytes is 1 MiB, because menu.png (447102 B)
and log.png (291653 B) exceed the example's 256 KiB; only text_max_bytes
shapes dossier bytes, so this does not change the dossier. If the direct
build refuses the tree (e.g. a stray non-image file in screenshots/), main.ts
falls back to a staged copy (game/ whole + PNG/JPEG screenshots only) under
the output dir, builds from that, and removes the staging copy; the staged
dossier bytes are identical to a clean-tree build (verified: same sha256).
Verified in /tmp repro (read-only bot copy, cwd=/, env vars set): exit 0 in
~0.3 s, dossier.json 1420437 bytes, sha256
10c587e833e90e72c1564425278d84c48bc81aa1fd3d85c401525037c306445b, identical
across two runs and identical between the fallback path and the clean-tree
direct path; dossier is makefun/dossier/v1 with all 4 PNGs and full source
text (no truncation). Local playability re-checked via serve.ts: /,
game.js and vendor/motion.js all HTTP 200.
WARNING for the resubmit: screenshots/*.log (console logs, local only, NOT in
commit 584c843) must stay out of the submitted tree — buildDossier refuses any
non-PNG/JPEG file in screenshots/. Same caveat if the gate's
screenshots.max_bytes really is 256 KiB: menu.png/log.png exceed it, so the
scorer's own build would refuse the tree; that would need resized screenshots,
which is outside this fix's scope (screenshots/ untouched).

Update (round-3 resubmit): screenshots resized so all four fit the canonical
256 KiB cap — menu.png 447102 -> 170495 B (lossless + 256-color palette, still
PNG), log.png 291653 B -> log.jpg 88179 B (JPEG quality 90; the palette version
banded on the sun gradient, so JPEG was used instead; log.png deleted).
flight.png (144324 B) and scan.png (148083 B) untouched. main.ts caps set to
the canonical screenshots.max_bytes 262144 (the earlier 1 MiB deviation is
gone); the dossier bytes do not depend on that cap, only on text_max_bytes.
screenshots/*.log removed from the working tree and kept out of the commit.
