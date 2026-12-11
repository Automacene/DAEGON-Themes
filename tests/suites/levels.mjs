// Molecules are molecules, organisms are organisms (the designer, 2026-12-10: "atoms are the basic building blocks;
// molecules are clusters of atoms; organisms are complex systems containing atoms and molecules").
// What a component is built from is declared in theme.yaml (`uses:`), and the CSS must agree with it:
//   - a molecule uses nothing but atoms: no `uses`, and its CSS names no other component's class;
//   - an organism uses at least one molecule or organism, all of them declared, none above it in a loop;
//   - every class has one owner: the one component whose file has a rule that starts with it;
//   - a component touches another component's class only when it is built from it (in its `uses`): never sideways,
//     never upward;
//   - one rule about the same component, said the same way in three or more files, is said once, in that component.
// Shared states (`is-selected`, `is-on`...) belong to nobody, unless a component styles the state on its own.
import { classesIn } from "../lib/css.mjs";
export const name = "levels";

export function cases(t) {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const comps = [...t.components.values()];
  const ownerOf = (cls) => { const s = t.owners.get(cls); return s && s.size === 1 ? [...s][0] : null; };

  for (const c of comps) {
    const where = c.style || c.script;
    out.push({ id: `levels.folder.${c.name}`, about: `${c.name} sits in ${c.level}/`, check: () =>
      [c.style, c.script].filter(Boolean).every((p) => p.startsWith(c.level + "/")) ? null
        : fail("theme.yaml", 1, `${c.name} is listed as a ${c.level.slice(0, -1)} but its file is ${where}`, `move ${where} into ${c.level}/ (and its .ts too), and fix the path in theme.yaml`) });
    out.push({ id: `levels.file.${c.name}`, about: `${c.name}'s files exist`, check: () => {
      const missing = [c.style, c.script].filter((p) => p && !t.files.includes(p));
      return missing.length ? fail("theme.yaml", 1, `${c.name} names ${missing.join(", ")}, which does not exist`, "create the file or fix the path in theme.yaml") : null;
    } });
    out.push({ id: `levels.uses_known.${c.name}`, about: `everything ${c.name} uses exists`, check: () => {
      const unknown = c.uses.filter((u) => !t.components.has(u));
      return unknown.length ? fail("theme.yaml", 1, `${c.name} uses ${unknown.join(", ")}, which the theme does not have`, "fix the name, or make that component") : null;
    } });
    if (c.level === "molecules") out.push({ id: `levels.molecule_atoms_only.${c.name}`, about: `${c.name} is built from atoms only`, check: () =>
      c.uses.length ? fail("theme.yaml", 1, `${c.name} is a molecule but is built from ${c.uses.join(", ")}`, `a component made of other components is an organism: move ${c.name} to organisms/`) : null });
    if (c.level === "organisms") out.push({ id: `levels.organism_uses_some.${c.name}`, about: `${c.name} is built from smaller components`, check: () =>
      c.uses.length ? null : fail("theme.yaml", 1, `${c.name} is an organism but is built from no molecule or organism`, `a component made of atoms only is a molecule: move ${c.name} to molecules/ (or declare what it uses)`) });
    out.push({ id: `levels.no_loop.${c.name}`, about: `${c.name} is not built from itself`, check: () => {
      const seen = new Set(), stack = [...c.uses];
      while (stack.length) { const u = stack.pop(); if (u === c.name) return fail("theme.yaml", 1, `${c.name} is built from itself (through ${[...seen].join(", ") || "itself"})`, "break the loop: a component is built only from smaller ones"); if (seen.has(u) || !t.components.has(u)) continue; seen.add(u); stack.push(...t.components.get(u).uses); }
      return null;
    } });
  }

  for (const [cls, set] of t.owners) out.push({ id: `levels.one_owner.${cls}`, about: `.${cls} has one owner`, check: () =>
    set.size > 1 ? fail(t.components.get([...set][1]).style, 1, `.${cls} is defined in ${[...set].join(" and ")}: a class belongs to one component`, `keep its base rule in one of them; the other may only arrange it if it is built from it`) : null });

  // every selector that names another component's class
  const seenRule = new Map();   // "owner|prop|value" -> [files]
  for (const c of comps) {
    const parsed = c.style && t.css.get(c.style);
    if (!parsed) continue;
    for (const r of parsed.rules) {
      const foreign = [...new Set(classesIn(r.selector).map((k) => k.name))]
        .map((n) => [n, ownerOf(n)]).filter(([, o]) => o && o !== c.name);
      for (const [cls, owner] of foreign) {
        out.push({ id: `levels.touch.${c.style}:${r.line}:${cls}`, about: `${c.name} may touch .${cls}`, check: () => {
          const o = t.components.get(owner);
          if (c.level === "molecules") return fail(c.style, r.line, `${c.name} (a molecule) styles .${cls}, which belongs to ${owner} (${o.level.slice(0, -1)}): a molecule holds only atoms`,
            o.level === "organisms" ? `never style a bigger component from a smaller one; style the state on its own in ${c.name}, or move the rule to ${owner}` : `move the rule into ${owner}, or make ${c.name} an organism that uses ${owner}`);
          if (!c.uses.includes(owner)) return fail(c.style, r.line, `${c.name} styles .${cls}, which belongs to ${owner}, but ${c.name} is not built from ${owner}`, `move the rule into ${owner}, or add ${owner} to ${c.name}'s uses if it really contains it`);
          return null;
        } });
        for (const [prop, value] of r.decls) {
          const key = `${owner}|${cls}|${prop}|${value}`;
          if (!seenRule.has(key)) seenRule.set(key, []);
          seenRule.get(key).push(`${c.style}:${r.line}`);
        }
      }
    }
  }
  for (const [key, places] of seenRule) {
    const [owner, cls, prop, value] = key.split("|");
    out.push({ id: `levels.said_once.${cls}.${prop}`, about: `.${cls} ${prop} is said once`, check: () =>
      places.length >= 3 ? fail(places[0].split(":")[0], Number(places[0].split(":")[1]), `'.${cls} { ${prop}: ${value} }' is repeated in ${places.length} files (${places.join(", ")})`, `say it once, in ${owner}, on the shared state (for example '.is-selected .${cls}')`) : null });
  }
  return out;
}
