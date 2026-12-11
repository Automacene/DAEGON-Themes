// The test pipeline: every check from the backend tools to the designed theme, one case per token, rule, component,
// file and screen, so a failure always names its file, its line, what is wrong in plain words, and how to fix it.
// Raw Node, no framework.
//   node tests/run.mjs                    every suite on every theme (the build steps run too)  = npm test
//   node tests/run.mjs --quick            every suite not marked slow (atoms, values, levels, template, manifest,
//                                         inline, builder, outputs, reader, units, secrets, security, contrast); what
//                                         the watch and the editor hook run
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

// every theme: each daegon_<name> folder at the top of the repo. Each is { name, root }.
const listThemes = (dir) => existsSync(dir) ? readdirSync(dir).filter((n) => /^daegon_[a-z0-9_]+$/.test(n) && statSync(join(dir, n)).isDirectory()).sort().map((n) => ({ name: n, root: join(dir, n) })) : [];
const themes = (only) => listThemes(REPO).filter((t) => !only || t.name === only);

async function runOnce(a) {
  const started = Date.now();
  const results = { ran_at: new Date().toISOString(), mode: a.quick ? "quick" : "full", themes: [], passed: 0, failed: 0, warned: 0, skipped: 0, problems: [], warnings: [], notices: [], skips: [], suites: {} };
  const mods = [];
  for (const s of a.suite ? [a.suite] : SUITES) {
    try { mods.push(await import(join(HERE, "suites", `${s}.mjs`))); }
    catch (e) { results.problems.push({ suite: s, code: "TS_E2", file: `tests/suites/${s}.mjs`, line: 1, says: `the suite '${s}' could not load: ${e.message}`, fix: "fix that file" }); results.failed++; }
  }
  const chosen = themes(a.theme);
  if (!chosen.length) {   // TS_E1: nothing to run on (a --theme that is not a folder at the top, or no theme at all)
    const have = listThemes(REPO).map((t) => t.name);
    results.problems.push({ suite: "load", code: "TS_E1", file: a.theme ? `${a.theme}/theme.yaml` : "daegon_<name>/theme.yaml", line: 1,
      says: a.theme ? `TS_E1 no theme '${a.theme}': there is no folder with that name at the top of the repo (themes here: ${have.join(", ") || "none"})` : "TS_E1 no theme: there is no daegon_<name> folder at the top of the repo",
      fix: a.theme ? "use --theme with one of the names above, or leave it out to run every theme" : "make a theme (skill daegon-themes-new-theme)" });
    results.failed++;
  }
  for (const { name, root } of chosen) {
    let t;
    try { t = loadTheme(REPO, name, root); }
    catch (e) { results.problems.push({ suite: "load", code: "TS_E1", file: `${name}/theme.yaml`, line: 1, says: e.message, fix: "check the theme's theme.yaml" }); results.failed++; continue; }
    results.themes.push(name);
    for (const mod of mods) {
      if (a.quick && mod.slow) { if (a.suite && !results.notices.some((n) => n.includes(`'${mod.name}'`))) results.notices.push(`the suite '${mod.name}' is slow, so --quick skipped it: nothing was checked (leave --quick out)`); continue; }
      if (mod.once && results.suites[mod.name]) continue;   // not about a theme: once per run
      const tally = results.suites[mod.name] || (results.suites[mod.name] = { passed: 0, failed: 0, warned: 0, skipped: 0 });
      let cases = [];
      try { cases = await mod.cases(t, { full: !a.quick, approve: a.approve }); }
      catch (e) { results.problems.push({ suite: mod.name, code: "TS_E2", file: `tests/suites/${mod.name}.mjs`, line: 1, says: `could not list its cases: ${e.message}`, fix: "fix the suite" }); results.failed++; tally.failed++; continue; }
      if (a.suite && !cases.length) results.notices.push(`the suite '${mod.name}' made 0 cases for ${name}: nothing was checked`);
      for (const c of cases) {
        if (c.skip) { results.skipped++; tally.skipped++; results.skips.push({ theme: name, suite: mod.name, case: c.id, about: c.about, reason: typeof c.skip === "string" ? c.skip : (String(c.about).match(/skipped: (.*)\)\s*$/) || [])[1] || "no reason given" }); continue; }
        let problem;
        try { problem = await c.check(); }
        catch (e) { problem = { file: `tests/suites/${mod.name}.mjs`, line: 1, says: `TS_E3 the case '${c.about}' crashed: ${e.message}`, fix: "fix the test or what it reads" }; }
        if (!problem) { results.passed++; tally.passed++; continue; }
        const entry = { theme: name, suite: mod.name, case: c.id, ...problem };
        if (c.warn) { results.warnings.push(entry); results.warned++; tally.warned++; }
        else { results.problems.push(entry); results.failed++; tally.failed++; }
      }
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
    `## Warnings (${results.warned})`, "", ...(results.warnings.length ? results.warnings.map(line) : ["none"]), "",
    `## Skipped (${results.skipped})`, "", ...(results.skips.length ? results.skips.map((k) => `- **${k.suite}** ${k.case} (${k.theme}): ${k.reason}`) : ["none"]), "",
    ...(results.notices.length ? [`## Notices (${results.notices.length})`, "", ...results.notices.map((n) => `- ${n}`), ""] : [])];
  writeFileSync(join(OUT, "report.md"), md.join("\n"));
}

function print(results) {
  const total = results.passed + results.failed;
  const head = `tests (${results.mode}): ${total} cases, ${results.passed} passed, ${results.failed} failed, ${results.warned} warnings${results.skipped ? `, ${results.skipped} skipped` : ""} - ${results.seconds} s`;
  console.log(results.failed ? `FAIL ${head}` : `PASS ${head}`);
  for (const p of results.problems.slice(0, 40)) console.log(`  FAIL ${p.suite.padEnd(8)} ${p.file}:${p.line}\n       ${p.says}\n       fix: ${p.fix}`);
  if (results.problems.length > 40) console.log(`  ... and ${results.problems.length - 40} more in tests/output/report.md`);
  for (const n of results.notices) console.log(`  note ${n}`);
  for (const s of results.skips.slice(0, 6)) console.log(`  skip ${s.suite.padEnd(8)} ${s.about}`);
  if (results.skips.length > 6) console.log(`  ... ${results.skips.length - 6} more skips, with their reasons, in tests/output/report.md`);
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
  if (a.json) console.log(JSON.stringify({ passed: r.passed, failed: r.failed, warned: r.warned, skipped: r.skipped, skips: r.skips, notices: r.notices, problems: r.problems, seconds: r.seconds }));
  else print(r);
  // exit now: a suite that left a browser or a server open must never keep the run waiting (they are stopped on exit)
  process.exit(r.failed ? 1 : 0);
}

main();
