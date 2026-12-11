// Build a theme's TypeScript components into JavaScript the browser can run. Uses Node's own TypeScript support
// (module.stripTypeScriptTypes, Node 22.13+), so nothing is downloaded.
//   node AGENT_TOOLS/builder/build_components.mjs <theme folder>      e.g. daegon_terminal
// Reads every .ts in <theme>/molecules, organisms and types, and writes the same tree under <theme>/generated/
// (molecules/Button.ts -> generated/molecules/Button.js). Generated: edit the .ts, never the .js.
// A theme comes from a public library, so before building, each component is checked and refused (BC_E2) if it
// imports anything from outside its own theme folder, reaches the network (fetch, XMLHttpRequest, WebSocket), runs
// text as code (eval, new Function), or touches storage (localStorage, sessionStorage, indexedDB, document.cookie).
// Errors: BC_E1 no TypeScript found, BC_E2 a component refused, BC_E3 Node too old for TypeScript stripping.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join, relative, dirname, resolve } from "node:path";
import { stripTypeScriptTypes } from "node:module";

const FORBIDDEN = [
  [/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource|navigator\.sendBeacon/, "reaches the network"],
  [/\beval\s*\(|new\s+Function\s*\(|setTimeout\s*\(\s*["'`]/, "runs text as code"],
  [/localStorage|sessionStorage|indexedDB|document\.cookie/, "touches storage"],
  [/\bimport\s*\(/, "imports at run time"],
];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const theme = resolve(process.argv[2] || "daegon_terminal");
const FOLDERS = ["types", "molecules", "organisms"];
if (typeof stripTypeScriptTypes !== "function") { console.error("BC_E3 this Node cannot strip TypeScript (needs 22.13+)"); process.exit(3); }
const files = FOLDERS.flatMap((f) => { try { return walk(join(theme, f)); } catch { return []; } }).filter((f) => f.endsWith(".ts"));
if (!files.length) { console.error(`BC_E1 no TypeScript in ${theme}/molecules, organisms or types`); process.exit(1); }

const refused = [];
for (const file of files) {
  const code = readFileSync(file, "utf8");
  for (const [pattern, why] of FORBIDDEN) if (pattern.test(code)) refused.push(`${relative(theme, file)}: ${why}`);
  for (const m of code.matchAll(/from\s+["']([^"']+)["']/g)) {
    const target = resolve(dirname(file), m[1]);
    if (!m[1].startsWith(".") || !target.startsWith(theme + "/")) refused.push(`${relative(theme, file)}: imports ${m[1]} (outside the theme)`);
  }
}
if (refused.length) { console.error("BC_E2 refused:\n  " + refused.join("\n  ")); process.exit(2); }

for (const file of files) {
  const out = join(theme, "generated", relative(theme, file)).replace(/\.ts$/, ".js");
  mkdirSync(dirname(out), { recursive: true });
  const js = stripTypeScriptTypes(readFileSync(file, "utf8")).replace(/(from\s+["'][^"']+)\.ts(["'])/g, "$1.js$2");
  writeFileSync(out, "// GENERATED from " + relative(theme, file) + " by build_components.mjs: edit the .ts, not this file.\n" + js);
}
console.log(`built ${files.length} component(s) of ${relative(process.cwd(), theme) || theme} into generated/`);
