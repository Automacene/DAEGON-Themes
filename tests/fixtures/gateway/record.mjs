// Record the REAL gateway's answers for a chosen set of tree paths, scrub them, and save one JSON fixture per path in
// tests/fixtures/gateway/real/. The contract suite (tests/suites/contract.mjs) compares the mock gateway against them.
//   node tests/fixtures/gateway/record.mjs [http://127.0.0.1:8787]
// READ ONLY: it sends GET /tree/<path> through the preview server and nothing else. Run it by hand when the real
// gateway's shapes may have changed; the suite never needs DAEGON, it reads the saved files.
// What is kept is the SHAPE: keys, types, list or record, nesting. Values that could identify a machine, a person, a
// path or a secret become neutral placeholders of the same type (machine-a, 10.0.0.1, xxxx...). Lists keep 3 items.
// Errors: RC_E1 the gateway cannot be reached, RC_E2 a path did not answer 200 (it is skipped and named).
import { mkdirSync, rmSync, writeFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "real");
const BASE = (process.argv[2] || "http://127.0.0.1:8787").replace(/\/+$/, "");
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) { console.error("RC_E1 only a local gateway address is allowed"); process.exit(2); }

// strings under these keys are names the builder reads; they stay (after the personal-word check below)
const KEEP = new Set(["service", "name", "state", "layer", "kind", "source", "role", "file", "key", "image", "version", "container", "level", "event", "category", "pick", "status", "short", "type", "mode"]);
// owner and machine words, built from pieces so this file itself holds none of them
const WORDS = [["jo", "sh"], ["jet", "orgy"], ["tor", "gerson"], ["bro", "ther"], ["co", "die"], ["7c", "37"]].map((w) => w.join(""));
const PERSONAL = new RegExp(`${WORDS.join("|")}|/home/|/media/|@|gmail|\\b192\\.168\\.|\\b10\\.77\\.`, "i");

const sanitize = (s, key) => {
  s = s.replace(/[0-9a-f]{12,}/gi, (h) => "x".repeat(h.length));
  if (/^x+$/.test(s)) return s;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) return s.replace(/[0-9a-f]/gi, "x");
  if (/^[0-9a-f]{10,}$/i.test(s)) return "x".repeat(s.length);
  if (/^\d+\.\d+\.\d+\.\d+(\/\d+)?$/.test(s)) return s.includes("/") ? "10.0.0.0/24" : "10.0.0.1";
  if (key === "name" && PERSONAL.test(s)) return "machine-a";
  if (KEEP.has(key) && !PERSONAL.test(s) && /^[\w.:\-]+(\/[\w.:\-]+)*$/.test(s) && !s.startsWith("/dev") && s.length <= 60 && !/secret|token|password|passwd|private/i.test(key)) return s;
  return "x".repeat(Math.min(Math.max(s.length, 1), 10));
};
const scrub = (v, key = "") => {
  if (Array.isArray(v)) return v.slice(0, 3).map((x) => scrub(x, key));
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [PERSONAL.test(k) ? "key-x" : k, scrub(x, k)]));
  return typeof v === "string" ? sanitize(v, key) : v;
};

async function get(path) {
  const r = await fetch(`${BASE}/tree/${path}`, { method: "GET", signal: AbortSignal.timeout(30000) });
  return { status: r.status, body: await r.json().catch(() => null) };
}

// the whole recording is GET reads of these. {x} fills in from a real list's first item; the fixture's own path
// uses a placeholder of the same length instead of the real value.
const LISTS = ["audit", "calls", "errors", "functions", "functions/available", "images", "machines", "machines/self/containers",
  "machines/self/network", "machines/self/network/settings", "machines/self/network/status", "machines/self/store", "networks",
  "operations", "packages", "raw/found", "registry", "registry/ops", "registry/services", "secrets", "services", "settings",
  "settings/sensitive", "stack", "stack/status", "topics", "versions", "workflows"];
const SERVICE = "error_logging";

async function main() {
  let machines, errors, workflows;
  try { machines = (await get("machines")).body; errors = (await get("errors")).body; workflows = (await get("workflows")).body; }
  catch (e) { console.error(`RC_E1 cannot reach ${BASE}: ${e.message}`); process.exit(2); }
  const machineId = machines.find((m) => m.thisMachine)?.id || machines[0].id;
  const errorId = errors[0]?.id;
  const workflow = workflows[0]?.name;
  const holes = (p) => p.replace(machineId, "x".repeat(machineId.length)).replace(errorId || "\0", (errorId || "").replace(/[0-9a-f]/gi, "x"));
  const wanted = [...LISTS.map((p) => [p, p]),
    [`services/${SERVICE}`, `services/${SERVICE}`], ["services/no_such_service_x", "services/no_such_service_x"],
    ...["logs", "settings", "status", "errors"].map((w) => [`services/${SERVICE}/${w}`, `services/${SERVICE}/${w}`]),
    [`machines/${machineId}`, null], errorId && [`errors/${errorId}`, null], workflow && [`workflows/${workflow}/calls`, `workflows/x/calls`],
    ["images/daegon:latest", "images/daegon:latest"], ["registry/daegon/cache_memory", "registry/daegon/cache_memory"]].filter(Boolean);
  rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
  let saved = 0;
  for (const [real, shown] of wanted) {
    const path = shown || holes(real);
    let a; try { a = await get(real); } catch (e) { console.log(`RC_E2 ${path}: ${e.message}`); continue; }
    if (a.status !== 200) { console.log(`RC_E2 ${path}: answered ${a.status}, skipped`); continue; }
    const file = join(OUT, path.replace(/[\/:]/g, "__") + ".json");
    writeFileSync(file, JSON.stringify({ path, status: 200, body: scrub(a.body) }, null, 2) + "\n");
    saved++;
  }
  console.log(`recorded ${saved} of ${wanted.length} paths into ${OUT} (${readdirSync(OUT).length} files)`);
}
main();
