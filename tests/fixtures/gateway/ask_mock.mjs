// Start a mock gateway on a free port, GET the given tree paths from it, stop it, print the answers as JSON.
//   node tests/fixtures/gateway/ask_mock.mjs <folder holding mock_gateway.py + seed.yaml> <file with a JSON list of paths>
// It stops only the process it started. Used by tests/suites/contract.mjs (which needs a synchronous answer, so it
// runs this as a child process). Errors: AM_E1 the mock did not start in 20 s.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

const [dir, listFile] = process.argv.slice(2);
const paths = JSON.parse(readFileSync(listFile, "utf8"));
const freePort = () => new Promise((res, rej) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); s.on("error", rej); });

const port = await freePort();
const child = spawn("python3", ["-I", join(dir, "mock_gateway.py"), String(port)], { stdio: ["ignore", "pipe", "pipe"] });
let log = "";
child.stdout.on("data", (d) => { log += d; }); child.stderr.on("data", (d) => { log += d; });
const stop = () => { try { child.kill("SIGTERM"); } catch { /* already gone */ } };
try {
  const t0 = Date.now();
  while (!/mock gateway on/.test(log)) {
    if (child.exitCode !== null || Date.now() - t0 > 20000) { console.error(`AM_E1 the mock did not start: ${log.slice(-400)}`); process.exitCode = 2; stop(); process.exit(2); }
    await new Promise((r) => setTimeout(r, 50));
  }
  const out = {};
  for (const p of paths) {
    const r = await fetch(`http://127.0.0.1:${port}/tree/${p}`, { signal: AbortSignal.timeout(10000) });
    out[p] = { status: r.status, body: await r.json().catch(() => null) };
  }
  console.log(JSON.stringify(out));
} finally { stop(); }
