// Every script and data file of the project reads: each .mjs/.js parses (node --check), each .py compiles, each
// .yaml loads, and every script names the error codes it can raise. One case per file, so a broken file is named.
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

export function cases(t) {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const files = ["build", "tools", "tests", "AGENT_TOOLS", t.name].flatMap((d) => { try { return walk(join(t.repo, d)); } catch { return []; } });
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
    out.push({ id: `code.error_codes.${rel}`, about: `${rel} names its error codes`, warn: true, check: () => {
      const text = readFileSync(f, "utf8");
      const throws = /throw new Error|process\.exit\([1-9]|console\.(log|error)\(`?[A-Z]{2}_E/.test(text);
      return !throws || /[A-Z]{2}_E\d/.test(text) ? null : fail(rel, 1, `${rel} can fail but names no error code (XX_E1...)`, "give each failure a short code and say it in the message, so one error never takes hours to find");
    } });
  }
  return out;
}
