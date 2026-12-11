// Turn the tree of things (things.mjs) into screens, by five rules that hold for any backend (The designer, 2026-12-10:
// "this needs to work for any new backend we receive"):
// 1. The things become the menu: each top-level word of the tree is a screen.
// 2. Reads become what you see: a read of a whole list makes a LIST screen (you pick an item from it); a read of one
//    item makes the ITEM screen you reach by picking; a read of a fixed part makes a VIEW.
// 3. Actions become buttons where they act: on the item (services/{service}:stop is a button on each service), or on
//    the list (deploy, add). An action on several picked items is a button on the list.
// 4. Fields only where nothing else can fill them:
//    - an input named like a param on the way down (stop's `service` and services/{service}) is filled by the pick;
//    - an input that names another list (machine, service, network...) is a pick from that list, not typing;
//    - what is left is a FORM behind the button: required inputs in `form`, optional ones in `more` (folded);
//    - a read never has a form: its leftover inputs are `filters`.
// 5. Information beside the work (the designer, 2026-12-10: "only the immediate info you needed at one time"): the read
//    of one item fills the DETAIL panel, never the center. A list names it as `detail` (the item in focus, the row the
//    selection is on, is read and shown beside the list) and so does an item screen (its own facts beside its buttons).
//    The center keeps only rows, buttons and forms.
// Screen fields: label, screen (menu, list, item, view), path, reads, actions, children (fixed parts), item (the
// screen for one picked item, on a list), items_from (the read that lists the items), detail (the read the detail
// panel shows), menu, group, all_commands, picked (set by make_blueprint.mjs and organize.mjs, not by these rules).
import { paramsIn } from "./things.mjs";

export const singular = (w) => (w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
const inputName = (id) => id.slice(id.indexOf(".input.") + 7);
export const words = (t) => t.replaceAll("-", " ").replaceAll("_", " ");
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export class Rules {
  constructor(plugList, root) {
    this.plugs = new Map(plugList.plugs.map((p) => [p.id, p]));
    this.inputs = new Map();
    for (const p of plugList.plugs) if (p.plug === "input") (this.inputs.get(p.feeds) || this.inputs.set(p.feeds, []).get(p.feeds)).push(p);
    // rule 4b: a top-level list's item is named by its singular word (services -> service)
    this.lists = new Map();
    // only a list that can be read can be picked from (found by tests/fixtures/backends/orders_unlisted, 2026-12-10)
    for (const [w, n] of root.children) if (n.item && n.reads.length) this.lists.set(singular(w), w);
  }
  shows(plug) { return [...(plug.gives || [])]; }
  // [fills, form, more, picks] for one command: what the pick fills, what is left to ask, from where
  splitInputs(plug, filled, severalParam = null, ownList = null) {
    const fills = [], form = [], more = [], picks = {};
    for (const i of [...(this.inputs.get(plug.id) || [])].sort((a, b) => byText(a.id, b.id))) {
      const name = inputName(i.id);
      if (filled.has(name) && name !== severalParam) { fills.push(i.id); continue; }
      if (name === severalParam && ownList) picks[i.id] = ownList;                        // several picked from this same list
      else if (this.lists.has(singular(name)) && (i.type === "string" || i.type === "array")) picks[i.id] = this.lists.get(singular(name));   // a name from another list
      (i.required ? form : more).push(i.id);
    }
    return [fills, form, more, picks];
  }
}

function readEntry(rules, plug, path, filled) {
  const [fills, form, more] = rules.splitInputs(plug, filled);
  const entry = { read: plug.id, at: path, shows: rules.shows(plug) };
  if (fills.length) entry.fills = fills;
  if (form.length || more.length) entry.filters = [...form, ...more];   // rule 4d: a read is never a form
  return entry;
}

// typed: params nothing can pick (their list has no read), so they stay fields
function actionEntry(rules, verb, plug, path, several, filled, listPath, typed = new Set()) {
  const params = paramsIn(path);
  const severalParam = several ? params[params.length - 1] : null;
  const onTheWay = new Set([...filled, ...params].filter((p) => !typed.has(p)));
  const [fills, form, more, picks] = rules.splitInputs(plug, onTheWay, severalParam, listPath);
  const entry = { label: words(verb), action: plug.id, at: path, shows: rules.shows(plug) };
  const typedList = [...typed].sort(byText);
  for (const [k, v] of [["fills", fills], ["form", form], ["more", more], ["picks", picks], ["typed", typedList]])
    if (Array.isArray(v) ? v.length : Object.keys(v).length) entry[k] = v;
  return entry;
}

const GENERIC_PARAMS = new Set(["id", "name", "pick", "file", "item"]);

// 'each service'. A top-level list names its items by its own word (machines -> machine, never 'id'); a deeper list
// by its param when that says more (errors/by/{requester} -> requester, settings/{file}/{key} -> key)
function itemLabel(node, label, depth) {
  const named = node.params.filter((p) => !GENERIC_PARAMS.has(p));
  return depth > 1 && named.length ? "each " + named[0] : "each " + singular(label);
}

const sortedChildren = (node) => [...node.children.entries()].sort((a, b) => byText(a[0], b[0]));

export function screen(rules, node, label, filled = new Set(), depth = 1) {
  let kind = node.item ? "list" : node.word === "{item}" ? "item" : "view";
  const out = { label, screen: kind, path: node.path };
  const reads = node.reads.map(([p, path]) => readEntry(rules, p, path, filled));
  const acts = node.actions.map(([v, p, path, sev]) => actionEntry(rules, v, p, path, sev, filled, node.path));
  const pickable = kind === "list" && reads.length > 0;
  if (kind === "list") {   // actions on several picked items sit on the list too (things.place put them here)
    acts.push(...node.item.actions.filter(([, , , sev]) => sev).map(([v, p, path]) => actionEntry(rules, v, p, path, true, filled, node.path)));
    if (!pickable) {
      // Nothing lists the items, so none can be picked: what the item needs is typed on the list's own buttons,
      // and its reads become reads of the list with the item's name as a filter.
      const typed = new Set(node.params);
      reads.push(...node.item.reads.map(([p, path]) => readEntry(rules, p, path, filled)));
      acts.push(...node.item.actions.filter(([, , , sev]) => !sev).map(([v, p, path]) => actionEntry(rules, v, p, path, false, filled, node.path, typed)));
      kind = out.screen = "view";
    }
  }
  if (reads.length) out.reads = reads;
  if (kind === "item" && reads.length) out.detail = reads[0].read;   // rule 5: its facts beside its buttons
  if (acts.length) out.actions = acts.sort((a, b) => byText(a.label, b.label) || byText(a.action, b.action));
  const kids = sortedChildren(node).map(([w, c]) => screen(rules, c, words(w), filled, depth + 1));
  if (pickable) {
    const item = screen(rules, node.item, itemLabel(node, label, depth), new Set([...filled, ...node.params]), depth + 1);
    const several = new Set(node.item.actions.filter(([, , , sev]) => sev).map(([, p]) => p.id));   // those went on the list above
    item.actions = (item.actions || []).filter((a) => !several.has(a.action));
    if (!item.actions.length) delete item.actions;
    out.items_from = reads[0].read;
    if (item.detail) out.detail = item.detail;   // rule 5: the row in focus is read and shown beside the list
    if (["reads", "actions", "children", "item"].some((k) => item[k] && (!Array.isArray(item[k]) || item[k].length))) {
      // the pick fills the item's own name, not the several-items name of the list's buttons (tests/fixtures/backends/files)
      item.fills_from_pick = node.params.filter((p) => node.single.has(p));
      out.item = item;               // picking an item opens it
    } else {
      out.items_only = true;         // the items are shown, but there is nothing more to open
    }
  } else if (kind === "view" && node.item) {
    kids.push(...sortedChildren(node.item).map(([w, c]) => screen(rules, c, words(w), filled, depth + 1)));
  }
  if (kids.length) out.children = kids;
  return out;
}
