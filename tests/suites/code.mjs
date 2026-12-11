// Every script and data file of the project reads: each .mjs/.js parses (node --check), each .py compiles, each
// .yaml loads, and every script that can fail names its error codes in its header (the first 40 lines). One case per
// file, so a broken file is named. The files of build/, tools/, tests/ and AGENT_TOOLS/ belong to the repo, so their
// cases are made once (with the first theme); the theme's own folder is checked for every theme.
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import * as yamlIo from "../../tools/yaml_io.mjs";
export const name = "code";
export const slow = true;   // one node process per script: skipped by --quick

const SKIP = new Set(["node_modules", ".git", "output", "NOTES", ".claude", "generated", "local"]);
function walk(dir, out = []) {
  for (const n of readdirSync(dir)) {
    if (SKIP.has(n) || n.startsWith(".") && n !== ".gitignore") continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

// the script can fail (a throw, a non-zero exit, a coded message) but its first 40 lines name no error code (XX_E1...)
export const failsWithoutCodes = (text) =>
  /throw new Error|process\.exit\([1-9]|process\.exitCode\s*=\s*[1-9]|console\.(log|error)\(`?[A-Z]{2}_E/.test(text) && !/[A-Z]{2}_E\d/.test(text.split("\n").slice(0, 40).join("\n"));

export function cases(t) {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const shared = readdirSync(t.repo).filter((n) => /^daegon_[a-z0-9_]+$/.test(n)).sort()[0] === t.name;   // the repo's own files: once
  const files = [...(shared ? ["build", "tools", "tests", "AGENT_TOOLS"] : []), t.name].flatMap((d) => { try { return walk(join(t.repo, d)); } catch { return []; } });
  const scripts = files.filter((f) => /\.(mjs|js)$/.test(f) && !f.includes("/mockup/"));
  // one node process checks them all (fast); a failure is then pinned to its file
  for (const f of scripts) {
    const rel = relative(t.repo, f);
    out.push({ id: `code.parses.${rel}`, about: `${rel} parses`, check: () => {
      const r = spawnSync("node", ["--check", f], { encoding: "utf8" });
      if (r.status === 0) return null;
      const m = r.stderr.match(/:(\d+)\n/);
      return fail(rel, m ? Number(m[1]) : 1, `${rel} does not parse: ${r.stderr.split("\n").find((l) => /Error/.test(l)) || r.stderr.split("\n")[0]}`, "fix the syntax at that line");
    } });
  }
  for (const f of files.filter((f) => f.endsWith(".py"))) {
    const rel = relative(t.repo, f);
    out.push({ id: `code.compiles.${rel}`, about: `${rel} compiles`, check: () => {
      const r = spawnSync("python3", ["-I", "-c", "import ast,sys; ast.parse(open(sys.argv[1]).read())", f], { encoding: "utf8" });
      return r.status === 0 ? null : fail(rel, 1, `${rel} does not compile: ${r.stderr.trim().split("\n").pop()}`, "fix the syntax");
    } });
  }
  for (const f of files.filter((f) => /\.ya?ml$/.test(f))) {
    const rel = relative(t.repo, f);
    out.push({ id: `code.yaml.${rel}`, about: `${rel} is valid YAML`, check: () => {
      try { yamlIo.read(f); return null; } catch (e) { return fail(rel, Number((String(e.message).match(/line (\d+)/) || [])[1] || 1), `${rel} is not valid YAML: ${String(e.message).split("\n")[0]}`, "fix the YAML at that line (indentation, a missing colon or quote)"); }
    } });
  }
  for (const f of scripts.filter((f) => /\/(build|tools)\//.test(f) && /\.mjs$/.test(f))) {
    const rel = relative(t.repo, f);
    out.push({ id: `code.error_codes.${rel}`, about: `${rel} names its error codes in its header`, check: () =>
      failsWithoutCodes(readFileSync(f, "utf8")) ? fail(rel, 1, `${rel} can fail but its first 40 lines name no error code (XX_E1...)`, "list each failure's short code in the header comment and say it in the message, so one error never takes hours to find") : null });
  }
  // the rule proves itself on known text
  for (const [what, text, flagged] of [
    ["a script that exits 1 and names no code", "// does a thing\nprocess.exit(1);\n", true],
    ["a script that throws and names no code", "export function f() { throw new Error('x'); }\n", true],
    ["a script that sets exitCode and names no code", "process.exitCode = 2;\n", true],
    ["a script whose code is named only far below its header", "\n".repeat(60) + "console.log('XX_E1 bad');\nprocess.exit(1);\n", true],
    ["a script that names its code in its header", "// Errors: XX_E1 the input is missing\nprocess.exit(1);\n", false],
    ["a script that cannot fail", "console.log('hi');\n", false],
  ]) out.push({ id: `code.error_codes.judges.${what}`, about: `the error-codes rule ${flagged ? "flags" : "passes"} ${what}`, check: () =>
    failsWithoutCodes(text) === flagged ? null : fail("tests/suites/code.mjs", 1, `the error-codes rule ${flagged ? "passes" : "flags"} ${what}`, "fix failsWithoutCodes() in tests/suites/code.mjs") });
  return out;
}
