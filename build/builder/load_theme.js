// Builder, part 1: load a theme folder and put it on the page. The theme's folders are its atomic levels:
//   theme.yaml             manifest: which files, the controls, marks, danger, navigation, what it provides
//   atoms/main.css         the atoms = the tokens: imports colors, typography, spacing, sizes, durations, easings, animations
//   molecules/, organisms/ one piece per file: its CSS, and TypeScript where it builds an element (built into
//                          generated/<same path>.js by build_components.mjs)
//   templates/<name>/      layout.html (openings marked data-slot), layout.css, slots.yaml (what each slot accepts)
// The template markup is cleaned before use: scripts, frames, inline handlers and inline styles are removed.
// YAML is read here with the `yaml` package (its browser build, mapped by the page's import map), so the builder
// needs no server of its own: the same code runs in a browser tab or a Tauri window.
// Errors: BL_E1 file missing, BL_E2 not valid YAML, BL_E5 a piece's generated JavaScript is missing or broken.
import YAML from "yaml";

async function getText(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`BL_E1 ${url}: ${r.status}`);
  return r.text();
}

// a .yaml file, read as YAML 1.1 (the same reading the Node tools use)
export async function getYaml(url) {
  const text = await getText(url);
  try { return YAML.parse(text, { version: "1.1" }); } catch (e) { throw new Error(`BL_E2 ${url}: not YAML: ${e.message}`); }
}

function addStyle(href) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.append(link);
  return new Promise((ok) => { link.onload = ok; link.onerror = ok; });
}

function clean(markup) {
  const tpl = document.createElement("template");
  tpl.innerHTML = markup;
  tpl.content.querySelectorAll("script, iframe, object, embed, link, style").forEach((n) => n.remove());
  tpl.content.querySelectorAll("*").forEach((n) => {
    [...n.attributes].forEach((a) => { if (a.name.startsWith("on") || a.name === "style") n.removeAttribute(a.name); });
  });
  return tpl.content;
}

const pieces = (group) => Object.entries(group || {}).filter(([k]) => !k.startsWith("_"));

export const FORMATS = [2];   // the theme formats this builder reads (format 2: atoms by kind, molecules, organisms, uses)

export async function loadTheme(root, templateName) {
  const base = root.replace(/\/$/, "") + "/";
  const theme = await getYaml(base + "theme.yaml");
  if (!FORMATS.includes(theme.format)) throw new Error(`BL_E6 ${base}theme.yaml is format ${theme.format}; this builder reads format ${FORMATS.join(" or ")}`);
  const template = theme.templates[templateName || theme.default_template];
  const all = [...pieces(theme.molecules), ...pieces(theme.organisms)];   // molecules first, then organisms
  // atoms first, then molecules, organisms and the template: the order the levels build on each other
  await addStyle(base + theme.atoms);
  for (const [, p] of all) await addStyle(base + p.style);
  await addStyle(base + template.style);
  theme.loaded = {};
  for (const [name, p] of all.filter(([, p]) => p.script)) {
    const built = base + "generated/" + p.script.replace(/\.ts$/, ".js");
    const mod = await import(built).catch((e) => { throw new Error(`BL_E5 ${built}: ${e.message} (run build_components.mjs)`); });
    if (typeof mod[name] !== "function") throw new Error(`BL_E5 ${built} has no ${name}()`);
    theme.loaded[name] = mod[name];
  }
  const slots = await getYaml(base + template.slots);
  const content = clean(await getText(base + template.markup));
  return { theme, slots, content };
}
