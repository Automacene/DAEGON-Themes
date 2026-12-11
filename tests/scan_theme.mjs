// Scan a theme folder from someone else, anywhere on disk, before it is merged.
//   node tests/scan_theme.mjs <folder>          plain result; exit code 1 when anything fails
//   node tests/scan_theme.mjs <folder> --json   the result as JSON
// It runs the security suite plus the values, inline and manifest suites on that folder. The folder is never changed:
// the other suites see a plain copy (regular files only) inside a temporary repo that links this repo's build/ and
// tools/; the security suite reads the folder itself, so symbolic links, hidden files and sizes are judged as they are.
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadTheme } from "./lib/theme.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(HERE);
const MAX_COPY = 4 * 1024 * 1024;   // bigger files are stood in for by an empty file; the security suite sees their real size

const argv = process.argv.slice(2);
const json = argv.includes("--json");
const target = argv.find((a) => !a.startsWith("--"));
if (!target) { console.error("usage: node tests/scan_theme.mjs <theme folder> [--json]"); process.exit(2); }

const given = resolve(target);
let real;
try { real = realpathSync(given); if (!lstatSync(real).isDirectory()) throw new Error("not a folder"); }
catch (e) { console.error(`SCAN ${given}: cannot read it as a folder (${e.message})`); process.exit(2); }
const name = basename(real);

// a plain copy: folders and regular files only (links, devices and pipes are left out of the copy)
function copyPlain(src, dst, depth = 0) {
  mkdirSync(dst, { recursive: true });
  if (depth > 20) return;
  for (const n of readdirSync(src)) {
    const s = join(src, n), d = join(dst, n);
    let st; try { st = lstatSync(s); } catch { continue; }
    if (st.isDirectory()) copyPlain(s, d, depth + 1);
    else if (st.isFile()) { if (st.size <= MAX_COPY) copyFileSync(s, d); else writeFileSync(d, ""); }
  }
}
function listFiles(dir, rel = "", out = []) {
  for (const n of readdirSync(dir)) { const p = join(dir, n), r = rel ? `${rel}/${n}` : n; if (lstatSync(p).isDirectory()) listFiles(p, r, out); else out.push(r); }
  return out;
}

const tmp = mkdtempSync(join(tmpdir(), "scan-theme-"));
const problems = [], warnings = [];
let passed = 0, cases = 0;
try {
  for (const d of ["build", "tools"]) symlinkSync(join(REPO, d), join(tmp, d));
  copyPlain(real, join(tmp, name));
  let t, loadError = null;
  try { t = loadTheme(tmp, name); }
  catch (e) {
    loadError = e.message;
    // no usable theme.yaml: the security suite can still judge the files; the other suites need the manifest
    t = { repo: tmp, root: join(tmp, name), name, manifest: {}, files: listFiles(join(tmp, name)), css: new Map(), text: new Map(), components: new Map(), tokens: new Map(), owners: new Map(), byFile: new Map(), template: null };
    problems.push({ suite: "load", case: "load", file: `${name}/theme.yaml`, line: 1, says: `the theme could not be loaded: ${loadError}`, fix: "give the folder a valid theme.yaml (see daegon_terminal/theme.yaml)" });
  }
  const suites = loadError ? ["security"] : ["security", "values", "inline", "manifest"];
  for (const s of suites) {
    const mod = await import(join(HERE, "suites", `${s}.mjs`));
    let list = [];
    try { list = mod.cases(t, { root: real }); }
    catch (e) { problems.push({ suite: s, case: s, file: `${name}`, line: 1, says: `the ${s} checks could not run on this theme: ${e.message}`, fix: "the theme is malformed; read the message" }); continue; }
    for (const c of list) {
      if (c.skip) continue;
      if (/build\/builder\//.test(c.id)) continue;   // these judge this repo's builder, not the theme
      cases++;
      let p;
      try { p = c.check(); } catch (e) { p = { file: name, line: 1, says: `the check '${c.about}' crashed: ${e.message}`, fix: "the theme is malformed; read the message" }; }
      if (!p) { passed++; continue; }
      (c.warn ? warnings : problems).push({ suite: s, case: c.id, ...p });
    }
  }
} finally { rmSync(tmp, { recursive: true, force: true }); }

const failed = problems.length;
if (json) console.log(JSON.stringify({ theme: name, folder: real, cases, passed, failed, warned: warnings.length, problems, warnings }, null, 2));
else {
  console.log(`${failed ? "FAIL" : "PASS"} scan of ${name}: ${cases} checks, ${passed} passed, ${failed} failed, ${warnings.length} warnings`);
  for (const p of problems.slice(0, 200)) console.log(`  FAIL ${p.suite.padEnd(9)} ${p.file}:${p.line}\n       ${p.says}\n       fix: ${p.fix}`);
  if (problems.length > 200) console.log(`  ... and ${problems.length - 200} more`);
  for (const w of warnings.slice(0, 20)) console.log(`  warn ${w.suite.padEnd(9)} ${w.file}:${w.line}  ${w.says}`);
  console.log(failed ? "\nDo not merge this theme until every failure above is fixed." : "\nNo security or format problems found. (A clean scan is not a review: still read what the theme changes.)");
}
process.exit(failed ? 1 : 0);
