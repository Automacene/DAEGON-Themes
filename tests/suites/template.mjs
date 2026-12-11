// Templates only place: the layout says where each region sits, never how a component looks. Its openings
// (data-slot) and slots.yaml agree, and its markup carries no script, inline style or handler.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import * as yamlIo from "../../tools/yaml_io.mjs";
import { classesIn } from "../lib/css.mjs";
export const name = "template";

// what a template may set on a component's class: where its box sits and how much room it gets (its margins, size,
// and its place in the layout's grid or row). Never how it looks or how it arranges its own insides (colour, font,
// border, display, its own columns, gaps or padding): that is the component's, as a variant it owns.
export const PLACEMENT = /^(margin|margin-.*|width|min-width|max-width|height|min-height|max-height|order|align-self|justify-self|place-self|grid-area|grid-column|grid-column-.*|grid-row|grid-row-.*|flex|flex-grow|flex-shrink|flex-basis|position|inset|top|right|bottom|left|z-index)$/;

export function cases(t) {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  for (const [tname, tpl] of Object.entries(t.manifest.templates || {})) {
    const dir = tpl.slots.split("/").slice(0, -1).join("/");
    const htmlFile = `${dir}/layout.html`, cssFile = `${dir}/layout.css`;
    const html = t.files.includes(htmlFile) ? readFileSync(join(t.root, htmlFile), "utf8") : "";
    const declared = t.files.includes(tpl.slots) ? (yamlIo.read(join(t.root, tpl.slots)).slots || []) : [];
    const inHtml = [...html.matchAll(/data-slot="([^"]+)"/g)].map((m) => m[1]);
    out.push({ id: `template.${tname}.files`, about: `template ${tname} has layout.html, layout.css and slots.yaml`, check: () => {
      const missing = [htmlFile, cssFile, tpl.slots].filter((f) => !t.files.includes(f));
      return missing.length ? fail(dir, 1, `template ${tname} is missing ${missing.join(", ")}`, "a template is those three files") : null;
    } });
    for (const s of declared) out.push({ id: `template.${tname}.slot.${s.id}`, about: `slot ${s.id} is in the layout`, check: () =>
      inHtml.includes(s.id) || s.optional ? null : fail(htmlFile, 1, `slots.yaml declares '${s.id}' but layout.html has no data-slot="${s.id}"`, "add the opening to layout.html, or mark the slot optional") });
    for (const id of inHtml) out.push({ id: `template.${tname}.declared.${id}`, about: `opening ${id} is declared`, check: () =>
      declared.some((s) => s.id === id) ? null : fail(htmlFile, 1, `layout.html has data-slot="${id}", which slots.yaml does not declare`, "declare it in slots.yaml (what it accepts and what it is for)") });
    out.push({ id: `template.${tname}.markup_clean`, about: `layout.html has no script, style or handler`, check: () => {
      const markup = html.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, " "));   // a comment may talk about it
      const m = markup.match(/<script|<style|\sstyle="|\son[a-z]+="/i);
      return m ? fail(htmlFile, markup.slice(0, m.index).split("\n").length, `layout.html contains '${m[0].trim()}': a template is markup only`, "move looks into the components and behaviour into the builder") : null;
    } });
    const parsed = t.css.get(cssFile);
    for (const r of parsed ? parsed.rules : []) {
      const comps = classesIn(r.selector).map((k) => k.name).filter((n) => t.owners.has(n));
      if (!comps.length) continue;
      for (const [prop, , line] of r.decls) out.push({ id: `template.${tname}.places_only.${line}:${prop}`, about: `layout.css only places ${comps.join(", ")}`, check: () =>
        PLACEMENT.test(prop) ? null : fail(cssFile, line, `layout.css sets '${prop}' on .${comps[0]} (owned by ${[...t.owners.get(comps[0])][0]}): a template only places components`,
          `give ${[...t.owners.get(comps[0])][0]} a variant for this place (a class it owns), and let the layout only choose where it goes`) });
    }
  }
  return out;
}
