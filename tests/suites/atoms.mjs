// Atoms are atoms: the tokens, CSS only, one small file per kind, and nothing else in atoms/. The one exception is
// atoms/fonts/: the font files typography.css loads with @font-face (woff2 only), each with its license as .md.
// The designer, 2026-12-10: "atoms are the basic building blocks"; every value lives in exactly one file.
export const name = "atoms";

// each atom file and the prefix its tokens carry
export const KINDS = { "colors.css": "--color-", "typography.css": "--type-", "spacing.css": "--space-",
  "sizes.css": "--size-", "durations.css": "--duration-", "easings.css": "--ease-", "animations.css": null };

export function cases(t) {
  const out = [];
  const atomFiles = t.files.filter((f) => f.startsWith("atoms/") && !f.startsWith("atoms/fonts/"));
  const fontFiles = t.files.filter((f) => f.startsWith("atoms/fonts/"));
  const fail = (file, line, says, fix) => ({ file, line, says, fix });

  for (const f of atomFiles) {
    const base = f.slice("atoms/".length);
    out.push({ id: `atoms.kind.${base}`, about: `${f} is a known kind of atom`, check: () =>
      base === "main.css" || base in KINDS ? null
        : fail(f, 1, `${f} is not one of the atom kinds (${Object.keys(KINDS).join(", ")}, main.css)`,
          "give each kind of value its own file with one of those names, or ask the designer for a new kind") });
  }

  // a font the theme ships: a woff2 file, its license beside it, and typography.css loading it
  const typography = t.css.get("atoms/typography.css");
  const loaded = typography ? typography.rules.filter((r) => r.selector === "@font-face")
    .map((r) => ((r.decls.find(([k]) => k === "src") || [])[1] || "").match(/url\(["']?([^"')]+)["']?\)/)?.[1]).filter(Boolean) : [];
  for (const f of fontFiles) {
    const base = f.slice("atoms/fonts/".length);
    out.push({ id: `atoms.font.${base}`, about: `${f} is a font file or a font's license`, check: () => {
      if (base.endsWith(".woff2")) return loaded.includes(`fonts/${base}`) ? null
        : fail(f, 1, `${f} is shipped but typography.css never loads it`, `add an @font-face in atoms/typography.css with src: url("fonts/${base}"), or remove the file`);
      if (/-OFL\.md$|-LICENSE\.md$/.test(base)) return null;
      return fail(f, 1, `${f} is neither a woff2 font nor a font's license (<name>-OFL.md or <name>-LICENSE.md)`, "keep only fonts and their licenses in atoms/fonts/");
    } });
  }
  for (const u of loaded) {
    const stem = u.replace(/^fonts\//, "").replace(/-[^-]*\.woff2$/, "");
    out.push({ id: `atoms.font.loaded.${u}`, about: `the font typography.css loads (${u}) is in the theme with its license`, check: () =>
      !t.files.includes(`atoms/${u}`) ? fail("atoms/typography.css", 1, `atoms/typography.css loads ${u}, which is not in the theme`, "put the woff2 file in atoms/fonts/, or fix the path")
        : fontFiles.some((f) => f.startsWith(`atoms/fonts/${stem}-`) && f.endsWith(".md")) ? null
        : fail(`atoms/${u}`, 1, `atoms/${u} has no license beside it`, `add its license as atoms/fonts/${stem}-OFL.md (or -LICENSE.md): a shared theme must carry the font's terms`) });
  }

  const main = t.css.get("atoms/main.css");
  out.push({ id: "atoms.main.only_imports", about: "atoms/main.css only imports the atom files", check: () =>
    !main ? fail("atoms/main.css", 1, "atoms/main.css is missing", "create it with one @import per atom file")
      : main.rules.length ? fail("atoms/main.css", main.rules[0].line, "atoms/main.css holds values; it must only import", "move each value into the atom file of its kind")
      : null });
  for (const base of Object.keys(KINDS)) {
    out.push({ id: `atoms.main.imports.${base}`, about: `atoms/main.css imports ${base}`, check: () =>
      !main || !t.files.includes(`atoms/${base}`) ? null
        : main.imports.includes(base) ? null
        : fail("atoms/main.css", 1, `atoms/main.css does not import ${base}, so its tokens never load`, `add @import url("${base}");`) });
  }
  for (const imp of main ? main.imports : []) {
    out.push({ id: `atoms.main.exists.${imp}`, about: `atoms/main.css imports ${imp}, which exists`, check: () =>
      t.files.includes(`atoms/${imp}`) ? null : fail("atoms/main.css", 1, `atoms/main.css imports ${imp}, which does not exist`, "remove the line or create the file") });
  }

  for (const f of atomFiles.filter((f) => f !== "atoms/main.css")) {
    const parsed = t.css.get(f);
    if (!parsed) continue;   // not CSS: atoms.kind above already fails it
    for (const r of parsed.rules) {
      out.push({ id: `atoms.only_tokens.${f}:${r.line}`, about: `${f}:${r.line} holds only tokens`, check: () => {
        if (r.selector === ":root") return null;
        if (r.selector === "@font-face" && f === "atoms/typography.css") return null;   // loads a font the theme ships
        if (r.inKeyframes && f === "atoms/animations.css") return null;   // the movement types
        return fail(f, r.line, `${f} styles '${r.selector}': an atom file holds only tokens (:root { --name: value })`,
          "move that style into the molecule or organism that owns the element; keep only the value here");
      } });
      if (r.inKeyframes) out.push({ id: `atoms.keyframes.pure.${f}:${r.line}`, about: `a movement type holds no time or curve`, check: () => {
        const bad = r.decls.find(([p]) => /^(animation|transition)/.test(p));
        return bad ? fail(f, bad[2], `the movement type has '${bad[0]}' in it`, "keep only the movement; the component picks the duration and easing") : null;
      } });
    }
  }

  for (const [tok, defs] of t.tokens) {
    const first = defs[0];
    const base = first.file.slice("atoms/".length);
    out.push({ id: `atoms.prefix.${tok}`, about: `${tok} sits in the file of its kind`, check: () => {
      const want = KINDS[base];
      if (want === null) return defs.every((d) => d.at && /prefers-reduced-motion/.test(d.at)) ? null
        : fail(first.file, first.line, `${tok} is defined in ${first.file}, which holds movement types only`, "move it to the file of its kind");
      return want && !tok.startsWith(want) ? fail(first.file, first.line, `${tok} is in ${first.file}, whose tokens start with ${want}`, `rename it ${want}... or move it to the file of its kind`) : null;
    } });
    out.push({ id: `atoms.once.${tok}`, about: `${tok} is defined once`, check: () => {
      const plain = defs.filter((d) => !d.at);
      return plain.length > 1 ? fail(plain[1].file, plain[1].line, `${tok} is defined ${plain.length} times (${plain.map((d) => d.file + ":" + d.line).join(", ")})`, "keep one; every value lives in exactly one place") : null;
    } });
    out.push({ id: `atoms.refs.${tok}`, about: `${tok} refers only to tokens that exist`, check: () => {
      for (const d of defs) for (const m of d.value.matchAll(/var\((--[\w-]+)/g))
        if (!t.tokens.has(m[1])) return fail(d.file, d.line, `${tok} uses ${m[1]}, which no atom defines`, "define it in the atom file of its kind, or use one that exists");
      return null;
    } });
    out.push({ id: `atoms.used.${tok}`, about: `${tok} is used by something`, warn: true, check: () => {
      const users = [...t.text.entries()].filter(([f, txt]) => !(f.startsWith("atoms/") && txt.includes(tok + ":") && !txt.includes(`var(${tok}`)));
      const used = [...t.text.values()].some((txt) => txt.includes(`var(${tok})`) || txt.includes(`var(${tok},`));
      return used || users.length === 0 ? null : fail(first.file, first.line, `${tok} is defined but nothing uses it`, "use it, or remove it if the design no longer needs it");
    } });
  }
  return out;
}
