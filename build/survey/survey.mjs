// Survey: read a DAEGON app and write its plug list. Reads only; never calls a workflow (calling one runs it).
//   node build/survey/survey.mjs                read the default DAEGON folders, write output/daegon_plugs.yaml + report.md
//   node build/survey/survey.mjs --workflows DIR --specs DIR --out DIR [--catalog FILE]
// Sources (found by themselves: connect/find_daegon.mjs looks at what DAEGON's running containers mount and at
// DAEGON's own install folders; --workflows/--specs, DAEGON_WORKFLOWS/DAEGON_SPECS or tools/local/paths.yaml
// override it, only for agents and tests):
//   workflows  the hosted workflow files (*.daegon: inputs, outputs, steps)
//   specs      the services' spec files (*.py: what each operation and field means)
//   catalog    the gateway's command catalog cached by the daegon command (~/.cache/daegon/commands/<hash>.json, newest)
//   running    `docker ps` container names (how many workflows run now; report only, never in the plug list)
// Deterministic: plugs sorted by id, the time of the run kept out of the plug list (it goes in the report), so the
// same sources always give the same daegon_plugs.yaml.
// Error codes: SV_E1 bad folder, SV_E2 workflow unreadable, SV_E3 not a workflow, SV_E4 spec failed to load,
// SV_E5 no Control catalog cached, SV_E6 catalog unreadable, SV_E7 not a DAEGON app (refused), SV_E8 errors found, so
// the plug list was not replaced.
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as yamlIo from "../../tools/yaml_io.mjs";
import { findDaegon } from "../../tools/connect/find_daegon.mjs";
import * as makePlugs from "./make_plugs.mjs";
import * as catalogReader from "./read_control_catalog.mjs";
import * as specsReader from "./read_specs.mjs";
import * as workflowsReader from "./read_workflows.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const found = findDaegon();
const DEFAULTS = {
  workflows: found.workflows.path || "",
  specs: found.specs.path || "",
  out: join(HERE, "output"),
  catalog: "",
};
const VERSION = 1;
const PLUG_NOTE = "# The plug list (Survey): every connection in the app, the checklist Check uses. Generated: do not edit.\n";

function args() {
  const a = { ...DEFAULTS }, argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith("--")) a[argv[i].slice(2)] = argv[++i] ?? "";
  return a;
}

function runningNames() {
  const r = spawnSync("docker", ["ps", "--format", "{{.Names}}"], { encoding: "utf8", timeout: 10000 });
  return r.status === 0 ? new Set(r.stdout.split(/\s+/).filter(Boolean)) : new Set();
}

const count = (items) => items.reduce((m, k) => m.set(k, (m.get(k) || 0) + 1), new Map());

function report(plugs, workflows, errors, outDir, digest, running) {
  const kinds = count(plugs.map((p) => p.plug));
  const shapes = [...count(plugs.map((p) => p.shape)).entries()].sort((a, b) => b[1] - a[1]);   // most common first, ties in first-seen order
  const guessed = plugs.filter((p) => p.shape_basis === "name").map((p) => p.id);
  const danger = plugs.filter((p) => p.danger).map((p) => p.id);
  const noSays = plugs.filter((p) => p.plug !== "action" && !p.says).map((p) => p.id);
  const now = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  const lines = [
    "# Survey report", "",
    `Run: ${now}. Plug list version ${VERSION}, content hash \`${digest.slice(0, 12)}\`.`, "",
    `- Workflows read: ${workflows.length}` + (running.size ? `, running now: ${workflows.filter((w) => running.has(w.name)).length} (live state, kept out of the plug list)` : ", running: unknown (docker not reachable)"),
    `- Plugs: ${plugs.length} (${kinds.get("action") || 0} actions, ${kinds.get("input") || 0} inputs, ${kinds.get("readout") || 0} readouts)`,
    "- Shapes: " + shapes.map(([s, n]) => `${s} ${n}`).join(", "), "",
    `## Marked dangerous by name (${danger.length}): a guess, to be declared in the sources`, "", ...danger.map((d) => `- \`${d}\``), "",
    `## Shape guessed from the name, not the type (${guessed.length})`, "", ...guessed.map((g) => `- \`${g}\``), "",
    `## Inputs and readouts with no description in any spec (${noSays.length})`, "",
    "These come from transforms (functional skills) or fields a spec does not describe.", "", ...noSays.map((n) => `- \`${n}\``), "",
    `## Errors (${errors.length})`, "", ...(errors.length ? errors.map((e) => `- ${e}`) : ["none"]), "",
  ];
  writeFileSync(join(outDir, "report.md"), lines.join("\n"));
}

function main() {
  const a = args();
  for (const k of ["workflows", "specs"]) {
    if (!a[k]) { console.log(`SV_E1 DAEGON's ${k} folder was not found (is DAEGON up? node tools/connect/find_daegon.mjs says where it looked); pass --${k} DIR to name it`); return 2; }
    if (!existsSync(a[k]) || !statSync(a[k]).isDirectory()) { console.log(`SV_E1 not a folder: ${a[k]}`); return 2; }
  }
  // the designer, 2026-12-10: these tools run only on a DAEGON app. Developers build every piece in DAEGON's backend
  // (workflows, services, the gateway's commands); only then does this system make the plugs and the blueprint, and
  // designers make the design from those. A DAEGON app shows itself by DAEGON's own declarations: .daegon workflow
  // files, or a gateway command catalog whose commands carry x-daegon-kind.
  const hasWorkflows = readdirSync(a.workflows).some((f) => f.endsWith(".daegon"));
  const catFile = catalogReader.newestCatalog(a.catalog || null);
  const hasCatalog = Boolean(catFile && existsSync(catFile) && readFileSync(catFile, "utf8").includes('"x-daegon-kind"'));
  if (!hasWorkflows && !hasCatalog) {
    console.log("SV_E7 not a DAEGON app: no .daegon workflow files and no DAEGON command catalog found. These tools only "
      + "turn a finished DAEGON backend into plugs and a blueprint; build the backend in DAEGON first.");
    return 3;
  }
  const rules = yamlIo.read(join(HERE, "rules.yaml"));
  const parsed = workflowsReader.readAll(a.workflows);
  const errors = parsed.filter((w) => w.error).map((w) => w.error);
  const workflows = parsed.filter((w) => !w.error);
  const { specs, errors: specErrors } = specsReader.readAll(a.specs);
  errors.push(...specErrors);
  const running = runningNames();
  let plugs = [];
  for (const wf of workflows) plugs.push(...makePlugs.plugsFor(wf, specs, rules));
  const { source, commands, errors: catErrors } = catalogReader.read(a.catalog || null);
  errors.push(...catErrors);
  for (const cmd of commands) plugs.push(...makePlugs.plugsForCommand(cmd, rules));
  plugs.sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  const doc = {
    plug_list_version: VERSION, app: "daegon",
    sources: { workflows: a.workflows, specs: a.specs, control_catalog: source ? { hash: source.hash, openapi: source.openapi } : null },
    counts: Object.fromEntries(count(plugs.map((p) => p.plug))), plugs,
  };
  const body = yamlIo.dump(doc);
  const digest = createHash("sha256").update(body).digest("hex");
  mkdirSync(a.out, { recursive: true });
  // a survey with errors never replaces the plug list: a missing catalog or an unreadable spec would silently shrink
  // the app (found 2026-12-10: no catalog gave 545 plugs instead of 829 and overwrote the good list)
  if (errors.length) {
    report(plugs, workflows, errors, a.out, digest, running);
    console.log(`SV_E8 ${errors.length} errors, so the plug list was NOT replaced (the last good one is kept). First: ${errors[0]}. Full list: ${join(a.out, "report.md")}`);
    return 1;
  }
  writeFileSync(join(a.out, "daegon_plugs.yaml"), PLUG_NOTE + body);
  report(plugs, workflows, errors, a.out, digest, running);
  console.log(`${workflows.length} workflows, ${Object.keys(specs).length} specs, ${commands.length} Control commands -> ${plugs.length} plugs. `
    + `${errors.length} errors. Wrote ${join(a.out, "daegon_plugs.yaml")} and report.md (hash ${digest.slice(0, 12)}).`);
  return 0;
}

process.exitCode = main();
