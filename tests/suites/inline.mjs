// No inline styling anywhere a component is used (the designer, 2026-12-10): a look is a token (atoms/) or a component
// (molecules/, organisms/), never written on the spot. This finds every way a style can be written inline:
//   markup   a style="..." attribute, a <style> block, or a <font>/<center>-style tag, in any theme or builder page;
//   code     element.style..., setAttribute("style"), cssText, insertRule, or markup with style= built in a string,
//            in the theme's components (.ts and generated .js) and in the builder;
//   CSS      a rule outside atoms/, molecules/, organisms/ and the template (a stray stylesheet in the theme).
// The builder's own marks for missing components (build/builder/missing.css) are the builder's, not a theme's look.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
export const name = "inline";

const MARKUP = [/\sstyle\s*=\s*["']/i, /<style[\s>]/i, /<(font|center|big|small|strike|tt|b|i|u)\b[^>]*>/i];
const CODE = [/\.style\.[a-zA-Z]+\s*=/, /\.style\s*=/, /setAttribute\(\s*["']style["']/, /\.cssText\b/, /\binsertRule\(/, /style\s*=\s*\\?["'][^"']*:/];

export function cases(t) {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const scan = (label, rel, abs, patterns, kind) => {
    let text;
    try { text = readFileSync(abs, "utf8"); }
    catch { out.push({ id: `inline.${kind}.${label}`, about: `${label} can be read to check for inline style`, check: () => fail(rel, 1, `${rel} cannot be read, so it cannot be checked for inline style`, "restore the file, or remove it from this list if it is gone for good") }); return; }
    const lines = text.split("\n");
    out.push({ id: `inline.${kind}.${label}`, about: `${label} has no inline style`, check: () => {
      for (let i = 0; i < lines.length; i++) {
        if (/^\s*(\/\/|\*|\/\*|<!--)/.test(lines[i])) continue;   // a comment that talks about it
        for (const p of patterns) { const m = lines[i].match(p); if (m) return fail(rel, i + 1, `${rel}:${i + 1} writes a style inline: '${m[0].trim()}'`,
          kind === "markup" ? "give the element a class from a component (molecules/ or organisms/), and put the look in that component's CSS"
            : "set a class the theme owns (or a state class such as is-selected) instead of a style; the look lives in the component's CSS"); }
      }
      return null;
    } });
  };
  // the theme: markup, components, generated code
  for (const f of t.files) {
    const abs = join(t.root, f);
    if (f.endsWith(".html") && !f.startsWith("mockup/")) scan(`${t.name}/${f}`, `${t.name}/${f}`, abs, MARKUP, "markup");
    if (/^(molecules|organisms|types|generated)\/.+\.(ts|js)$/.test(f)) scan(`${t.name}/${f}`, `${t.name}/${f}`, abs, CODE, "code");
    if (f.endsWith(".css") && !/^(atoms|molecules|organisms|templates|mockup)\//.test(f))
      out.push({ id: `inline.stray_css.${f}`, about: `${f} is not a stray stylesheet`, check: () =>
        fail(`${t.name}/${f}`, 1, `${f} is a stylesheet outside the atomic folders`, "put tokens in atoms/, a component's look in its own file in molecules/ or organisms/, regions in the template") });
  }
  // the approved mockups are the designer's reference: inline styles there are reported as warnings, not failures
  for (const f of t.files.filter((f) => f.startsWith("mockup/") && f.endsWith(".html")))
    out.push({ ...{ id: `inline.mockup.${f}`, about: `${f} has no inline style`, warn: true }, check: () => {
      const text = readFileSync(join(t.root, f), "utf8"); const m = text.match(MARKUP[0]);
      return m ? fail(`${t.name}/${f}`, text.slice(0, m.index).split("\n").length, `the mockup ${f} has an inline style`, "the mockup is the reference: use the theme's classes there too") : null;
    } });
  // the builder: it only ever sets classes and text
  let listed = [];
  try { listed = readdirSync(join(t.repo, "build/builder")).filter((f) => /\.(js|html)$/.test(f)); } catch { /* the named files then fail below */ }
  for (const f of new Set(["index.html", "draw.js", "navigate.js", "from_blueprint.js", "load_theme.js", "live.js", ...listed])) {
    const rel = `build/builder/${f}`, abs = join(t.repo, rel);
    scan(rel, rel, abs, f.endsWith(".html") ? MARKUP : CODE, f.endsWith(".html") ? "markup" : "code");
  }
  return out;
}
