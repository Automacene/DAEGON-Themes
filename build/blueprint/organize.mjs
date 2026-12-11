// The blueprint maker, part 3: organize the screens the way DAEGON Control's own map does (the designer,
// 2026-12-10: "why is there still a lot of input fields ... recheck it against the daegon controls current ui").
// Rules that hold for any backend, decided only from what each button needs:
//   1. A button that needs no typing runs at once (its optional settings are in all commands, never on the screen);
//      on an item's own screen its optional settings stay (a workflow's inputs, as DAEGON Control's "Try it").
//   2. A button keeps its form on the screen only when it acts on the item that screen is about (it is on the item's
//      own screen, or the item fills part of it: set a secret's value, run an image, run a workflow with its inputs),
//      when it adds something new (add, deploy, join), or when every field it needs is picked from a list (choosing
//      is not typing: remove the files you pick).
//   3. Every other button that needs typing leaves the screen: it is in all commands.
//   4. All commands holds every command of the backend, grouped by its top-level screen, each with all its fields,
//      nothing filled in: the one place to run anything by hand (Control's "all commands" window).
// A fixed screen left with nothing to show or do (all its buttons moved to all commands) is dropped, not offered empty.
import { words } from "./screens.mjs";

// a command: changes or checks something, or sends data to read it (a POST read such as packages verify); a plain GET
// read is shown on its screen and never run by hand
export const isCommand = (p) => p.kind !== "read" || (p.at || []).some((a) => a.method !== "GET");

const isEmpty = (n) => !(n.reads || []).length && !(n.actions || []).length && !(n.children || []).length && !n.item && !(n.items || []).length;

export const ADD_VERBS = new Set(["add", "deploy", "join"]);   // a list's buttons that bring in something new

// rule 1-3 on one screen and everything below it; returns how many buttons left and how many fields went away
export function organizeScreen(node, tally = { moved: 0, fieldsGone: 0 }) {
  if (!node || typeof node !== "object") return tally;
  if (Array.isArray(node.actions)) {
    node.actions = node.actions.filter((a) => {
      const required = (a.form || []).filter((id) => !(id in (a.picks || {}))).length;   // a field picked from a list is a choice, not typing
      // on an item's own screen (a picked service, a known workflow) every button acts on that item
      const actsOnItem = (a.fills || []).length > 0 || node.screen === "item" || Boolean(node.picked);
      const adds = node.screen !== "item" && ADD_VERBS.has(a.label);
      if (required && !(actsOnItem || adds)) { tally.moved++; tally.fieldsGone += (a.form || []).length + (a.more || []).length; return false; }
      if (!(a.form || []).length && (a.more || []).length && !actsOnItem) {   // runs at once: the optional settings stay in all commands
        tally.fieldsGone += a.more.length;
        delete a.more;
        if (a.picks) { for (const k of Object.keys(a.picks)) if (!(a.form || []).includes(k)) delete a.picks[k]; if (!Object.keys(a.picks).length) delete a.picks; }
      }
      return true;
    });
    if (!node.actions.length) delete node.actions;
  }
  for (const k of ["children", "items"]) if (Array.isArray(node[k])) node[k].forEach((c) => organizeScreen(c, tally));
  if (node.item) organizeScreen(node.item, tally);
  // a fixed screen left with nothing to show or do (all its buttons needed typing) is not offered at all
  if (Array.isArray(node.children)) {
    const before = node.children.length;
    node.children = node.children.filter((c) => c.gap || !isEmpty(c));
    tally.emptied = (tally.emptied || 0) + before - node.children.length;
    if (!node.children.length) delete node.children;
  }
  return tally;
}

// rule 4: every command the backend can run (an action with a gateway path), grouped by its top-level word, each
// with all its fields and nothing filled in. label of a group: the top-level screen's label.
export function allCommands(rules, plugList, labelOf) {
  const byTop = new Map();
  // commands that change or check something; reads are shown on their screens, not run by hand (as in Control)
  for (const p of plugList.plugs.filter((x) => x.plug === "action" && (x.at || []).length && isCommand(x))) {
    const at = p.at[0].path, top = at.split(/[/:]/)[0];   // stack/raw/{name} and stack:build both belong to stack
    const name = (p.runs || p.id).replace(/^daegon\s+/, "");
    const [fills, form, more, picks] = rules.splitInputs(p, new Set(), null, null);
    const entry = { label: name, action: p.id, at, shows: rules.shows(p) };
    for (const [k, v] of [["fills", fills], ["form", form], ["more", more], ["picks", picks]])
      if (Array.isArray(v) ? v.length : Object.keys(v).length) entry[k] = v;
    (byTop.get(top) || byTop.set(top, []).get(top)).push(entry);
  }
  const children = [...byTop.entries()].map(([top, actions]) => ({
    label: labelOf(top), screen: "view", path: `commands/${top}`,
    actions: actions.sort((a, b) => (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)),
  }));
  return { label: "all commands", screen: "menu", path: "commands", all_commands: true, children };
}

export const labelFor = (labels) => (word) => (labels && labels[word]) || words(word);
