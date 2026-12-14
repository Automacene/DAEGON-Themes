// The browser the visual and behaviour suites drive: the real preview server (build/builder/serve.mjs) on a free port,
// connected to its own mock gateway on another free port (DAEGON_CONNECT=mock, made-up data that never changes), and
// Playwright's Chromium with reduced motion so nothing is caught mid-animation. One of each per test run: the suites
// share them, and finish() closes both (the server is started in its own process group so its mock goes with it).
// Errors: BR_E1 Playwright or its browser is missing, BR_E2 the preview server did not start.
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const servers = new Map();   // repo folder -> starting or started server (the selftest serves its scratch copies)
let browsers = {};
const warmed = new Map();   // browser + server -> the cold first page, loaded once

const freePort = () => new Promise((ok, bad) => {
  const s = createServer(); s.unref(); s.on("error", bad);
  s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); });
});

async function startServer(repo) {
  const [port, mockPort] = [await freePort(), await freePort()];
  const child = spawn(process.execPath, [join(repo, "build", "builder", "serve.mjs"), String(port)],
    { env: { ...process.env, DAEGON_CONNECT: "mock", DAEGON_MOCK_PORT: String(mockPort) }, stdio: ["ignore", "pipe", "pipe"], detached: true });
  let said = "";
  await new Promise((ok, bad) => {
    const timer = setTimeout(() => bad(new Error(`BR_E2 the preview server did not start in 15 s: ${said.slice(-300)}`)), 15000);
    child.stdout.on("data", (d) => { said += d; if (/serving .* live data: mock/.test(said)) { clearTimeout(timer); ok(); } else if (/live data:/.test(said)) { clearTimeout(timer); bad(new Error(`BR_E2 the preview server did not reach the mock gateway (${said.trim().split("\n").pop()}); python3 runs it`)); } });
    child.stderr.on("data", (d) => { said += d; });
    child.on("exit", (code) => { clearTimeout(timer); bad(new Error(`BR_E2 the preview server stopped (${code}): ${said.slice(-300)}`)); });
  });
  child.stdout.resume(); child.stderr.resume();
  const s = { url: `http://127.0.0.1:${port}`, child };
  started.push(s);
  return s;
}

// the Playwright browser type, or a reason it cannot run (missing package, missing browser, missing system libraries)
export async function browserType(name = "chromium") {
  let pw;
  try { pw = await import("playwright"); } catch { return { why: "BR_E1 Playwright is not installed: npm install" }; }
  return { type: pw[name] };
}

// { url, page(path), why }: a fresh page at path on the test server for that repo folder (default this repo); why says
// why the browser cannot run
export async function open(name = "chromium", repo = REPO) {
  if (!servers.has(repo)) servers.set(repo, startServer(repo));
  const server = await servers.get(repo);
  if (!browsers[name]) {
    const { type, why } = await browserType(name);
    if (why) return { why };
    try { browsers[name] = await type.launch(); }
    catch (e) {
      const m = e.message.split("\n").find((l) => /Executable doesn't exist|missing|Host system/.test(l)) || e.message.split("\n")[0];
      return { why: `BR_E1 ${name} cannot start: ${m.trim()} (npx playwright install ${name}; on Linux the system libraries: sudo npx playwright install-deps ${name})` };
    }
  }
  const browser = browsers[name];
  const page = async (path, opts = {}) => {
    const context = await browser.newContext({ viewport: opts.viewport || { width: 1400, height: 900 }, deviceScaleFactor: 1, reducedMotion: "reduce", colorScheme: "dark" });
    const pg = await context.newPage();
    const errors = [];
    pg.on("pageerror", (e) => errors.push(e.message));
    pg.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    pg.on("requestfailed", (r) => errors.push(`request failed: ${r.url().replace(server.url, "")} (${r.failure()?.errorText || "?"})`));
    pg.on("response", (r) => { if (r.status() >= 400) errors.push(`answered ${r.status()}: ${r.url().replace(server.url, "")}`); });
    await pg.goto(server.url + path, { waitUntil: "networkidle" });
    // the machine's network changing mid-load (docker adding or removing an interface) makes Chromium drop the
    // page's module requests with ERR_NETWORK_CHANGED, leaving a blank page that is not the theme's fault: load it
    // once more, and say so in the errors only if it happens again
    if (errors.some((e) => e.includes("ERR_NETWORK_CHANGED"))) {
      errors.length = 0;
      await pg.goto(server.url + path, { waitUntil: "networkidle" });
    }
    return { page: pg, errors, close: () => context.close() };
  };
  // the first page a fresh browser draws loads the whole app cold (the blueprint, every theme file): done once here,
  // so no case is timed against a cold start
  const key = `${name} ${server.url}`;
  if (!warmed.has(key)) {
    warmed.set(key, (async () => {
      const t0 = Date.now(), w = await page("/build/builder/");
      await w.page.waitForFunction(() => document.querySelector('[data-slot="view"]')?.children.length > 0, null, { timeout: 60000 }).catch(() => {});
      await w.close();
      return Date.now() - t0;
    })());
  }
  await warmed.get(key);
  return {
    url: server.url,
    page,
    warmMs: await warmed.get(key),
  };
}

const stop = (s) => { try { process.kill(-s.child.pid, "SIGTERM"); } catch {} };

// stops the server for one repo folder (a selftest copy about to be deleted)
export async function stopServer(repo) {
  const s = servers.get(repo); servers.delete(repo);
  if (s) stop(await s.catch(() => ({ child: {} })));
}

export async function finish() {
  for (const b of Object.values(browsers)) await b.close().catch(() => {});
  browsers = {}; warmed.clear();
  for (const repo of [...servers.keys()]) await stopServer(repo);
}
const started = [];
process.on("exit", () => { for (const s of started) stop(s); });
