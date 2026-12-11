// The blueprint rules, proven on backends nobody has seen. Until now the rules (build/blueprint/screens.mjs) were proven
// on one backend, DAEGON Control's. Here are small made-up backends (tests/fixtures/backends/<name>/plugs.yaml, in the
// real plug-list format, and expect.yaml naming what the rules must produce). For each one the blueprint maker runs into
// a temp folder (make_blueprint.mjs --plugs FILE --out FILE) and the suite checks:
//   (a) every line of expect.yaml holds (screens, buttons, forms, picks, filters, detail);
//   (b) seven properties that must hold for ANY backend: tree (one home per screen, no loop), forms (no field outside a
//       form), placed (every action once at each of its paths), reads (a read never has a form), picks (nothing is asked
//       that the pick fills), detail (a list or item with an item read names `detail`), danger (danger actions keep
//       their flag);
//   (c) fail first: each property check is run on a blueprint broken by hand, and must say so, while the unbroken
//       blueprint passes;
//   (d) golden files: the real plug list and the real blueprint must match the hashes approved in
//       tests/fixtures/golden.yaml. `node tests/suites/backends.mjs --approve` rewrites that file.
// A line of expect.yaml under `known_gaps` is something the rules should do and do not yet: it shows as a warning (never
// a failure) until the rules are fixed, then it passes.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import * as yamlIo from "../../tools/yaml_io.mjs";
export const name = "backends";
export const slow = true;
export const once = true;   // it tests the build and the mock, not a theme: run it for the first theme only

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(dirname(HERE));
const FIXTURES = join(REPO, "tests", "fixtures", "backends");
const GOLDEN = join(REPO, "tests", "fixtures", "golden.yaml");
const REAL_PLUGS = "build/survey/output/daegon_plugs.yaml", REAL_BP = "build/blueprint/output/daegon_control.blueprint.yaml";
const same = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());
const sha1 = (path) => createHash("sha1").update(readFileSync(path)).digest("hex");
const list = (a) => (a && a.length ? a.join(", ") : "none");

// ---- walking a blueprint ----------------------------------------------------------------------------------------------
const kidsOf = (n) => [...(n.children || []).filter((c) => !c.gap), ...(n.item ? [n.item] : []), ...(n.items || [])];
// visit(node, labels) for every screen; `labels` is the chain of labels down to it
function each(node, visit, labels = [], seen = new Set()) {
  if (seen.has(node)) return;                        // never loop here: the tree property reports it
  seen.add(node);
  const here = [...labels, node.label];
  visit(node, here);
  for (const c of kidsOf(node)) each(c, visit, here, seen);
}
const entriesOf = (n) => [...(n.reads || []).map((e) => ["read", e]), ...(n.actions || []).map((e) => ["action", e])];
const plugOf = (e) => e.action ?? e.read;
const inputName = (id) => String(id).slice(String(id).indexOf(".input.") + 7);
const paramsIn = (at) => String(at || "").split(":")[0].split("/").filter((s) => s.startsWith("{")).map((s) => s.replace(/^\{+|\}+$/g, "").replaceAll("[]", "").replaceAll("*", ""));
const plugMap = (plugList) => new Map(plugList.plugs.map((p) => [p.id, p]));
const where = (labels) => labels.slice(1).join(" / ") || labels[0];

// The menu's named groups (system, runtime, ...) are only a way in: the rules are judged on the screens themselves, so
// a group is see-through here, and all commands (the one place every command is run by hand) is judged on its own.
export const commandsNode = (bp) => (function find(n) { if (!n || typeof n !== "object") return null; if (n.all_commands) return n;
  for (const c of n.children || []) { const f = find(c); if (f) return f; } return null; })(bp.tree);
export function appTree(bp) {
  const out = structuredClone(bp);
  out.commands = commandsNode(out);   // kept beside the tree, never in it
  out.tree.children = (out.tree.children || []).flatMap((c) => (c.group ? c.children || [] : [c])).filter((c) => !c.all_commands);
  return out;
}

// ---- (b) the properties, each run on a blueprint object and the plug list; each returns a list of plain problems -------
const NODE_KEYS = new Set(["label", "screen", "path", "reads", "actions", "children", "item", "items", "items_from", "detail", "items_only", "fills_from_pick", "gap"]);
const ENTRY_KEYS = new Set(["label", "action", "read", "at", "shows", "fills", "form", "more", "picks", "typed", "filters"]);
const INPUT_GROUPS = ["fills", "form", "more", "filters"];

export const PROPERTIES = [
  { id: "tree", about: "the screens form a tree: one home each, no loops",
    run(bp) {
      const out = [], seen = new Set(), paths = new Map();
      (function go(n, stack, labels, copy) {
        const here = where([...labels, n.label || "?"]);
        if (stack.has(n)) { out.push(`'${here}' is inside itself (a loop)`); return; }
        if (seen.has(n)) { out.push(`'${here}' has two homes (the same screen sits in two places)`); return; }
        seen.add(n);
        if (n.jump || n.link) out.push(`'${here}' leads somewhere else (a jump or a link) instead of staying in its chain`);
        if (n.path && !copy) {
          if (paths.has(n.path)) out.push(`'${here}' and '${paths.get(n.path)}' are both the screen at ${n.path} (two homes)`);
          else paths.set(n.path, here);
        }
        const next = new Set(stack).add(n);
        for (const c of (n.children || []).filter((k) => !k.gap)) go(c, next, [...labels, n.label || "?"], copy);
        if (n.item) go(n.item, next, [...labels, n.label || "?"], copy);
        for (const c of n.items || []) go(c, next, [...labels, n.label || "?"], true);   // known items are copies of the item screen
      })(bp.tree, new Set(), [], false);
      return out;
    } },
  { id: "forms", about: "no form field outside a form",
    run(bp, plugList) {
      const plugs = plugMap(plugList), out = [];
      each(bp.tree, (n, labels) => {
        for (const k of Object.keys(n)) {
          if (!NODE_KEYS.has(k)) out.push(`'${where(labels)}' carries '${k}' on the screen itself; fields belong only in the form behind a button`);
        }
        for (const [, e] of entriesOf(n)) {
          for (const k of Object.keys(e)) if (!ENTRY_KEYS.has(k)) out.push(`'${where(labels)}': ${plugOf(e)} carries '${k}', which is not part of a form`);
          for (const g of INPUT_GROUPS) for (const i of e[g] || []) {
            const q = plugs.get(i);
            if (!q) out.push(`'${where(labels)}': ${plugOf(e)} lists '${i}' which is not in the plug list`);
            else if (q.plug !== "input") out.push(`'${where(labels)}': ${plugOf(e)} lists '${i}' as a field but it is a ${q.plug}`);
            else if (q.feeds !== plugOf(e)) out.push(`'${where(labels)}': field ${i} is on ${plugOf(e)} but feeds ${q.feeds}`);
          }
          for (const r of e.shows || []) if (plugs.get(r) && plugs.get(r).plug === "input") out.push(`'${where(labels)}': field ${r} is shown as a result of ${plugOf(e)}, outside any form`);
        }
      });
      return out;
    } },
  { id: "placed", about: "every action is placed exactly once at each of its paths (or has left its screen for all commands)",
    run(bp, plugList) {
      const inCommands = new Set((bp.commands ? bp.commands.children || [] : []).flatMap((g) => (g.actions || []).map((a) => a.action)));
      const plugs = plugMap(plugList), count = new Map(), out = [];
      each(bp.tree, (n) => {
        for (const [, e] of entriesOf(n)) {
          const id = plugOf(e);
          if (!plugs.has(id)) { out.push(`the blueprint places '${id}' which is not in the plug list`); continue; }
          const key = `${id}\u0000${e.at ?? ""}`;
          count.set(key, (count.get(key) || 0) + 1);
        }
      });
      for (const p of plugList.plugs) {
        if (p.plug !== "action") continue;
        const ats = (p.at || []).length ? p.at.map((a) => a.path) : [""];
        for (const at of ats) {
          const c = count.get(`${p.id}\u0000${at}`) || 0;
          if (c > 1 || (c === 0 && !inCommands.has(p.id))) out.push(`${p.id}${at ? ` at ${at}` : ""} is placed ${c} times, it must be once`);
        }
        for (const [key, c] of count) {
          const [id, at] = key.split("\u0000");
          if (id === p.id && at && !ats.includes(at)) out.push(`${p.id} is placed at ${at}, a path it does not declare (${c} times)`);
        }
      }
      return out;
    } },
  { id: "reads", about: "a read never gets a form",
    run(bp) {
      const out = [];
      each(bp.tree, (n, labels) => {
        for (const e of n.reads || []) if ((e.form || []).length || (e.more || []).length) out.push(`'${where(labels)}': the read ${e.read} has a form (${list([...(e.form || []), ...(e.more || [])])}); its leftovers must be filters`);
      });
      return out;
    } },
  { id: "picks", about: "no field asks for something the pick fills",
    run(bp) {
      const out = [];
      (function go(n, labels, onTheWay) {
        const here = [...labels, n.label];
        const way = new Set([...onTheWay, ...(n.fills_from_pick || [])]);
        for (const [, e] of entriesOf(n)) {
          const typed = new Set(e.typed || []);
          const filled = new Set([...way, ...paramsIn(e.at)].filter((p) => !typed.has(p)));
          for (const i of [...(e.form || []), ...(e.more || [])]) {
            if (filled.has(inputName(i)) && !(i in (e.picks || {}))) out.push(`'${where(here)}': ${plugOf(e)} asks for '${inputName(i)}' (${i}) but the pick already fills it`);
          }
        }
        for (const c of (n.children || []).filter((k) => !k.gap)) go(c, here, way);
        if (n.item) go(n.item, here, way);
        for (const c of n.items || []) go(c, here, way);
      })(bp.tree, [], new Set());
      return out;
    } },
  { id: "detail", about: "every list with an item read names detail",
    run(bp) {
      const out = [];
      each(bp.tree, (n, labels) => {
        if (n.screen === "list" && n.item && (n.item.reads || []).length) {
          if (!n.detail) out.push(`list '${where(labels)}' has an item read (${n.item.reads[0].read}) but names no detail`);
          else if (n.detail !== n.item.reads[0].read) out.push(`list '${where(labels)}' names detail ${n.detail} but its item reads ${n.item.reads[0].read}`);
        }
        if (n.screen === "item" && (n.reads || []).length && n.detail !== n.reads[0].read) out.push(`item '${where(labels)}' reads ${n.reads[0].read} but its detail is ${n.detail ?? "missing"}`);
      });
      return out;
    } },
  { id: "danger", about: "danger actions keep their danger flag",
    run(bp, plugList) {
      const plugs = plugMap(plugList), placed = new Set((bp.commands?.children || []).flatMap((g) => (g.actions || []).map((a) => a.action))), out = [];
      each(bp.tree, (n, labels) => {
        for (const e of n.actions || []) {
          const p = plugs.get(e.action);
          placed.add(e.action);
          if (!p) { out.push(`'${where(labels)}': button ${e.action} is not in the plug list, so its danger flag is lost`); continue; }
          if ("danger" in e && !!e.danger !== !!p.danger) out.push(`'${where(labels)}': button ${e.action} says danger=${e.danger} but the plug list says ${!!p.danger}`);
        }
      });
      for (const p of plugList.plugs) if (p.plug === "action" && p.danger && !placed.has(p.id)) out.push(`danger action ${p.id} is not in the blueprint, so nothing can warn before it runs`);
      return out;
    } },
];

// ---- (a) one line of expect.yaml at a time ------------------------------------------------------------------------------
const screenIndex = (bp) => { const m = new Map(); each(bp.tree, (n, labels) => { if (labels.length > 1) m.set(labels.slice(1).join(" / "), n); }); return m; };

// the problems of one screen spec against the screen it names
function screenProblems(key, spec, node) {
  const out = [], say = (m) => out.push(`screen '${key}': ${m}`);
  if (!node) { say("is not in the blueprint"); return out; }
  if (spec.kind && node.screen !== spec.kind) say(`is a ${node.screen}, the rules must make a ${spec.kind}`);
  if (spec.items_from && node.items_from !== spec.items_from) say(`takes its items from ${node.items_from ?? "nowhere"}, expected ${spec.items_from}`);
  if (spec.detail && node.detail !== spec.detail) say(`shows ${node.detail ?? "no detail"} beside the work, expected ${spec.detail}`);
  if (spec.no_detail && node.detail) say(`shows ${node.detail} beside the work, but nothing reads one item here`);
  if ("items_only" in spec && !!node.items_only !== !!spec.items_only) say(spec.items_only ? "should show its items only (nothing to open)" : "is marked items-only but there is something to open");
  if (spec.no_item && node.item) say("opens an item screen, but there is nothing to open");
  if (spec.reads && !same((node.reads || []).map((e) => e.read), spec.reads)) say(`reads ${list((node.reads || []).map((e) => e.read))}, expected ${list(spec.reads)}`);
  if (spec.actions && !same((node.actions || []).map((e) => e.action), spec.actions)) say(`has the buttons ${list((node.actions || []).map((e) => e.action))}, expected ${list(spec.actions)}`);
  if (spec.children && !same((node.children || []).map((c) => c.label), spec.children)) say(`has the parts ${list((node.children || []).map((c) => c.label))}, expected ${list(spec.children)}`);
  if (spec.fills_from_pick && !same(node.fills_from_pick, spec.fills_from_pick)) say(`says the pick fills ${list(node.fills_from_pick)}, expected ${list(spec.fills_from_pick)}`);
  for (const [id, f] of Object.entries(spec.filters || {})) {
    const e = (node.reads || []).find((r) => r.read === id);
    if (!e) say(`has no read ${id} to hold the filters`);
    else if (!same(e.filters, f)) say(`read ${id} filters by ${list(e.filters)}, expected ${list(f)}`);
  }
  for (const [id, b] of Object.entries(spec.buttons || {})) {
    const e = (node.actions || []).find((a) => a.action === id);
    if (!e) { say(`has no button ${id}`); continue; }
    out.push(...buttonProblems(key, id, b, e));
  }
  return out;
}
function buttonProblems(key, id, b, e) {
  const out = [];
  if (b.label && e.label !== b.label) out.push(`screen '${key}': button ${id} is labelled '${e.label}', expected '${b.label}'`);
  for (const g of ["fills", "form", "more", "typed"]) {
    if ((b.ignore || []).includes(g)) continue;
    if (!same(e[g], b[g])) out.push(`screen '${key}': button ${id} has ${g} [${list(e[g])}], expected [${list(b[g])}]`);
  }
  if (!(b.ignore || []).includes("picks") && JSON.stringify(Object.entries(e.picks || {}).sort()) !== JSON.stringify(Object.entries(b.picks || {}).sort())) {
    out.push(`screen '${key}': button ${id} picks ${JSON.stringify(e.picks || {})}, expected ${JSON.stringify(b.picks || {})}`);
  }
  return out;
}

export function expectationProblems(bp, expect) {
  const out = [], idx = screenIndex(bp);
  const tops = (bp.tree.children || []).filter((c) => !c.gap).map((c) => c.label);
  if (!same(tops, expect.top)) out.push(`the menu has ${list(tops)}, expected ${list(expect.top)}`);
  const kinds = new Map();
  each(bp.tree, (n) => n.screen && kinds.set(n.screen, (kinds.get(n.screen) || 0) + 1));
  for (const k of expect.no_kinds || []) if (kinds.get(k)) out.push(`the blueprint has ${kinds.get(k)} ${k} screens, this backend must have none`);
  for (const [key, spec] of Object.entries(expect.screens || {})) out.push(...screenProblems(key, spec, idx.get(key)));
  for (const key of idx.keys()) if (!(key in (expect.screens || {}))) out.push(`the blueprint has a screen '${key}' that expect.yaml does not list`);
  return out;
}
export function gapProblems(bp, gap) {
  const node = screenIndex(bp).get(gap.screen);
  if (!gap.button) return screenProblems(gap.screen, { fills_from_pick: gap.fills_from_pick }, node);
  const e = node && (node.actions || []).find((a) => a.action === gap.button);
  return e ? buttonProblems(gap.screen, gap.button, { picks: gap.picks || {}, ignore: ["fills", "form", "more", "typed"] }, e) : [`screen '${gap.screen}' has no button ${gap.button}`];
}

// the organization rules (build/blueprint/organize.mjs), as DAEGON Control does it
const ADD_VERBS = new Set(["add", "deploy", "join"]);
const isCommand = (p) => p.kind !== "read" || (p.at || []).some((a) => a.method !== "GET");
PROPERTIES.push(
  { id: "organized", about: "a screen asks for typing only where it acts on its item or adds to its list; anything else runs at once",
    run(bp) {
      const out = [];
      each(bp.tree, (n, labels) => {
        if (labels.length > 1 && !(n.reads || []).length && !(n.actions || []).length && !(n.children || []).filter((c) => !c.gap).length && !n.item && !(n.items || []).length)
          out.push(`'${where(labels)}' is an empty screen: nothing to show or do`);
        const onItem = n.screen === "item" || Boolean(n.picked);
        for (const a of n.actions || []) {
          const acts = onItem || (a.fills || []).length > 0, adds = n.screen !== "item" && ADD_VERBS.has(a.label);
          const typing = (a.form || []).filter((id) => !(id in (a.picks || {}))).length;
          if (typing && !(acts || adds)) out.push(`'${where(labels)}': ${a.action} asks for ${a.form.length} fields here; it belongs in all commands`);
          if (!(a.form || []).length && (a.more || []).length && !acts) out.push(`'${where(labels)}': ${a.action} carries ${a.more.length} optional fields; a button that needs no typing runs at once`);
        }
      });
      return out;
    } },
  { id: "commands", about: "all commands holds every command once, with all its fields and nothing filled in",
    run(bp, plugList) {
      const out = [], seen = new Map();
      if (!bp.commands) return ["there is no all commands screen"];
      for (const g of bp.commands.children || []) for (const a of g.actions || []) {
        seen.set(a.action, (seen.get(a.action) || 0) + 1);
        if ((a.fills || []).length) out.push(`${a.action} in all commands has ${a.fills.length} fields filled in; nothing is picked there`);
      }
      for (const p of plugList.plugs) if (p.plug === "action" && (p.at || []).length && isCommand(p) && seen.get(p.id) !== 1)
        out.push(`${p.id} is in all commands ${seen.get(p.id) || 0} times, it must be once`);
      return out;
    } },
);

// ---- (c) fail first: break a blueprint by hand and the matching property must say so -------------------------------------
// apply(bp, plugList) breaks the blueprint in place and returns true, or false when this backend has nothing to break.
const findNode = (bp, pred) => { let hit = null; each(bp.tree, (n, l) => { if (!hit && pred(n, l)) hit = n; }); return hit; };
const findEntry = (bp, pred) => { let hit = null; each(bp.tree, (n) => { for (const [k, e] of entriesOf(n)) if (!hit && pred(e, k, n)) hit = { e, n, k }; }); return hit; };
export const BREAKS = {
  organized: [
    { what: "a screen left with nothing on it", apply(bp) {
      const n = findNode(bp, (x, l) => l.length >= 2 && (x.screen === "view" || x.screen === "list")); if (!n) return false;
      (n.children ||= []).push({ label: "empty", screen: "view", path: `${n.path || "x"}/empty` }); return true; } },
    { what: "a button that needs typing put back on a fixed screen", apply(bp) {
      const n = findNode(bp, (x) => x.screen === "view" || x.screen === "list"); if (!n) return false;
      (n.actions ||= []).push({ label: "change", action: "x.change.run", at: n.path || "x", form: ["x.change.input.value"] }); return true; } },
    { what: "optional fields left on a button that runs at once", apply(bp) {
      const n = findNode(bp, (x) => (x.screen === "view" || x.screen === "list") && !x.picked); if (!n) return false;
      (n.actions ||= []).push({ label: "refresh", action: "x.refresh.run", at: n.path || "x", more: ["x.refresh.input.force"] }); return true; } },
  ],
  commands: [
    { what: "a command left out of all commands", apply(bp) {
      const g = (bp.commands?.children || []).find((x) => (x.actions || []).length); if (!g) return false; g.actions.pop(); return true; } },
    { what: "a command in all commands with a field filled in", apply(bp) {
      const a = (bp.commands?.children || []).flatMap((x) => x.actions || [])[0]; if (!a) return false; a.fills = [`${a.action.replace(/\.run$/, "")}.input.x`]; return true; } },
    { what: "all commands missing altogether", apply(bp) { if (!bp.commands) return false; delete bp.commands; return true; } },
  ],
  tree: [
    { what: "a screen given two homes (a copy of a child put under the menu again)", apply(bp) {
      const n = findNode(bp, (x, l) => l.length === 2 && x.path); if (!n) return false; bp.tree.children.push(structuredClone(n)); return true; } },
    { what: "the same screen object put in two places", apply(bp) {
      const n = findNode(bp, (x, l) => l.length === 2); if (!n) return false; bp.tree.children.push(n); return true; } },
    { what: "a screen put inside itself (a loop)", apply(bp) {
      const n = findNode(bp, (x, l) => l.length === 2); if (!n) return false; (n.children ||= []).push(n); return true; } },
    { what: "a screen with a link that leaves its chain", apply(bp) {
      const n = findNode(bp, (x, l) => l.length === 2); if (!n) return false; n.link = "elsewhere"; return true; } },
  ],
  forms: [
    { what: "a form field moved out of its button onto the screen", apply(bp) {
      const h = findEntry(bp, (e, k) => k === "action" && (e.form || []).length); if (!h) return false;
      (h.n.fields ||= []).push(h.e.form.shift()); return true; } },
    { what: "a form field shown as a result instead of inside a form", apply(bp) {
      const h = findEntry(bp, (e, k) => k === "action" && (e.form || []).length); if (!h) return false;
      (h.e.shows ||= []).push(h.e.form.shift()); return true; } },
    { what: "a form field put on a button it does not feed", apply(bp) {
      const a = findEntry(bp, (e, k) => k === "action" && (e.form || []).length), b = findEntry(bp, (e, k) => k === "action" && a && e !== a.e);
      if (!a || !b) return false; (b.e.form ||= []).push(a.e.form.shift()); return true; } },
  ],
  placed: [
    { what: "an action placed twice", apply(bp) {
      const h = findEntry(bp, (e, k) => k === "action"); if (!h) return false; h.n.actions.push(structuredClone(h.e)); return true; } },
    { what: "an action left out", apply(bp) {
      const h = findEntry(bp, (e, k) => k === "action"); if (!h) return false; h.n.actions.splice(h.n.actions.indexOf(h.e), 1);
      for (const g of bp.commands?.children || []) g.actions = (g.actions || []).filter((a) => a.action !== h.e.action);   // gone from all commands too
      return true; } },
    { what: "an action placed at a path it does not declare", apply(bp) {
      const h = findEntry(bp, (e, k) => k === "action" && e.at); if (!h) return false; h.e.at += "/elsewhere"; return true; } },
  ],
  reads: [
    { what: "a form put on a read", apply(bp) {
      const h = findEntry(bp, (e, k) => k === "read" && (e.filters || []).length); if (!h) return false; h.e.form = [h.e.filters.shift()]; return true; } },
    { what: "a folded 'more' put on a read", apply(bp) {
      const h = findEntry(bp, (e, k) => k === "read" && (e.fills || []).length); if (!h) return false; h.e.more = [h.e.fills.shift()]; return true; } },
  ],
  picks: [
    { what: "a field the pick fills asked for in the form", apply(bp) {
      const h = findEntry(bp, (e, k) => k === "action" && (e.fills || []).length); if (!h) return false; h.e.form = [...(h.e.form || []), h.e.fills.shift()]; return true; } },
    { what: "a field the pick fills asked for in the folded fields", apply(bp) {
      const h = findEntry(bp, (e, k) => k === "action" && (e.fills || []).length); if (!h) return false; h.e.more = [...(h.e.more || []), h.e.fills.shift()]; return true; } },
  ],
  detail: [
    { what: "detail removed from a list", apply(bp) {
      const n = findNode(bp, (x) => x.screen === "list" && x.detail && x.item && (x.item.reads || []).length); if (!n) return false; delete n.detail; return true; } },
    { what: "detail removed from an item screen", apply(bp) {
      const n = findNode(bp, (x) => x.screen === "item" && x.detail && (x.reads || []).length); if (!n) return false; delete n.detail; return true; } },
    { what: "detail pointing at a read the item does not have", apply(bp) {
      const n = findNode(bp, (x) => x.screen === "list" && x.detail); if (!n) return false; n.detail = "nothing.reads.this"; return true; } },
  ],
  danger: [
    { what: "the danger flag dropped (set false) on a danger action's button", apply(bp, pl) {
      const d = new Set(pl.plugs.filter((p) => p.plug === "action" && p.danger).map((p) => p.id));
      const h = findEntry(bp, (e, k) => k === "action" && d.has(e.action)); if (!h) return false; h.e.danger = false; return true; } },
    { what: "a danger action's button left out of the blueprint", apply(bp, pl) {
      const d = new Set(pl.plugs.filter((p) => p.plug === "action" && p.danger).map((p) => p.id));
      const h = findEntry(bp, (e, k) => k === "action" && d.has(e.action)); if (!h) return false; h.n.actions.splice(h.n.actions.indexOf(h.e), 1);
      for (const g of bp.commands?.children || []) g.actions = (g.actions || []).filter((a) => a.action !== h.e.action);   // gone from all commands too
      return true; } },
    { what: "a danger action's button pointing at an id the plug list lacks", apply(bp, pl) {
      const d = new Set(pl.plugs.filter((p) => p.plug === "action" && p.danger).map((p) => p.id));
      const h = findEntry(bp, (e, k) => k === "action" && d.has(e.action)); if (!h) return false; h.e.action += "_renamed"; return true; } },
  ],
};

// ---- running the maker on a fixture ------------------------------------------------------------------------------------
let TEMP = null;
const made = new Map();
function make(fixture) {
  if (made.has(fixture)) return made.get(fixture);
  TEMP ||= mkdtempSync(join(tmpdir(), "backends-"));
  process.once("exit", () => { try { rmSync(TEMP, { recursive: true, force: true }); } catch { /* the OS cleans it */ } });
  const out = join(TEMP, `${fixture}.blueprint.yaml`);
  const plugsFile = join(FIXTURES, fixture, "plugs.yaml");
  const r = spawnSync(process.execPath, [join(REPO, "build", "blueprint", "make_blueprint.mjs"), "--plugs", plugsFile, "--out", out], { encoding: "utf8" });
  const res = { error: r.status === 0 ? null : `the blueprint maker stopped with code ${r.status}: ${(r.stdout + r.stderr).trim().slice(0, 300)}` };
  if (!res.error) { const whole = yamlIo.read(out); res.plugList = yamlIo.read(plugsFile); res.bp = appTree(whole); }
  made.set(fixture, res);
  return res;
}
const fresh = (fixture) => { const m = make(fixture); return m.error ? null : { bp: structuredClone(m.bp), plugList: m.plugList }; };

export function cases() {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const names = existsSync(FIXTURES) ? readdirSync(FIXTURES).filter((d) => existsSync(join(FIXTURES, d, "plugs.yaml"))).sort() : [];
  out.push({ id: "backends.fixtures.exist", about: "there are at least 5 test backends", check: () => names.length >= 5 ? null
    : fail("tests/fixtures/backends", 1, `only ${names.length} test backends exist, the proof needs at least 5`, "add a folder with plugs.yaml and expect.yaml for each shape") });

  for (const f of names) {
    const rel = `tests/fixtures/backends/${f}`;
    const expectFile = join(FIXTURES, f, "expect.yaml");
    const expect = existsSync(expectFile) ? yamlIo.read(expectFile) : null;
    out.push({ id: `backends.${f}.makes`, about: `the blueprint maker builds a blueprint for the ${f} backend`, check: () => {
      const m = make(f);
      return m.error ? fail(`${rel}/plugs.yaml`, 1, `the ${f} backend gave no blueprint: ${m.error}`, "fix the plug list, or make_blueprint.mjs (--plugs and --out)") : null;
    } });
    out.push({ id: `backends.${f}.expected`, about: `${f}: every line of expect.yaml holds`, check: () => {
      const m = make(f);
      if (m.error) return fail(`${rel}/plugs.yaml`, 1, `no blueprint for ${f}: ${m.error}`, "see the makes case");
      if (!expect) return fail(`${rel}/expect.yaml`, 1, `${f} has no expect.yaml`, "write the screens and buttons the rules must produce");
      const p = expectationProblems(m.bp, expect);
      return p.length ? fail(`${rel}/expect.yaml`, 1, `${p.length} expectations do not hold, first: ${p.slice(0, 3).join("; ")}`, "fix the rules in build/blueprint/screens.mjs or things.mjs, or, if the expectation was wrong, say why in expect.yaml") : null;
    } });
    (expect && expect.known_gaps || []).forEach((gap, i) => {
      out.push({ id: `backends.${f}.known_gap.${i + 1}`, about: `${f}: the rules should do this and do not yet: ${gap.why}`, warn: true, check: () => {
        const m = make(f);
        if (m.error) return null;
        const p = gapProblems(m.bp, gap);
        return p.length ? fail(`${rel}/expect.yaml`, 1, `known gap in the rules: ${gap.why}. Now: ${p[0]}`, "fix the rules in build/blueprint/screens.mjs; the case passes once the blueprint is right") : null;
      } });
    });
    for (const prop of PROPERTIES) {
      out.push({ id: `backends.${f}.${prop.id}`, about: `${f}: ${prop.about}`, check: () => {
        const m = make(f);
        if (m.error) return fail(`${rel}/plugs.yaml`, 1, `no blueprint for ${f}: ${m.error}`, "see the makes case");
        const p = prop.run(m.bp, m.plugList);
        return p.length ? fail(`${rel}/plugs.yaml`, 1, `${prop.about}, but in ${f}: ${p.length} problems, first: ${p.slice(0, 3).join("; ")}`, "fix the blueprint rules (build/blueprint/screens.mjs, things.mjs)") : null;
      } });
    }
  }

  // fail first: every property check must catch each break, and must pass the unbroken blueprints
  for (const prop of PROPERTIES) {
    out.push({ id: `backends.catches.${prop.id}`, about: `the '${prop.id}' check says so when a blueprint is broken (${prop.about}) and passes the unbroken ones`, check: () => {
      for (const f of names) {
        const m = fresh(f);
        if (!m) continue;
        const clean = prop.run(m.bp, m.plugList);
        if (clean.length) return fail("tests/suites/backends.mjs", 1, `the '${prop.id}' check complains about the unbroken ${f} blueprint: ${clean[0]}`, "fix the blueprint rules, or the check");
      }
      for (const brk of BREAKS[prop.id] || []) {
        let applied = 0;
        for (const f of names) {
          const m = fresh(f);
          if (!m || !brk.apply(m.bp, m.plugList)) continue;
          applied++;
          if (!prop.run(m.bp, m.plugList).length) return fail("tests/suites/backends.mjs", 1, `the '${prop.id}' check did not notice: ${brk.what} (backend ${f})`, "make the check catch this, then run the suite again");
        }
        if (!applied) return fail("tests/suites/backends.mjs", 1, `no test backend has anything to break for: ${brk.what}`, "add a backend with that shape, or drop the break");
      }
      return null;
    } });
  }

  // golden files for the real app
  const golden = existsSync(GOLDEN) ? yamlIo.read(GOLDEN) : null;
  for (const [key, rel, word] of [["plug_list", REAL_PLUGS, "plug list"], ["blueprint", REAL_BP, "blueprint"]]) {
    const file = join(REPO, rel);
    const missing = !existsSync(file) && `the real ${word} (${rel}) is not on this machine: ${key === "plug_list" ? "Survey makes it where DAEGON is installed" : "npm run all makes it"}`;
    out.push({ id: `backends.golden.${key}`, about: `the real ${word} is the one that was approved${missing ? ` (skipped: ${missing})` : ""}`, skip: missing || undefined, check: () => {
      const approved = golden && golden[key] && golden[key].sha1;
      if (approved && approved === sha1(file)) return null;
      return fail(rel, 1, `the plug list (or blueprint) changed since it was approved; if the change is intended, run node tests/suites/backends.mjs --approve (${word}${approved ? "" : ", nothing approved yet"})`,
        "run node tests/suites/backends.mjs --approve");
    } });
  }
  return out;
}

// node tests/suites/backends.mjs --approve   writes tests/fixtures/golden.yaml from the real outputs
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--approve")) {
    const missing = [REAL_PLUGS, REAL_BP].filter((r) => !existsSync(join(REPO, r)));
    if (missing.length) { console.log(`nothing approved: ${missing.join(", ")} does not exist (run npm run survey and npm run blueprint first)`); process.exitCode = 1; }
    else {
      yamlIo.write(GOLDEN, { plug_list: { file: REAL_PLUGS, sha1: sha1(join(REPO, REAL_PLUGS)) }, blueprint: { file: REAL_BP, sha1: sha1(join(REPO, REAL_BP)) } },
        "The approved real outputs (tests/suites/backends.mjs). Written by: node tests/suites/backends.mjs --approve");
      console.log("approved: wrote tests/fixtures/golden.yaml");
    }
  } else console.log("usage: node tests/suites/backends.mjs --approve");
}
