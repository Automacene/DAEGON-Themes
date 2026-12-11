// Check: is everything in the app actually in the blueprint, connected properly, and drawable by the theme?
//   node build/check/check.mjs [--theme daegon_terminal]
// The plug list (Survey) is the checklist (The designer, 2026-12-10). Reads only:
//   build/survey/output/daegon_plugs.yaml     the checklist: every action, input and readout in the app
//   build/blueprint/output/...blueprint.yaml  the app as built (blueprint_version 3): screens and their entries
//   <theme>/theme.yaml + its template's slots         default daegon_terminal
// Writes check/output/report.md and check/output/to_build.yaml (the pieces the theme still has to make, with where
// each is needed: send it to the agent, it builds them, then rebuild and check again). Exit code 1 when something failed.
// Checks, each PASS or FAIL with the ids involved:
//   placed      every command sits once at each tree path it declares, or has moved to all commands (organize.mjs)
//               and then sits exactly once there; every workflow's Run once; every input and readout on an entry of
//               its own command
//   known       every plug id the blueprint names exists in the checklist
//   wired       every input on an entry feeds that entry's command; every readout follows it
//   tree        one home per screen, no screen inside itself, no line that leaves its chain (no jumps or links)
//   picks       nothing is typed that a pick fills: no form field named like a param on the way down; a read never
//               has a form; no screen shows a field outside the form behind a button. Inside all commands nothing is
//               filled by a pick, so every field there is typed
//   template    the theme's template has a slot that draws every kind of screen the blueprint has
//   panels      information beside the work: when the blueprint names a `detail` read (a list's item in focus, an
//               item's own facts), the template has a `detail` slot to show it in; without one the facts would crowd
//               the center, so the slot goes on the to-build list
//   components  the theme provides every required piece (check/required_components.yaml) that the app needs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { isCommand } from "../blueprint/organize.mjs";
import * as yamlIo from "../../tools/yaml_io.mjs";
import * as rb from "./read_blueprint.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const TOOLS = dirname(HERE), REPO = dirname(TOOLS);   // the theme folders sit at the repo's top
const PLUGS = join(TOOLS, "survey", "output", "daegon_plugs.yaml");
const BLUEPRINT = join(TOOLS, "blueprint", "output", "daegon_control.blueprint.yaml");
const OUT = join(HERE, "output", "report.md");
const TO_BUILD = join(HERE, "output", "to_build.yaml");
const REQUIRED = join(HERE, "required_components.yaml");
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// the params written in a tree path: services/{names[]}:deploy -> {names}
const params = (path) => new Set(String(path).split(":")[0].split("/").filter((s) => s.startsWith("{"))
  .map((s) => s.replace(/^\{+|\}+$/g, "").replaceAll("[]", "").replaceAll("*", "")));

const isSet = (v) => !(v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)
  || (typeof v === "object" && !Array.isArray(v) && !Object.keys(v).length));

function main() {
  const argv = process.argv.slice(2);
  const theme_name = argv.includes("--theme") ? argv[argv.indexOf("--theme") + 1] : "daegon_terminal";
  const plugs = new Map(yamlIo.read(PLUGS).plugs.map((p) => [p.id, p]));
  const bp = yamlIo.read(BLUEPRINT);
  const themeDir = join(REPO, theme_name);
  const theme = yamlIo.read(join(themeDir, "theme.yaml"));
  const template = theme.templates[theme.default_template];
  const slots = yamlIo.read(join(themeDir, template.slots)).slots;

  const atPlaced = new Map(), runPlaced = new Map(), ioPlaced = new Set();
  const tree = [], miswired = [], typed = [], unknown = new Set(), kinds = new Map(), homes = new Set();
  const need = new Map([["always", 1]]), where = new Map();   // requirement key -> first screens that need it
  const add = (m, k, n = 1) => m.set(k, (m.get(k) || 0) + n);
  const note = (key, names, n = 1) => {
    add(need, key, n);
    if (!where.has(key)) where.set(key, []);
    if (where.get(key).length < 5) where.get(key).push(names.join(" / "));
  };

  const cmdPlaced = new Map();   // command -> times in all commands
  const hasCommands = JSON.stringify(bp.tree).includes('"all_commands":true');
  rb.walk(bp.tree, [], (node, path, own) => {
    const names = [...path.map((n) => n.label), node.label];
    if (homes.has(node)) tree.push(`two homes: ${node.label}`);
    homes.add(node);
    if (node.jump || node.link) tree.push(`leaves the chain: ${names.join(" / ")} leads somewhere else`);
    if (node.inputs && node.inputs.length) typed.push(`${names.join(" / ")}: fields on the screen itself, not behind a button`);
    add(kinds, node.screen || "menu");
    if (node.screen === "list") note("blueprint:list", names);
    // all commands (the blueprint's one place to run anything by hand): nothing is picked there, every name is typed
    const inCommands = [...path, node].some((n) => n.all_commands);
    const onTheWay = inCommands ? new Set() : new Set([...path, node].flatMap((n) => n.fills_from_pick || []));
    for (const [kind, e] of own) {
      const plugId = e.action ?? e.read;
      if (!plugs.has(plugId)) { unknown.add(plugId); continue; }
      if (inCommands) add(cmdPlaced, plugId);
      else if (e.at) add(atPlaced, `${plugId}\u0000${e.at}`); else add(runPlaced, plugId);
      if (kind === "read" && ((e.form || []).length || (e.more || []).length)) typed.push(`${names.join(" / ")}: the read ${plugId} has a form`);
      if ((e.form || []).length || (e.more || []).length) note("blueprint:form", names);
      if ((e.more || []).length) note("blueprint:more", names);
      if (e.picks && Object.keys(e.picks).length) note("blueprint:pick", names, Object.keys(e.picks).length);
      const typedHere = new Set(e.typed || []);   // typed: nothing lists them
      const fillNames = new Set([...onTheWay, ...(inCommands ? [] : params(e.at || ""))].filter((p) => !typedHere.has(p)));
      for (const [group, ids] of Object.entries(rb.inputsOf(e))) {
        for (const i of ids) {
          ioPlaced.add(i);
          const q = plugs.get(i);
          if (!q) unknown.add(i);
          else if (q.feeds !== plugId) miswired.push(`${i} is on ${plugId} but feeds ${q.feeds}`);
          else if ((group === "form" || group === "more") && fillNames.has(i.split(".input.")[1]) && !(i in (e.picks || {})))
            typed.push(`${names.join(" / ")}: ${i} is typed but the pick fills it`);
        }
      }
      for (const r of e.shows || []) {
        ioPlaced.add(r);
        if (!plugs.has(r)) unknown.add(r);
        else if (plugs.get(r).after !== plugId) miswired.push(`${r} is on ${plugId} but follows ${plugs.get(r).after}`);
      }
    }
  });

  const placedProblems = [];
  for (const p of plugs.values()) {
    if (p.plug === "action") {
      for (const at of p.at || []) {
        const n = atPlaced.get(`${p.id}\u0000${at.path}`) || 0;
        // a command that changes something may leave its screen for all commands (organize.mjs); a read never does
        const mayLeave = cmdPlaced.has(p.id);
        if (n > 1 || (n === 0 && !mayLeave)) placedProblems.push(`${p.id} at ${at.path}: placed ${n} times`);
      }
      if ((p.at || []).length && isCommand(p) && hasCommands && (cmdPlaced.get(p.id) || 0) !== 1)
        placedProblems.push(`${p.id}: in all commands ${cmdPlaced.get(p.id) || 0} times (once)`);
      if (!(p.at || []).length && (runPlaced.get(p.id) || 0) !== 1) placedProblems.push(`${p.id}: placed ${runPlaced.get(p.id) || 0} times`);
    } else if (!ioPlaced.has(p.id)) placedProblems.push(`missing: ${p.id}`);
  }
  for (const p of plugs.values()) {   // the plug list's own needs: shapes, views, danger
    if (p.plug === "action") { add(need, "action:any"); add(need, "action:danger", p.danger ? 1 : 0); }
    else if (p.plug === "input") {
      add(need, `input:${p.shape}`); add(need, "input:required", p.required ? 1 : 0); add(need, "input:default", isSet(p.default) ? 1 : 0);
    } else { add(need, `readout:${p.shape}`); if (p.view) add(need, `view:${p.view}`); }
  }

  const view = slots.find((s) => s.id === "view");
  const accepted = new Set(view ? view.accepts.split("|").map((k) => k.trim()) : []);
  const slotMissing = [...kinds.keys()].filter((k) => !accepted.has(k)).sort(byText);
  const detailAt = [];
  (function walk(n, path) {
    if (!n || typeof n !== "object") return;
    const here = n.label ? [...path, n.label] : path;
    if (n.detail) detailAt.push(here.join(" / "));
    for (const k of ["children", "items"]) (n[k] || []).forEach((c) => walk(c, here));
    if (n.item) walk(n.item, here);
  })(bp.tree, []);
  const hasDetail = slots.some((s) => s.id === "detail");
  const panelProblems = detailAt.length && !hasDetail ? [`template '${theme.default_template}' has no detail slot; ${detailAt.length} screens show an item's facts beside the work`] : [];
  const required = yamlIo.read(REQUIRED).components;
  const provides = new Set(Object.keys(theme.provides || {}).filter((k) => !k.startsWith("_")));
  const usage = required.map((c) => [c, c.needed_by.reduce((t, k) => t + (need.get(k) || 0), 0)]);
  const lacking = usage.filter(([c, u]) => u && !provides.has(c.id));
  const results = [
    ["placed", !placedProblems.length, placedProblems],
    ["known", !unknown.size, [...unknown].sort(byText).map((u) => `not in the checklist: ${u}`)],
    ["wired", !miswired.length, miswired],
    ["tree", !tree.length, tree],
    ["picks", !typed.length, typed],
    ["template", !slotMissing.length, slotMissing.map((k) => `template '${theme.default_template}' has no slot for: ${k}`)],
    ["panels", !panelProblems.length, panelProblems],
    ["components", !lacking.length, lacking.map(([c, u]) => `${c.id} (${c.needed_by.includes("always") ? "always" : u}): ${c.for}`)],
  ];
  const toBuild = lacking.map(([c, u]) => ({ id: c.id, layer: c.layer, for: c.for, needed: u,
    where: [...new Set(c.needed_by.flatMap((k) => where.get(k) || []))].sort(byText).slice(0, 5) }));
  if (panelProblems.length) toBuild.push({ id: "slot.detail", layer: "template", needed: detailAt.length, where: detailAt.slice(0, 5),
    for: "a panel beside the view that shows the facts of the item in focus (information only, never buttons)" });
  const mostCommon = [...kinds.entries()].sort((a, b) => b[1] - a[1]);
  const lines = ["# Check report", "",
    `Checklist: ${plugs.size} plugs. Blueprint v${bp.blueprint_version}: ` + mostCommon.map(([k, n]) => `${n} ${k}`).join(", ") + ` screens. Theme: ${theme_name}.`, "",
    ...results.map(([n, ok, d]) => `- **${n}**: ${ok ? "PASS" : "FAIL"}` + (d.length ? ` (${d.length})` : ""))];
  for (const [n, , d] of results) if (d.length) lines.push("", `## ${n}`, "", ...d.slice(0, 200).map((x) => `- ${x}`));
  lines.push("", `## Required pieces: ${required.length - lacking.length} of ${required.length} provided by ${theme_name}`, "",
    "| piece | needed | provided |", "|---|---|---|",
    ...usage.map(([c, u]) => `| ${c.id} | ${c.needed_by.includes("always") ? "always" : u} | ${provides.has(c.id) ? "yes" : "NO"} |`));
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, lines.join("\n") + "\n");
  yamlIo.write(TO_BUILD, { theme: theme_name, count: toBuild.length, pieces: toBuild },
    "The pieces this theme still has to make (Check). Hand it to the agent: it builds them, then rebuild and check again.");
  console.log("check: " + results.map(([n, ok]) => `${n} ${ok ? "PASS" : "FAIL"}`).join(", ")
    + `. ${toBuild.length} pieces to build. Report: ${relative(REPO, OUT)}, list: ${relative(REPO, TO_BUILD)}`);
  return results.some(([, ok]) => !ok) ? 1 : 0;
}

process.exitCode = main();
