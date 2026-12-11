// Find DAEGON on this machine by itself, so nobody types a folder (2026-12-10: "the only thing they should have to
// worry about is designing"). Reads only: it looks at folders, asks `docker inspect` what the running containers
// mount, and never changes or starts anything. Raw Node.
//   workflows  the folder of added workflow files (*.daegon)
//   specs      the services' spec files (*.py): the `specs/` folder of the services' source
//   gateway    the gateway's address (daegon_client.gatewayAddress: /run/daegon/service.json, else 127.0.0.1:47820)
//   key        this account's DAEGON operator key, enrolled by the admin (daegon_client.findKey; DAEGON_OPERATOR_KEY)
// Where each comes from, first that gives an answer:
//   1. an override: the environment (DAEGON_WORKFLOWS, DAEGON_SPECS, DAEGON_GATEWAY) or AGENT_TOOLS/local/paths.yaml
//      (git ignores it); only for agents and tests
//   2. what the running containers mount: every workflow container mounts its .daegon file from the added folder, and
//      every service container mounts folders inside the services' source, whose `specs/` holds the spec files
//   3. DAEGON's own places (DAEGON_Control crates/gateway/src/layout.rs): the system install keeps added workflows in
//      /var/lib/daegon/workflows/added; an older or per-user install in <home>/workflows/added, home being /opt/daegon,
//      /var/lib/daegon/home or ~/.local/share/daegon/home
// A folder only counts when it holds the files (a .daegon file; a .py spec). Where several do, the one with the most.
//   node AGENT_TOOLS/connect/find_daegon.mjs           says what it found and where from
//   node AGENT_TOOLS/connect/find_daegon.mjs --json    the same as JSON (the mock gateway reads this)
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as yamlIo from "../yaml_io.mjs";
import { findKey, gatewayAddress } from "./daegon_client.mjs";

const TOOLS = dirname(dirname(fileURLToPath(import.meta.url)));

const isDir = (d) => { try { return statSync(d).isDirectory(); } catch { return false; } };
const countOf = (d, ext) => { try { return readdirSync(d).filter((f) => f.endsWith(ext)).length; } catch { return 0; } };

export function localSettings() {
  const f = join(TOOLS, "local", "paths.yaml");
  return existsSync(f) ? yamlIo.read(f) || {} : {};
}

// every host folder the running containers mount (sources only); empty when docker is not reachable
export function mountedFolders() {
  const ids = spawnSync("docker", ["ps", "-q"], { encoding: "utf8", timeout: 10000 });
  if (ids.status !== 0 || !ids.stdout.trim()) return [];
  const r = spawnSync("docker", ["inspect", "--format", "{{range .Mounts}}{{.Source}}\n{{end}}", ...ids.stdout.split(/\s+/).filter(Boolean)],
    { encoding: "utf8", timeout: 15000 });
  return r.status === 0 ? [...new Set(r.stdout.split("\n").filter(Boolean))] : [];
}

// the candidate with the most files of that kind, or null
const best = (candidates, ext) => candidates.filter(isDir).map((d) => [d, countOf(d, ext)]).filter(([, n]) => n > 0)
  .sort((a, b) => b[1] - a[1])[0]?.[0] || null;

function workflowsFrom(mounts) {
  const fromMounts = new Set();
  for (const m of mounts) {
    if (m.endsWith(".daegon")) fromMounts.add(dirname(m));
    else if (basename(m) === "added") fromMounts.add(m);
    else if (basename(m) === "workflows") fromMounts.add(join(m, "added"));
  }
  const homes = ["/opt/daegon", "/var/lib/daegon/home", join(homedir(), ".local", "share", "daegon", "home")];
  return { mounts: best([...fromMounts], ".daegon"),
    places: best(["/var/lib/daegon/workflows/added", ...homes.map((h) => join(h, "workflows", "added"))], ".daegon") };
}

// walk up from each mounted folder to the first parent that has a specs/ folder with .py files
function specsFrom(mounts) {
  const found = new Set();
  for (const m of mounts) {
    for (let d = isDir(m) ? m : dirname(m), i = 0; d !== dirname(d) && i < 8; d = dirname(d), i++) {
      if (countOf(join(d, "specs"), ".py")) { found.add(join(d, "specs")); break; }
    }
  }
  return best([...found], ".py");
}

export function findDaegon() {
  const local = localSettings(), mounts = mountedFolders(), wf = workflowsFrom(mounts);
  const pick = (override, overrideFrom, ...rest) => {
    if (override) return { path: override, from: overrideFrom };
    for (const [path, from] of rest) if (path) return { path, from };
    return { path: null, from: "not found" };
  };
  const workflows = pick(process.env.DAEGON_WORKFLOWS || local.workflows, process.env.DAEGON_WORKFLOWS ? "DAEGON_WORKFLOWS" : "local/paths.yaml",
    [wf.mounts, "what the running workflows mount"], [wf.places, "DAEGON's own install folders"]);
  const specs = pick(process.env.DAEGON_SPECS || local.specs, process.env.DAEGON_SPECS ? "DAEGON_SPECS" : "local/paths.yaml",
    [specsFrom(mounts), "what the running services mount"]);
  const gateway = pick(process.env.DAEGON_GATEWAY || local.gateway, process.env.DAEGON_GATEWAY ? "DAEGON_GATEWAY" : "local/paths.yaml",
    [gatewayAddress(), "the installed gateway"]);
  const key = pick(local.operator_key, "local/paths.yaml", [findKey(), "this account's DAEGON operator"]);
  return { workflows, specs, gateway, key };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const found = findDaegon();
  if (process.argv.includes("--json")) console.log(JSON.stringify(Object.fromEntries(Object.entries(found).map(([k, v]) => [k, v.path]))));
  else for (const [k, v] of Object.entries(found)) console.log(`${k.padEnd(10)} ${v.path || "-"}   (${v.from})`);
}
