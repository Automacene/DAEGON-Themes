// The builder draws only with the theme's components: every class it puts on an element belongs to a component of the
// theme (or is a shared state such as is-selected, or one of the template's own regions), so nothing on screen is
// unstyled or styled on the spot; and every slot the builder fills exists in the theme's template.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as yamlIo from "../../tools/yaml_io.mjs";
export const name = "builder";

const BUILDER = ["draw.js", "navigate.js"];
const OWN = new Set(["is-missing"]);   // the builder's own mark for a missing component (missing.css)
const SLOTS_USED = ["head.title", "head.status", "path", "view", "reply", "keys"];

export function cases(t) {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const tpl = t.manifest.templates && t.manifest.templates[t.manifest.default_template];
  const tplDir = tpl ? tpl.slots.split("/").slice(0, -1).join("/") : "";
  const tplClasses = new Set();
  for (const [f, parsed] of t.css) if (f.startsWith(tplDir + "/")) for (const r of parsed.rules) for (const m of r.selector.matchAll(/\.([\w-]+)/g)) tplClasses.add(m[1]);
  const known = (c) => c.startsWith("is-") || t.owners.has(c) || tplClasses.has(c) || OWN.has(c) || /^t-/.test(c) && t.owners.has(c);
  for (const f of BUILDER) {
    const rel = `build/builder/${f}`;
    let text = "";
    try { text = readFileSync(join(t.repo, rel), "utf8"); } catch { continue; }
    // class names the builder writes: el(tag, "a b"), className = "...", classList.add/toggle("...")
    const found = new Map();
    const add = (s, idx) => s.split(/\s+/).filter((c) => /^[a-z][\w-]*$/.test(c)).forEach((c) => { if (!found.has(c)) found.set(c, text.slice(0, idx).split("\n").length); });
    for (const m of text.matchAll(/\bel\(\s*"[a-z0-9]+"\s*,\s*"([^"]*)"/g)) add(m[1], m.index);
    for (const m of text.matchAll(/classList\.(?:add|toggle|remove)\(\s*"([^"]+)"/g)) add(m[1], m.index);
    for (const m of text.matchAll(/"(row|field|more|btn|caret|says|facts|menu|fields|actions|multi|multi-line|multi-key|toggle|toggle-side|opens|field-line|field-value|field-input|field-kind|field-default|req|row-meta|row-gap|fact-label|fact-value|value-list|path-part|path-sep|mark|hint|key)(?: [^"]*)?"/g)) add(m[1], m.index);
    for (const [cls, line] of found) out.push({ id: `builder.class.${f}.${cls}`, about: `the builder's '.${cls}' belongs to a component`, check: () =>
      known(cls) ? null : fail(rel, line, `the builder draws class '.${cls}', which no component of ${t.name} styles`, `make the component that owns '.${cls}' (molecules/ or organisms/), or draw with a class a component already owns`) });
  }
  const slots = tpl ? (yamlIo.read(join(t.root, tpl.slots)).slots || []).map((s) => s.id) : [];
  for (const s of SLOTS_USED) out.push({ id: `builder.slot.${s}`, about: `the template has the slot '${s}' the builder fills`, check: () =>
    slots.includes(s) ? null : fail(tpl ? `${t.name}/${tpl.slots}` : `${t.name}/theme.yaml`, 1, `the builder fills '${s}', which the template does not have`, "add the opening to the template's layout.html and slots.yaml") });
  return out;
}
