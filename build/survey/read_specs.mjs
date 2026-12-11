// Read our services' spec files (daegon_services/specs/<name>.py) into plain objects. Reads only.
// A spec is Python that defines SPEC = {"name", "doc", "ops": [{"op", "doc", "fields", "returns"}]}; fields and
// returns are tuples (name, type, description[, default]). The specs are the backend's own Python, so Node asks
// Python to load each one (python3 -I, the spec file run on its own, no imports in them) and hand back plain data.
// This only runs when Survey runs on a developer's machine, never inside an app. Kept per service and operation:
// what the operation does, and a description for every field and returned field.
// A spec that fails to load is reported as SV_E4 with the reason, never thrown.
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";

// run by python3 -I: load each spec file, print {file: SPEC or {"error": ...}} as JSON on stdout
const LOADER = `
import json, runpy, sys
out = {}
for p in sys.argv[1:]:
    try:
        spec = runpy.run_path(p).get("SPEC")
        out[p] = spec if isinstance(spec, dict) else {"error": "no SPEC"}
    except Exception as e:
        out[p] = {"error": f"{type(e).__name__}: {e}"}
print(json.dumps(out, default=list))
`;

// spec docs start with spoken trigger phrases, then ': ' and what the operation does; keep the last part
function shortDoc(doc) {
  const d = (doc || "").trim();
  return d.includes(": ") ? d.slice(d.lastIndexOf(": ") + 2).trim() : d;
}

function asFields(rows) {
  const out = {};
  for (const r of rows || []) if (Array.isArray(r) && r.length >= 3) out[r[0]] = { type: r[1], says: r[2] };
  return out;
}

export function readAll(folder) {
  const files = readdirSync(folder).filter((f) => f.endsWith(".py")).sort();
  const specs = {}, errors = [];
  const run = spawnSync("python3", ["-I", "-c", LOADER, ...files.map((f) => join(folder, f))], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (run.error || run.status !== 0) return { specs, errors: [`SV_E4 could not run python3 to read the specs: ${run.error?.message || run.stderr.trim()}`] };
  const loaded = JSON.parse(run.stdout);
  for (const f of files) {
    const spec = loaded[join(folder, f)];
    if (!spec || spec.error) { errors.push(`SV_E4 ${f}: ${spec ? spec.error : "not loaded"}`); continue; }
    if (!("ops" in spec)) { errors.push(`SV_E4 ${f}: no SPEC with ops`); continue; }
    const ops = {};
    for (const op of spec.ops) ops[op.op] = { does: shortDoc(op.doc), fields: asFields(op.fields), returns: asFields(op.returns) };
    specs[spec.name ?? f.replace(/\.py$/, "")] = { does: spec.doc ?? "", ops };
  }
  return { specs, errors };
}
