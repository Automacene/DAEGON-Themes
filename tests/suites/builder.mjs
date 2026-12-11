// The builder draws only with the theme's components: every class it puts on an element belongs to a component of the
// theme (or is a shared state such as is-selected, or one of the template's own regions), so nothing on screen is
// unstyled or styled on the spot; and every slot the builder fills exists in the theme's template.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import * as yamlIo from "../../tools/yaml_io.mjs";
export const name = "builder";

// the builder's files that draw or move things: all of build/builder/*.js and *.html are scanned, and these must be
// there (a missing one is a failing case, never a silent pass)
export const BUILDER_FILES = ["draw.js", "navigate.js", "live.js", "load_theme.js", "from_blueprint.js", "index.html"];
const SLOTS_USED = ["head.title", "head.status", "path", "view", "reply", "keys"];

const lineOf = (text, idx) => text.slice(0, idx).split("\n").length;
// the text of a call's arguments, split at the commas that are not inside brackets or text: [arg, arg, ...]
function callArgs(text, open) {
  const args = [];
  let depth = 0, cur = "", q = null;
  for (let i = open + 1; i < text.length; i++) {
    const ch = text[i];
    if (q) { cur += ch; if (ch === "\\") cur += text[++i] ?? ""; else if (ch === q) q = null; continue; }
    if (ch === '"' || ch === "'" || ch === "`") { q = ch; cur += ch; continue; }
    if ("([{".includes(ch)) depth++;
    if (")]}".includes(ch)) { if (!depth) { args.push(cur); return args; } depth--; }
    if (ch === "," && !depth) { args.push(cur); cur = ""; continue; }
    cur += ch;
  }
  return args;
}
const literals = (s) => [...s.matchAll(/"([^"\n]*)"|'([^'\n]*)'|`([^`$\n]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3]);
// every class name a builder file writes: el(tag, CLASS...), className = "...", classList.add/toggle/remove/contains("..."),
// setAttribute("class", "..."), class="..." in markup or a template string, and the .names inside querySelector(All)("...")
export function classesWritten(text) {
  const found = [], add = (s, idx) => s.split(/\s+/).filter((c) => /^[a-z][\w-]*$/.test(c)).forEach((c) => found.push([c, lineOf(text, idx)]));
  for (const m of text.matchAll(/\bel\(/g)) { const a = callArgs(text, m.index + m[0].length - 1)[1]; if (a) for (const l of literals(a)) add(l, m.index); }
  for (const m of text.matchAll(/classList\.(?:add|toggle|remove|contains|replace)\(\s*((?:"[^"]*"|'[^']*'|`[^`$]*`)(?:\s*,\s*(?:"[^"]*"|'[^']*'))*)/g)) for (const l of literals(m[1].split(/,\s*(?=[^"'`]*$)/)[0])) add(l, m.index);
  for (const m of text.matchAll(/\bclassName\s*=\s*(?:"([^"]*)"|'([^']*)'|`([^`$]*)`)/g)) add(m[1] ?? m[2] ?? m[3], m.index);
  for (const m of text.matchAll(/setAttribute\(\s*["']class["']\s*,\s*(?:"([^"]*)"|'([^']*)')/g)) add(m[1] ?? m[2], m.index);
  for (const m of text.matchAll(/\bclass\s*=\s*\\?"([^"\\]*)\\?"/g)) add(m[1], m.index);
  for (const m of text.matchAll(/querySelector(?:All)?\(\s*(["'`])((?:(?!\1).)*)\1/g)) for (const c of m[2].replace(/\$\{[^}]*\}|\[[^\]]*\]/g, "").matchAll(/\.([a-z][\w-]*)/g)) add(c[1], m.index);
  return found;
}

export function cases(t) {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const tpl = t.manifest.templates && t.manifest.templates[t.manifest.default_template];
  const tplDir = tpl ? tpl.slots.split("/").slice(0, -1).join("/") : "";
  const tplClasses = new Set();
  for (const [f, parsed] of t.css) if (f.startsWith(tplDir + "/")) for (const r of parsed.rules) for (const m of r.selector.matchAll(/\.([\w-]+)/g)) tplClasses.add(m[1]);
  // the builder's own marks (missing.css styles them: the mark for a missing component, the test panel's fix line)
  const own = new Set();
  try { for (const m of readFileSync(join(t.repo, "build/builder/missing.css"), "utf8").matchAll(/\.([a-z][\w-]*)/g)) own.add(m[1]); } catch { /* reported below */ }
  const known = (c) => c.startsWith("is-") || t.owners.has(c) || tplClasses.has(c) || own.has(c);
  let listed = [];
  try { listed = readdirSync(join(t.repo, "build/builder")).filter((f) => /\.(js|html)$/.test(f)); } catch { /* every required file then fails below */ }
  for (const f of [...new Set([...BUILDER_FILES, ...listed])]) {
    const rel = `build/builder/${f}`;
    let text = null;
    try { text = readFileSync(join(t.repo, rel), "utf8"); } catch { /* reported as a failing case */ }
    if (text === null) { out.push({ id: `builder.file.${f}`, about: `${rel} exists to be checked`, check: () => fail(rel, 1, `${rel} is missing, so what the builder draws there cannot be checked`, "restore the file, or remove it from BUILDER_FILES in tests/suites/builder.mjs if the builder no longer has it") }); continue; }
    const found = new Map();
    for (const [c, line] of classesWritten(text)) if (!found.has(c)) found.set(c, line);
    for (const [cls, line] of found) out.push({ id: `builder.class.${f}.${cls}`, about: `the builder's '.${cls}' belongs to a component`, check: () =>
      known(cls) ? null : fail(rel, line, `the builder draws class '.${cls}', which no component of ${t.name} styles`, `make the component that owns '.${cls}' (molecules/ or organisms/), or draw with a class a component already owns`) });
  }
  const slots = tpl ? (yamlIo.read(join(t.root, tpl.slots)).slots || []).map((s) => s.id) : [];
  for (const s of SLOTS_USED) out.push({ id: `builder.slot.${s}`, about: `the template has the slot '${s}' the builder fills`, check: () =>
    slots.includes(s) ? null : fail(tpl ? `${t.name}/${tpl.slots}` : `${t.name}/theme.yaml`, 1, `the builder fills '${s}', which the template does not have`, "add the opening to the template's layout.html and slots.yaml") });
  return out;
}
