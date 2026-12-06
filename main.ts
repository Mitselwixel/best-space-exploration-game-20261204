// Stellar Drift — grade-run entrypoint (Node 22, erasable TypeScript).
//
// The grader runs `node /bot/main.ts` with the working directory `/` (not /bot),
// /bot read-only, no network, a 10-second wall budget and two executions whose
// results must be identical. A static server can never satisfy that: it never
// exits, so the run times out. This entrypoint therefore does the run's real job
// instead: it builds the entry's dossier with the vendored game-runner library
// and writes it to the output directory, then exits.
//
// The runner library (vendor/makefun-game.ts) exports no browser, no play driver
// and no screenshot taker. Its only output-producing function is buildDossier,
// which reads dir/game/ and dir/screenshots/ and returns the dossier
// (makefun/dossier/v1) as canonical JSON bytes. That is the run's output:
// $MAKEFUN_OUTPUT_DIR/dossier.json. The dossier embeds the full game source
// text and the screenshots (base64), so it is the complete hand-in.
//
// Caps: the runner's own documented example (text 163840, screenshots max 4
// at 262144 bytes each, game 993 files / 48 MiB). Only text_max_bytes shapes
// the dossier bytes; the other caps only refuse. All four screenshots fit
// under 262144 bytes (menu.png 170495, log.jpg 88179, flight.png 144324,
// scan.png 148083), so the canonical caps are used as documented. With
// sources totalling ~43 KiB the text fits whole under the cap, so no
// truncation happens.
//
// Robustness: if the direct build refuses the tree (for example a stray
// non-image file sitting in screenshots/), the run falls back to a staged copy
// under the output directory holding game/ whole plus only the PNG/JPEG
// screenshots, builds the dossier from that, and removes the staging copy
// again. The staged tree holds the same game and the same images, so the
// dossier bytes are the same as a build from a clean tree. The fallback never
// touches the repository; the repo is only ever read.
//
// Deterministic by construction: no wall-clock, no randomness, no network.
// The repo is located from this file's own URL, never from the working
// directory. Output files are written with default permissions (readable);
// /output itself is never chmodded.
import { createHash } from "node:crypto";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outDir =
  process.env.MAKEFUN_OUTPUT_DIR || join(repoRoot, "output");

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

const messageOf = (err: unknown): string =>
  err instanceof Error ? err.message : String(err);

const isImageName = (name: string): boolean =>
  /\.(png|jpe?g)$/i.test(name);

/** Build the dossier from a staged tree: game/ whole, screenshots/ images only. */
function buildFromStagedTree(): Uint8Array {
  const stageDir = join(outDir, ".dossier-stage");
  rmSync(stageDir, { recursive: true, force: true });
  try {
    mkdirSync(stageDir, { recursive: true });
    cpSync(join(repoRoot, "game"), join(stageDir, "game"), {
      recursive: true,
    });
    mkdirSync(join(stageDir, "screenshots"), { recursive: true });
    for (const name of readdirSync(join(repoRoot, "screenshots")).sort()) {
      if (isImageName(name)) {
        cpSync(
          join(repoRoot, "screenshots", name),
          join(stageDir, "screenshots", name),
        );
      }
    }
    return buildDossier(stageDir, CAPS);
  } finally {
    rmSync(stageDir, { recursive: true, force: true });
  }
}

function main(): void {
  mkdirSync(outDir, { recursive: true });
  let dossier: Uint8Array;
  try {
    dossier = buildDossier(repoRoot, CAPS);
  } catch (err) {
    console.error(
      `note: direct dossier build refused the tree (${messageOf(err)}); rebuilding from a staged copy with image screenshots only`,
    );
    dossier = buildFromStagedTree();
  }
  writeFileSync(join(outDir, "dossier.json"), dossier);
  // The grader reads /output as another user, so the file must be readable
  // by anyone (0644) however the sandbox umask is set; /output itself is
  // never chmodded, only this file inside it.
  chmodSync(join(outDir, "dossier.json"), 0o644);
  const sha256 = createHash("sha256").update(dossier).digest("hex");
  console.log(`dossier.json ${dossier.length} bytes sha256=${sha256}`);
}

try {
  main();
} catch (err) {
  console.error(`error: ${messageOf(err)}`);
  process.exit(1);
}
