// Score: how close the backend-only blueprint comes to a known UI (an answer key). Reads only.
//   node build/check/score.mjs [answer key]     default: check/answer_keys/daegon_control_original.yaml
// Writes check/output/score.md. The answer key is TEST ONLY: a miss is fixed in the blueprint rules, never by placing
// a screen by hand (The designer, 2026-12-10: new backends come with no reference UI).
// For each view in the key: is there a list of those things at the top (or the named screen), can you open one item,
// and are the buttons where the key has them (on each row, or on the list)? Plus the count that should be zero:
// fields on a screen outside a form.
import { mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as yamlIo from "../../tools/yaml_io.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const BLUEPRINT = join(dirname(HERE), "blueprint", "output", "daegon_control.blueprint.yaml");
const OUT = join(HERE, "output", "score.md");

function byPath(node, out) {
  if (node.path !== undefined && node.path !== null && !node.gap && !out.has(node.path)) out.set(node.path, node);
  for (const c of [...(node.children || []), ...(node.item ? [node.item] : [])]) if (!c.gap) byPath(c, out);
  return out;
}

const labels = (node) => new Set((node.actions || []).map((a) => a.label));

function scoreView(v, screens) {
  if ("screen" in v) return [["screen " + v.screen, screens.has(v.screen)]];
  const lst = screens.get(v.list_of);
  const checks = [[`a list of ${v.list_of}`, Boolean(lst && lst.screen === "list")]];
  if (v.detail) checks.push(["open one to see it", Boolean(lst && (lst.item || (lst.items && lst.items.length)))]);
  for (const b of v.list_buttons || []) checks.push([`'${b}' on the list`, Boolean(lst && labels(lst).has(b))]);
  for (const b of v.row_buttons || []) checks.push([`'${b}' on each item`, Boolean(lst && lst.item && labels(lst.item).has(b))]);
  return checks;
}

function main() {
  const keyFile = process.argv[2] || join(HERE, "answer_keys", "daegon_control_original.yaml");
  const key = yamlIo.read(keyFile);
  const screens = byPath(yamlIo.read(BLUEPRINT).tree, new Map());
  const rows = [];
  let hit = 0, total = 0;
  for (const v of key.views) for (const [what, ok] of scoreView(v, screens)) {
    total++; hit += ok ? 1 : 0;
    rows.push(`| ${v.tab} / ${v.view} | ${what} | ${ok ? "yes" : "MISSED"} |`);
  }
  const loose = [...screens.values()].filter((s) => s.inputs && s.inputs.length).length;
  const pct = Math.round((100 * hit) / total);
  const lines = [`# Score against ${basename(keyFile)}`, "", `Source of the key: ${key.source} (test only).`, "",
    `**${hit} of ${total}** checks met (${pct}%). Fields on a screen outside a form: ${loose}.`, "",
    "| key view | what it offers | blueprint |", "|---|---|---|", ...rows, ""];
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, lines.join("\n"));
  console.log(`score: ${hit} of ${total} (${pct}%); fields outside forms: ${loose}. Report: ${OUT}`);
  return 0;
}

process.exitCode = main();
