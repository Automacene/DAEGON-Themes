// Load one theme for the tests: its manifest, every file it has, the CSS of each atom and component (read once),
// which component owns each class, and which tokens the atoms define. Raw Node.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import * as yamlIo from "../../tools/yaml_io.mjs";
import { read } from "./css.mjs";

export const LEVELS = ["molecules", "organisms"];

function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

export function loadTheme(repo, name, root = join(repo, name)) {   // root: the theme's folder (default: the repo's top)
  if (!existsSync(join(root, "theme.yaml"))) throw new Error(`TS_E1 no theme ${name}: ${root}/theme.yaml is missing`);
  const manifest = yamlIo.read(join(root, "theme.yaml"));
  const files = walk(root).map((f) => relative(root, f));
  const css = new Map();   // relative path -> parsed CSS
  const text = new Map();
  for (const f of files.filter((f) => f.endsWith(".css") && !f.startsWith("mockup/"))) {
    const t = readFileSync(join(root, f), "utf8");
    text.set(f, t); css.set(f, read(t));
  }
  // components: name -> { level, style, script, uses }
  const components = new Map();
  for (const level of LEVELS) for (const [n, spec] of Object.entries(manifest[level] || {}))
    components.set(n, { name: n, level, style: spec.style, script: spec.script, uses: spec.uses || [] });
  const byFile = new Map([...components.values()].filter((c) => c.style).map((c) => [c.style, c]));
  // owner of each class: the component whose file has a rule about that class alone (one compound, starting with it:
  // `.row {`, `.row.is-selected {`, `.row:hover {`). A rule that reaches into another element (`.a .b`, `.a > .b`)
  // arranges, it does not own. Shared states (is-selected, is-on...) belong to nobody.
  const owners = new Map();   // class -> Set of component names
  for (const c of components.values()) {
    const parsed = css.get(c.style);
    if (!parsed) continue;
    for (const r of parsed.rules) for (const part of r.selector.split(",").map((p) => p.trim())) {
      if (/[\s>+~]/.test(part.replace(/\([^)]*\)/g, ""))) continue;   // reaches into another element
      const m = part.match(/^\.([a-zA-Z][\w-]*)/);
      if (!m || m[1].startsWith("is-")) continue;
      if (!owners.has(m[1])) owners.set(m[1], new Set());
      owners.get(m[1]).add(c.name);
    }
  }
  // tokens the atoms define: name -> [{ file, line, value, at }]
  const tokens = new Map();
  for (const [f, parsed] of css) if (f.startsWith("atoms/")) for (const r of parsed.rules) {
    if (r.selector !== ":root") continue;
    for (const [p, v, line] of r.decls) if (p.startsWith("--")) {
      if (!tokens.has(p)) tokens.set(p, []);
      tokens.get(p).push({ file: f, line, value: v, at: r.at });
    }
  }
  const slots = manifest.templates && manifest.default_template && manifest.templates[manifest.default_template]
    ? manifest.templates[manifest.default_template] : null;
  return { repo, root, name, manifest, files, css, text, components, byFile, owners, tokens, template: slots };
}
