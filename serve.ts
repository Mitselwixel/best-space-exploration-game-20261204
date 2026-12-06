// Local play-test helper for Stellar Drift.
// Serves game/ on http://localhost:4173 (or PORT) so the game can be
// opened and played in a desktop browser during development.
// Run: node serve.ts
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(join(fileURLToPath(new URL(".", import.meta.url)), "game"));
const port = Number(process.env.PORT || 4173);

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/health") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, game: "stellar-drift" }));
      return;
    }
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (rel === "" || rel.endsWith("/")) rel += "index.html";
    const file = resolve(join(root, normalize(rel)));
    if (!file.startsWith(root)) {
      res.writeHead(403); res.end("forbidden"); return;
    }
    const data = await readFile(file);
    res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "content-type": "text/plain" });
    res.end("not found");
  }
});

server.listen(port, () => {
  console.log("Stellar Drift play-test server: http://localhost:" + port + "/");
  console.log("Screenshot states: ?shot=menu | ?shot=flight | ?shot=scan | ?shot=log");
});
