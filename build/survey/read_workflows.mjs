// Read DAEGON workflow files (.daegon) into plain objects. Reads only.
// A workflow file has blocks: services, transforms, inputs, steps, output. This pulls out:
//   inputs   name, type, default (if any)
//   outputs  name, type, and which step and field the value comes from
//   steps    step id, and what it calls (a service alias and operation, or a transform)
//   services alias -> service name (local/notes_core -> notes_core)
// Errors are returned per file as SV_E2 (cannot read) or SV_E3 (not a workflow file), never thrown.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const HEAD = /^\s*workflow\s+(\w+)\s*\{/m;
const BLOCK = /^\s*(services|transforms|inputs|steps|output)\s*\{/gm;
const INPUT = /^\s*(\w+)\s*:\s*([\w[\]]+)\s*(?:=\s*(.+?))?\s*$/;
const OUTPUT = /^\s*(\w+)\s*:\s*([\w[\]]+)\s*=\s*(.+?)\s*$/;
const SERVICE = /^\s*(\w+)\s*:\s*(?:local|daegon)\/(\w+)/;
const TRANSFORM = /^\s*(\w+)\s*:\s*"([^"]+)"/;
const STEP = /(\w+)\s*:\s*call\s+(\w+)\.(\w+)\s+with/g;
const FROM_STEP = /step::(\w+)\.result(?:\.result)?\.(\w+)/;

// the text between the brace that ends at `start` and its matching closing brace
function blockBody(text, start) {
  let depth = 1, i = start;
  while (i < text.length && depth) {
    if (text[i] === "{") depth++;
    else if (text[i] === "}") depth--;
    i++;
  }
  return text.slice(start, i - 1);
}

const lines = (s) => (s || "").split(/\r?\n/);

export function parse(path) {
  let text;
  try { text = readFileSync(path, "utf8"); } catch (e) { return { file: path, error: `SV_E2 cannot read: ${e.message}` }; }
  const head = HEAD.exec(text);
  if (!head) return { file: path, error: "SV_E3 no 'workflow <name> {' line" };
  const body = blockBody(text, head.index + head[0].length);
  const blocks = {};
  for (const m of body.matchAll(BLOCK)) if (!(m[1] in blocks) || true) blocks[m[1]] = blockBody(body, m.index + m[0].length);
  const wf = { name: head[1], file: path, services: {}, transforms: {}, inputs: [], steps: {}, outputs: [] };
  for (const line of lines(blocks.services)) { const m = SERVICE.exec(line); if (m) wf.services[m[1]] = m[2]; }
  for (const line of lines(blocks.transforms)) { const m = TRANSFORM.exec(line); if (m) wf.transforms[m[1]] = m[2]; }
  for (const line of lines(blocks.inputs)) {
    const m = INPUT.exec(line);
    if (m) wf.inputs.push({ name: m[1], type: m[2], default: m[3] !== undefined ? m[3].replace(/^"+|"+$/g, "") : null, required: m[3] === undefined });
  }
  for (const m of (blocks.steps || "").matchAll(STEP)) {
    const [, id, alias, op] = m;
    wf.steps[id] = alias === "transforms" ? { kind: "transform", transform: wf.transforms[op] ?? op }
      : { kind: "service", service: wf.services[alias] ?? alias, op };
  }
  for (const line of lines(blocks.output)) {
    const m = OUTPUT.exec(line);
    if (m) {
      const src = FROM_STEP.exec(m[3]);
      wf.outputs.push({ name: m[1], type: m[2], step: src ? src[1] : null, field: src ? src[2] : null });
    }
  }
  return wf;
}

export function readAll(folder) {
  return readdirSync(folder).filter((f) => f.endsWith(".daegon")).sort().map((f) => parse(join(folder, f)));
}
