// Walk a blueprint (version 3) and list what it places, for Check. Reads only.
// Each screen may carry reads and actions (entries). An entry places its command plug at one tree path (`at`), and
// its input plugs in `fills` (filled by a pick), `form` and `more` (asked behind the button) or `filters` (a read's
// leftovers), and its readouts in `shows`. A list's known items (`items`, e.g. our workflow files) are copies of the
// list's item screen: only what is their own (the workflow's Run) is counted, so the copies do not count as twice.

export const entries = (node) => [...(node.reads || []).map((e) => ["read", e]), ...(node.actions || []).map((e) => ["action", e])];
const plugOf = (e) => e.action ?? e.read;

// every command placed in a screen and the screens under it (an item screen and its copies' fixed parts)
export function subtreePlugs(node) {
  const out = entries(node).map(([, e]) => plugOf(e));
  for (const c of [...(node.children || []), ...(node.item ? [node.item] : [])]) if (!c.gap) out.push(...subtreePlugs(c));
  return out;
}

// visit(node, path, ownEntries) for every screen; navigation goes through children, item and items
export function walk(node, path, visit, templatePlugs = new Set()) {
  visit(node, path, entries(node).filter(([, e]) => !templatePlugs.has(plugOf(e))));
  const here = [...path, node];
  for (const c of node.children || []) if (!c.gap) walk(c, here, visit, templatePlugs);
  if (node.item) {
    walk(node.item, here, visit, templatePlugs);
    const mine = new Set(subtreePlugs(node.item));
    for (const g of node.items || []) walk(g, here, visit, mine);
  }
}

export const inputsOf = (e) => ({ fills: e.fills || [], form: e.form || [], more: e.more || [], filters: e.filters || [] });
