// Every look comes from the atoms: no colour, size or time written straight into a molecule, an organism or a
// template, and every token they name exists. The designer, 2026-12-10: a colour change is one line in atoms/colors.css.
export const name = "values";

// a raw value: a colour, or a length or time with a unit (0, 100% and unitless numbers are fine)
const RAW = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|(?<![\w-])(?!0(?:px|ms|s|rem|em|ch)\b)\d*\.?\d+(px|rem|em|ch|vh|vw|dvh|ms|s)\b/;

export function cases(t) {
  const out = [];
  const files = [...t.css.keys()].filter((f) => /^(molecules|organisms|templates)\//.test(f));
  for (const f of files) for (const r of t.css.get(f).rules) for (const [prop, value, line] of r.decls) {
    if (prop.startsWith("--")) {
      out.push({ id: `values.no_tokens_here.${f}:${line}`, about: `${f}:${line} defines no token`, check: () =>
        ({ file: f, line, says: `${f} defines the token ${prop}; tokens live only in atoms/`, fix: "move it to the atom file of its kind" }) });
      continue;
    }
    out.push({ id: `values.raw.${f}:${line}:${prop}`, about: `${f}:${line} ${prop} uses tokens only`, check: () => {
      const m = value.replace(/var\([^)]*\)/g, "").match(RAW);
      return m ? { file: f, line, says: `${f}:${line} writes '${m[0]}' straight into ${prop}`, fix: "use a token from atoms/ (add one there if the design needs a new value)" } : null;
    } });
    for (const v of value.matchAll(/var\((--[\w-]+)/g)) out.push({ id: `values.known.${f}:${line}:${v[1]}`, about: `${f}:${line} names ${v[1]}, which exists`, check: () =>
      t.tokens.has(v[1]) ? null : { file: f, line, says: `${f}:${line} uses ${v[1]}, which no atom defines`, fix: "use a token that exists, or add it to the atom file of its kind" } });
  }
  return out;
}
