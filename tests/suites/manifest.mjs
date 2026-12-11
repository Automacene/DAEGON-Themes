// theme.yaml and the files agree: every component file is listed and exists, every required piece the theme says it
// provides points at something real, and nothing in the theme points outside its own folder.
import { readFileSync } from "node:fs";
import { join, normalize } from "node:path";
import * as yamlIo from "../../tools/yaml_io.mjs";
import { FORMATS } from "../../build/builder/load_theme.js";
export const name = "manifest";

export function cases(t) {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const m = t.manifest;
  const listed = new Set([...t.components.values()].flatMap((c) => [c.style, c.script]).filter(Boolean));
  for (const k of ["format", "name", "title", "version", "atoms", "templates", "default_template", "provides", "controls", "marks"])
    out.push({ id: `manifest.has.${k}`, about: `theme.yaml has '${k}'`, check: () => m[k] !== undefined ? null : fail("theme.yaml", 1, `theme.yaml has no '${k}'`, `add '${k}' (see daegon_terminal/theme.yaml for its shape)`) });
  // the theme format the builder reads (build/builder/load_theme.js FORMATS): a theme of another format would load wrong
  out.push({ id: "manifest.format_supported", about: `theme.yaml's format is one the builder reads (${FORMATS.join(", ")})`, check: () => FORMATS.includes(m.format) ? null
    : fail("theme.yaml", 1, `theme.yaml says format ${JSON.stringify(m.format)}, the builder reads format ${FORMATS.join(" or ")}`, "move the theme to the current format (reference/theme-format.md)") });
  out.push({ id: "manifest.name_is_folder", about: "theme.yaml's name is the folder's name", check: () => m.name === t.name ? null : fail("theme.yaml", 1, `theme.yaml says name '${m.name}' but the folder is '${t.name}'`, "make them the same") });
  for (const f of t.files.filter((f) => /^(molecules|organisms)\/.+\.(css|ts)$/.test(f)))
    out.push({ id: `manifest.listed.${f}`, about: `${f} is listed in theme.yaml`, check: () => listed.has(f) ? null : fail(f, 1, `${f} is not listed in theme.yaml, so nothing loads it`, "add it under its component in theme.yaml (style: or script:)") });
  for (const c of t.components.values()) for (const p of [c.style, c.script].filter(Boolean))
    out.push({ id: `manifest.exists.${p}`, about: `${p} exists`, check: () => t.files.includes(p) ? null : fail("theme.yaml", 1, `theme.yaml names ${p}, which does not exist`, "create it or fix the path") });
  for (const c of t.components.values()) if (c.script) {
    const built = `generated/${c.script.replace(/\.ts$/, ".js")}`;
    out.push({ id: `manifest.built.${c.name}`, about: `${c.name}'s TypeScript is built`, check: () => t.files.includes(built) ? null : fail(c.script, 1, `${c.script} has no built ${built}`, "run npm run components") });
  }
  // the list of required pieces (build/check/required_components.yaml): if it cannot be read, that is ONE failing case,
  // not a silent pass of every provides_required case below
  let required = [], requiredWhy = null;
  try { required = yamlIo.read(join(t.repo, "build", "check", "required_components.yaml")).components.map((x) => x.id); }
  catch (e) { requiredWhy = String(e.message).split("\n")[0]; }
  out.push({ id: "manifest.required_list", about: "the required list (build/check/required_components.yaml) can be read", check: () => requiredWhy || !required.length
    ? fail("build/check/required_components.yaml", 1, `the list of required pieces cannot be read${requiredWhy ? `: ${requiredWhy}` : " (it is empty)"}, so 'provides' cannot be checked against it`, "fix that file (components: a list of { id: ... })") : null });
  for (const [piece, where] of Object.entries(m.provides || {})) {
    out.push({ id: `manifest.provides_required.${piece}`, about: `'${piece}' is a required piece`, check: () =>
      !required.length || required.includes(piece) ? null :   fail("theme.yaml", 1, `provides lists '${piece}', which is not a required piece`, "use an id from build/check/required_components.yaml") });
    out.push({ id: `manifest.provides_real.${piece}`, about: `'${piece}' points at something real`, check: () => {
      const target = String(where).split(/[\s(+]/)[0];
      const ok = /^(marks|danger|navigation|controls)\./.test(target) || target.startsWith("danger.") ||
        t.components.has(target.split("/").pop()) || t.files.some((f) => f.startsWith(target + "/"));
      return ok ? null : fail("theme.yaml", 1, `provides '${piece}: ${where}' points at ${target}, which the theme does not have`, "point it at a component, a template, or a theme setting (marks., danger.)");
    } });
  }
  // the components sheet (mockup/pieces/) shows every component, so it loads every component file
  const sheet = "mockup/pieces/index.html";
  if (t.files.includes(sheet)) {
    const html = readFileSync(join(t.root, sheet), "utf8");
    for (const c of t.components.values()) if (c.style) out.push({ id: `manifest.sheet_loads.${c.style}`, about: `the components sheet loads ${c.style}`, check: () =>
      html.includes(`../../${c.style}`) ? null : fail(sheet, 1, `the components sheet does not load ${c.style}, so ${c.name} looks different there than in the app`, `add <link rel="stylesheet" href="../../${c.style}"> to ${sheet}`) });
  }
  for (const f of t.files.filter((f) => /\.(css|html|yaml|ts|js)$/.test(f) && !f.startsWith("generated/"))) {
    const text = readFileSync(join(t.root, f), "utf8");
    for (const ref of text.matchAll(/(?:url\(|href=|src=|from\s)["']?(\.\.?\/[^"')\s]+)/g)) {
      const resolved = normalize(join(f, "..", ref[1]));
      out.push({ id: `manifest.inside.${f}:${ref[1]}`, about: `${f} points inside the theme (${ref[1]})`, check: () =>
        resolved.startsWith("..") ? fail(f, text.slice(0, ref.index).split("\n").length, `${f} points outside its theme folder (${ref[1]})`, "a theme is self-contained: copy what it needs into its own folder") : null });
    }
  }
  return out;
}
