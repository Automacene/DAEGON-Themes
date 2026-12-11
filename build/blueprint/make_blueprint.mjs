// Blueprint maker: builds the NixOS-style blueprint of a DAEGON app, the whole app with everything connected.
//   node build/blueprint/make_blueprint.mjs
// Reads only, writes one file:
//   build/survey/output/daegon_plugs.yaml   every plug Survey found, each command with where it sits (`at`)
//   build/blueprint/sources/groups.yaml     only the five named groups (system, runtime, activity, access, tools) with
//                                           the top-level screens each holds and their order, plain labels, and the
//                                           workflow groups; never heading rows
//   -> build/blueprint/output/daegon_control.blueprint.yaml
// The arrangement comes from the backend alone (The designer, 2026-12-10: "I get bare backend code... we don't have reference
// UIs to go off of"): things.mjs reads the tree of things the commands declare, screens.mjs turns it into lists,
// items, buttons and forms by five rules (see its header), and organize.mjs, the third stage, keeps a form only where
// a button acts on its item, adds something or picks every field from a list, and builds all commands. Our workflow files are the known items of the workflows
// list, each with its Run button and its inputs as the form behind it.
// Flags (the tests use them): --plugs FILE (another plug list), --out FILE (write there), --groups FILE (another
// groups file).
// Deterministic: fixed orders, sorted names, no time inside. It never names a theme or a template.
// Errors: BP_E1 a source file is missing or not YAML, BP_E2 the plug list is not a DAEGON app's (refused).
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as yamlIo from "../../tools/yaml_io.mjs";
import * as screens from "./screens.mjs";
import * as organize from "./organize.mjs";
import * as things from "./things.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const TOOLS = dirname(HERE), REPO = dirname(TOOLS);
// Optional flags (the tests use them): --plugs FILE (another plug list), --out FILE (write there), --groups FILE.
// With none of them the behaviour is exactly the default one.
const flag = (name, dflt) => { const i = process.argv.indexOf(name); return i > -1 && process.argv[i + 1] ? resolve(process.argv[i + 1]) : dflt; };
const PLUGS = flag("--plugs", join(TOOLS, "survey", "output", "daegon_plugs.yaml"));
const OUT = flag("--out", join(HERE, "output", "daegon_control.blueprint.yaml"));
const GROUPS = flag("--groups", join(HERE, "sources", "groups.yaml"));
const VERSION = 3;
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function load(path) {
  try { return yamlIo.read(path); } catch (e) { console.log(`BP_E1 ${e.message}`); process.exit(2); }
}

// a shell-style pattern (* and ?) as a regular expression, the way the groups file writes them
const glob = (p) => new RegExp("^" + p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replaceAll("*", ".*").replaceAll("?", ".") + "$");

function workflowGroup(calls, groups) {
  for (const call of calls) {
    const name = call.startsWith("skill://") ? call : call.split(".")[0];
    for (const [pattern, group] of groups.workflow_by_call) if (glob(pattern).test(name)) return group;
  }
  return groups.workflow_fallback;
}

// Each of our workflow files is a known item of the workflows list: the list's item screen with its params filled by
// the workflow's name, plus a Run button whose form is the workflow's own inputs.
function workflowItems(rules, plugList, template, groups) {
  const byGroup = new Map();
  const actions = plugList.plugs.filter((p) => p.plug === "action" && p.source.startsWith("workflow:")).sort((a, b) => byText(a.id, b.id));
  for (const a of actions) {
    const name = a.source.split(":").slice(1).join(":");
    const [, form, more, picks] = rules.splitInputs(a, new Set());
    const run = { label: "run", action: a.id, shows: [...(a.gives || [])] };
    if (form.length) run.form = form;
    if (more.length) run.more = more;
    if (Object.keys(picks).length) run.picks = picks;
    const item = structuredClone(template);
    Object.assign(item, { label: name, item_of: "workflows", picked: Object.fromEntries((template.fills_from_pick || []).map((p) => [p, name])) });
    item.actions = [run, ...(item.actions || [])];
    const g = workflowGroup(a.calls || [], groups);
    (byGroup.get(g) || byGroup.set(g, []).get(g)).push(item);
  }
  const order = [...groups.workflow_order.filter((g) => byGroup.has(g)), ...[...byGroup.keys()].filter((g) => !groups.workflow_order.includes(g)).sort(byText)];
  return order.map((g) => ({ label: g, screen: "menu", children: byGroup.get(g) }));
}

function main() {
  const plugList = load(PLUGS);
  if (plugList.app !== "daegon") {   // only a DAEGON app's plug list (Survey refuses anything else)
    console.log(`BP_E2 daegon_plugs.yaml is not a DAEGON app's plug list (app: ${JSON.stringify(plugList.app)})`);
    return 3;
  }
  const groups = load(GROUPS);
  const root = things.build(plugList.plugs);
  const rules = new screens.Rules(plugList, root);
  const labelOf = organize.labelFor(groups.labels);
  const tops = new Map([...root.children].map(([w, n]) => [w, screens.screen(rules, n, labelOf(w))]));

  const wf = tops.get(groups.workflows_section);
  if (wf && wf.item) wf.items = workflowItems(rules, plugList, wf.item, groups);

  // organize like DAEGON Control (organize.mjs): forms only where they act on the item or add to a list
  const tally = { moved: 0, fieldsGone: 0 };
  for (const t of tops.values()) organize.organizeScreen(t, tally);

  // the menu: each section under its heading, in the order file's order; a word no section lists goes last
  const sections = groups.sections.map((s) => ({ ...s, words: [...s.words] }));
  const placed = new Set(sections.flatMap((s) => s.words));
  const extra = [...tops.keys()].filter((n) => !placed.has(n)).sort(byText);
  if (extra.length) sections[sections.length - 1].words.push(...extra);
  const children = [];
  for (const sec of sections) {
    const nodes = sec.words.filter((n) => tops.has(n)).map((n) => tops.get(n));
    if (sec.all_commands) nodes.unshift(organize.allCommands(rules, plugList, labelOf));
    if (nodes.length) children.push({ label: sec.name, screen: "menu", group: true, path: `group/${sec.name}`, children: nodes });
  }
  const brand = { product: "DAEGON CONTROL", maker: "", logo: "", ...(yamlIo.read(join(HERE, "sources", "brand.yaml")) || {}) };
  const blueprint = {
    blueprint_version: VERSION,
    app: "daegon_control",
    title: brand.product,
    brand,
    plug_list: "survey/output/daegon_plugs.yaml",
    plug_list_hash: createHash("sha256").update(readFileSync(PLUGS)).digest("hex").slice(0, 12),
    tree: { label: "daegon", screen: "menu", children },
  };
  mkdirSync(dirname(OUT), { recursive: true });
  yamlIo.write(OUT, blueprint, "The blueprint (blueprint maker): the whole app, every screen and what it connects. Generated: do not edit.");
  const kinds = new Map();
  const count = (n) => {
    if (n.screen) kinds.set(n.screen, (kinds.get(n.screen) || 0) + 1);
    for (const k of [...(n.children || []), ...(n.items || []), ...(n.item ? [n.item] : [])]) count(k);
  };
  count(blueprint.tree);
  console.log(`blueprint v${VERSION}: ${tops.size} top-level screens; ` + [...kinds].map(([k, v]) => `${v} ${k}`).join(", ")
    + `; ${tally.moved} buttons that need typing moved to all commands, ${tally.fieldsGone} fields off the screens, ${tally.emptied || 0} screens left empty dropped`
    + (extra.length ? `; not in the order file (put under the last heading): ${extra.join(", ")}` : "") + `. Wrote ${relative(REPO, OUT)}.`);
  return 0;
}

process.exitCode = main();
