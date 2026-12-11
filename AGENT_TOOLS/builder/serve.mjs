// Preview server for the builder and the mockups, raw Node (node:http, no framework). Serves the repo on 127.0.0.1
// only, and tells the browser never to keep a copy (Cache-Control: no-store): without that, an edited token file
// (atoms/sizes.css) can keep showing its old value and a design change looks like it did nothing.
// It serves files as they are, YAML included: the builder reads YAML itself with the `yaml` package, so the same
// builder runs inside a Tauri window with no server at all. node_modules/ is served so the page can import `yaml`.
// It also makes the live-data connection by itself (AGENT_TOOLS/connect/auto.mjs: the real DAEGON gateway when it
// answers and this machine has an installation key, else the mock gateway, else none) and answers /tree/<path> on
// the same address, so the builder finds live data without anything set up.
//   node AGENT_TOOLS/builder/serve.mjs [port]      default 8787; open http://127.0.0.1:8787/AGENT_TOOLS/builder/
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { connect } from "../connect/auto.mjs";
import { makeTreeHandler } from "../connect/tree_handler.mjs";

const REPO = dirname(dirname(dirname(fileURLToPath(import.meta.url))));   // DAEGON-Themes
const PORT = Number(process.argv[2] || 8787);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".yaml": "application/yaml; charset=utf-8", ".yml": "application/yaml; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png",
  ".woff2": "font/woff2", ".ts": "text/plain; charset=utf-8" };

const send = (res, code, body, type = "text/plain; charset=utf-8") => {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
};

const connection = await connect();
const treeHandler = makeTreeHandler(connection);

createServer(async (req, res) => {
  const rawPath = new URL(req.url, "http://x").pathname;
  if (rawPath === "/tree" || rawPath.startsWith("/tree/")) return treeHandler(req, res, rawPath);
  let path = decodeURIComponent(rawPath);
  const file = normalize(join(REPO, path));
  if (file !== REPO && !file.startsWith(REPO + sep)) return send(res, 403, "outside the repo");
  try {
    let target = file;
    if ((await stat(target)).isDirectory()) target = join(target, "index.html");
    send(res, 200, await readFile(target), TYPES[extname(target)] || "application/octet-stream");
    console.log(`200 ${path}`);
  } catch {
    send(res, 404, `not found: ${path}`);
    console.log(`404 ${path}`);
  }
}).listen(PORT, "127.0.0.1", () => console.log(`serving ${REPO} at http://127.0.0.1:${PORT}/ (no-store); live data: ${connection.label}`));
