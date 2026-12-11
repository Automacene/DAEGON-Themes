// The test pipeline: every check from the backend tools to the designed theme, one case per token, rule, component,
// file and screen, so a failure always names its file, its line, what is wrong in plain words, and how to fix it.
// Raw Node, no framework.
//   node tests/run.mjs                    every suite on every theme (the build steps run too)  = npm test
//   node tests/run.mjs --quick            the fast suites only (atoms, values, levels, template, manifest, inline,
//                                         builder, outputs): under a second; what the watch and the editor hook run
//   node tests/run.mjs --theme NAME       one theme (default: every daegon_<name> folder at the top)
//   node tests/run.mjs --suite levels     one suite
//   node tests/run.mjs --watch            run quick again each time a theme or tool file changes   = npm run watch
//   node tests/run.mjs --json             the result as JSON on stdout (for the editor hook and other tools)
// Writes tests/output/results.yaml (read by the builder's test panel) and tests/output/report.md.
// Exit code 1 when any case failed. Warnings (unused tokens, mockup notes) are shown but never fail the run.
// Errors of the runner itself: TS_E1 no theme, TS_E2 a suite could not load, TS_E3 a case crashed (reported as a
// failure of that case, with its message).
import { existsSync, mkdirSync, readdirSync, statSync, watch, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import * as yamlIo from "../tools/yaml_io.mjs";
import { loadTheme } from "./lib/theme.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(HERE);
const OUT = join(HERE, "output");
const SUITES = ["build", "atoms", "values", "levels", "template", "manifest", "inline", "builder", "outputs", "reader", "units", "code", "repo",
  "security", "secrets", "contrast", "backends", "contract", "behaviour", "visual", "webkit", "selftest"];   // build first: the output checks read what it made

function args() {
  const a = { quick: false, json: false, watch: false, theme: null, suite: null, approve: false };
  const v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) {
    if (v[i] === "--quick") a.quick = true; else if (v[i] === "--json") a.json = true; else if (v[i] === "--watch") a.watch = true;
    else if (v[i] === "--theme") a.theme = v[++i]; else if (v[i] === "--suite") a.suite = v[++i];
    else if (v[i] === "--approve") a.approve = true;   // the visual suite: take the current look as the approved one
  }
  return a;
}

// every theme: the real ones at the top of the repo, and the test themes in tests/fixtures/themes/ (deliberately
// different looks that prove the system works for any theme). Each is { name, root }.
const FIXTURES = join(HERE, "fixtures", "themes");
const listThemes = (dir) => existsSync(dir) ? readdirSync(dir).filter((n) => /^daegon_[a-z0-9_]+$/.test(n) && statSync(join(dir, n)).isDirectory()).sort().map((n) => ({ name: n, root: join(dir, n) })) : [];
const themes = (only) => [...listThemes(REPO), ...listThemes(FIXTURES)].filter((t) => !only || t.name === only);

async function runOnce(a) {
  const started = Date.now();
  const results = { ran_at: new Date().toISOString(), mode: a.quick ? "quick" : "full", themes: [], passed: 0, failed: 0, warned: 0, skipped: 0, problems: [], warnings: [], suites: {} };
  const mods = [];
  for (const s of a.suite ? [a.suite] : SUITES) {
    try { mods.push(await import(join(HERE, "suites", `${s}.mjs`))); }
    catch (e) { results.problems.push({ suite: s, code: "TS_E2", file: `tests/suites/${s}.mjs`, line: 1, says: `the suite '${s}' could not load: ${e.message}`, fix: "fix that file" }); results.failed++; }
  }
  for (const { name, root } of themes(a.theme)) {
    let t;
    try { t = loadTheme(REPO, name, root); }
    catch (e) { results.problems.push({ suite: "load", code: "TS_E1", file: `${name}/theme.yaml`, line: 1, says: e.message, fix: "check the theme's theme.yaml" }); results.failed++; continue; }
    results.themes.push(name);
    for (const mod of mods) {
      if (a.quick && mod.slow) continue;
      if (mod.once && results.suites[mod.name]) continue;   // not about a theme: once per run
      const tally = results.suites[mod.name] || (results.suites[mod.name] = { passed: 0, failed: 0, warned: 0, skipped: 0 });
      let cases = [];
      try { cases = await mod.cases(t, { full: !a.quick, approve: a.approve }); }
      catch (e) { results.problems.push({ suite: mod.name, code: "TS_E2", file: `tests/suites/${mod.name}.mjs`, line: 1, says: `could not list its cases: ${e.message}`, fix: "fix the suite" }); results.failed++; tally.failed++; continue; }
      for (const c of cases) {
        if (c.skip) { results.skipped++; tally.skipped++; (results.skips ||= []).push({ theme: name, suite: mod.name, about: c.about }); continue; }
        let problem;
        try { problem = await c.check(); }
        catch (e) { problem = { file: `tests/suites/${mod.name}.mjs`, line: 1, says: `TS_E3 the case '${c.about}' crashed: ${e.message}`, fix: "fix the test or what it reads" }; }
        if (!problem) { results.passed++; tally.passed++; continue; }
        const entry = { theme: name, suite: mod.name, case: c.id, ...problem };
        if (c.warn) { results.warnings.push(entry); results.warned++; tally.warned++; }
        else { results.problems.push(entry); results.failed++; tally.failed++; }
      }
      if (mod.after) { try { await mod.after(t); } catch (e) { results.problems.push({ theme: name, suite: mod.name, code: "TS_E4", file: `tests/suites/${mod.name}.mjs`, line: 1, says: `could not clean up: ${e.message}`, fix: "fix the suite's after()" }); results.failed++; } }
    }
  }
  for (const mod of mods) if (mod.finish) { try { await mod.finish(); } catch {} }   // shared resources (the test browser)
  results.seconds = Number(((Date.now() - started) / 1000).toFixed(2));
  return results;
}

function write(results) {
  mkdirSync(OUT, { recursive: true });
  yamlIo.write(join(OUT, "results.yaml"), results, "The last test run (tests/run.mjs). Generated: do not edit.");
  const line = (p) => `- **${p.suite}** \`${p.file}:${p.line}\`: ${p.says}. Fix: ${p.fix}.`;
  const md = ["# Test report", "", `Run ${results.ran_at} (${results.mode}), themes: ${results.themes.join(", ") || "none"}.`, "",
    `**${results.passed + results.failed} cases: ${results.passed} passed, ${results.failed} failed**, ${results.warned} warnings, ${results.skipped} skipped, in ${results.seconds} s.`, "",
    "| suite | passed | failed | warnings |", "|---|---|---|---|",
    ...Object.entries(results.suites).map(([s, v]) => `| ${s} | ${v.passed} | ${v.failed} | ${v.warned} |`), "",
    `## Failures (${results.failed})`, "", ...(results.problems.length ? results.problems.map(line) : ["none"]), "",
    `## Warnings (${results.warned})`, "", ...(results.warnings.length ? results.warnings.map(line) : ["none"]), ""];
  writeFileSync(join(OUT, "report.md"), md.join("\n"));
}

function print(results) {
  const total = results.passed + results.failed;
  const head = `tests (${results.mode}): ${total} cases, ${results.passed} passed, ${results.failed} failed, ${results.warned} warnings${results.skipped ? `, ${results.skipped} skipped` : ""} - ${results.seconds} s`;
  console.log(results.failed ? `FAIL ${head}` : `PASS ${head}`);
  for (const p of results.problems.slice(0, 40)) console.log(`  FAIL ${p.suite.padEnd(8)} ${p.file}:${p.line}\n       ${p.says}\n       fix: ${p.fix}`);
  if (results.problems.length > 40) console.log(`  ... and ${results.problems.length - 40} more in tests/output/report.md`);
  for (const s of (results.skips || []).slice(0, 6)) console.log(`  skip ${s.suite.padEnd(8)} ${s.about}`);
  for (const w of results.warnings.slice(0, 8)) console.log(`  warn ${w.suite.padEnd(8)} ${w.file}:${w.line}  ${w.says}`);
  if (results.warnings.length > 8) console.log(`  ... ${results.warnings.length - 8} more warnings in tests/output/report.md`);
}

async function main() {
  const a = args();
  if (a.watch) {
    a.quick = true;
    const go = async () => { const r = await runOnce(a); write(r); console.clear(); print(r); console.log("\nwatching the themes and the build tools; Ctrl+C stops"); };
    await go();
    let timer = null;
    for (const d of [...themes(a.theme), "build", "tools", "tests/suites", "tests/lib"].filter((d) => existsSync(join(REPO, d))))
      watch(join(REPO, d), { recursive: true }, (_, f) => { if (f && /output|generated/.test(f)) return; clearTimeout(timer); timer = setTimeout(go, 200); });
    return;
  }
  const r = await runOnce(a);
  write(r);
  if (a.json) console.log(JSON.stringify({ passed: r.passed, failed: r.failed, warned: r.warned, problems: r.problems, seconds: r.seconds }));
  else print(r);
  // exit now: a suite that left a browser or a server open must never keep the run waiting (they are stopped on exit)
  process.exit(r.failed ? 1 : 0);
}

main();
