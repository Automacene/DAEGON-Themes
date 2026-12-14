// Unit tests for the CSS reader every other suite stands on (tests/lib/css.mjs): known input, exact expected output.
// Each case was written by first making the reader fail on it (the designer, 2026-12-10: create the fail first, then
// refine the test around it until it is reliable). The @import case is the bug the self-test found: a value after
// the @import lines was read as part of an import and slipped through.
import { classesIn, read, subjectOf } from "../lib/css.mjs";
export const name = "reader";

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const CASES = [
  ["a plain rule", ".a { color: red; }", (r) => r.rules.length === 1 && r.rules[0].selector === ".a" && eq(r.rules[0].decls.map((d) => d.slice(0, 2)), [["color", "red"]])],
  ["two declarations", ".a { color: red; margin: 0 }", (r) => r.rules[0].decls.length === 2],
  ["line numbers", "\n\n.a {\n  color: red;\n}", (r) => r.rules[0].line === 3 && r.rules[0].decls[0][2] === 4],
  ["comments are removed but keep their lines", "/* x\n y */\n.a { color: red; }", (r) => r.rules.length === 1 && r.rules[0].line === 3],
  ["a rule after @import lines (the bug the self-test found)", '@import url("a.css");\n@import url("b.css");\n:root { --x: 1px; }', (r) => r.rules.length === 1 && r.rules[0].selector === ":root" && eq(r.imports, ["a.css", "b.css"])],
  ["@keyframes are known and their steps marked", "@keyframes fade { from { opacity: 0; } to { opacity: 1; } }", (r) => eq(r.keyframes, ["fade"]) && r.rules.length === 2 && r.rules.every((x) => x.inKeyframes)],
  ["a rule inside @media knows it", "@media (prefers-reduced-motion: reduce) { :root { --d: 0ms; } }", (r) => r.rules.length === 1 && /reduced-motion/.test(r.rules[0].at)],
  ["a rule after @media is outside it", "@media (x) { .a { color: red; } }\n.b { color: blue; }", (r) => r.rules[1].selector === ".b" && r.rules[1].at === null],
  ["a value with a colon inside (the property name)", ".a { background: url(data:image/png;base64,AA); }", (r) => r.rules[0].decls[0][0] === "background"],
  // a ';' inside brackets or quotes is part of the value (the reader's limit found by the audit of 2026-12-10, fixed)
  ["a value with a ';' inside url() (the whole value)", ".a { background: url(data:image/png;base64,AA); }", (r) => r.rules[0].decls[0][1] === "url(data:image/png;base64,AA)"],
  ["@font-face is read as a rule with its declarations, and the next rule is outside it", "@font-face { font-family: \"X\"; src: url(\"fonts/x.woff2\") format(\"woff2\"); }\n.b { color: blue; }", (r) => r.rules[0].selector === "@font-face" && r.rules[0].decls.some(([k, v]) => k === "src" && /fonts\/x\.woff2/.test(v)) && r.rules[1].selector === ".b" && r.rules[1].at === null],
  ["several selectors", ".a, .b .c { color: red; }", (r) => r.rules[0].selector === ".a, .b .c"],
  ["classes and which start their part", null, () => eq(classesIn(".a.b .c, .d").map((k) => [k.name, k.base]), [["a", true], ["b", false], ["c", false], ["d", true]])],
  ["the subject of a selector part", null, () => subjectOf(".row.is-selected .caret") === "caret" && subjectOf(".a > .b") === "b" && subjectOf(".a") === "a"],
  ["an empty file", "", (r) => r.rules.length === 0 && r.imports.length === 0],
];

export function cases() {
  return CASES.map(([what, css, ok, warn]) => ({ id: `reader.${what}`, warn: warn || undefined, about: `the CSS reader handles ${what}`, check: () => {
    let r;
    try { r = css === null ? null : read(css); } catch (e) { return { file: "tests/lib/css.mjs", line: 1, says: `the CSS reader crashed on ${what}: ${e.message}`, fix: "fix the reader" }; }
    return ok(r) ? null : { file: "tests/lib/css.mjs", line: 1, says: `the CSS reader got ${what} wrong`, fix: "fix the reader; every suite reads CSS through it" };
  } }));
}
