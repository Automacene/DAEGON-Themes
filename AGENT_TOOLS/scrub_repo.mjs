// Check, or clean, the repo for personal words before anything is committed (rules: AGENT_TOOLS/local/scrub.yaml,
// which git ignores). Raw Node.
//   node AGENT_TOOLS/scrub_repo.mjs           list every file git would commit that still holds a personal word (exit 1)
//   node AGENT_TOOLS/scrub_repo.mjs --fix     apply the rules to those files in place, then list again
// Files are the ones `git ls-files --cached --others --exclude-standard` gives (tracked plus new, minus ignored).
// The skill and hook copies are cleaned by sync_tools.mjs as it writes them; --fix cleans them too.
// Errors: SC_E1 no rules file (nothing can be checked), SC_E2 git not available.
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isText, load, RULES_FILE, scrub } from "./scrub.mjs";

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));

function main() {
  const rules = load();
  if (!rules.length) { console.log(`SC_E1 no rules in ${RULES_FILE}: write the words to keep out there first`); return 2; }
  const git = spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: REPO, encoding: "utf8" });
  if (git.status !== 0) { console.log(`SC_E2 git ls-files failed: ${git.stderr.trim()}`); return 2; }
  const files = git.stdout.split("\n").filter(Boolean).filter((f) => isText(f) && existsSync(join(REPO, f)));
  const dirty = () => files.filter((f) => { const t = readFileSync(join(REPO, f), "utf8"); return scrub(t, rules) !== t; });
  if (process.argv.includes("--fix")) {
    const fixed = dirty();
    for (const f of fixed) writeFileSync(join(REPO, f), scrub(readFileSync(join(REPO, f), "utf8"), rules));
    console.log(`cleaned ${fixed.length} file(s)`);
  }
  const left = dirty();
  console.log(left.length ? `${left.length} file(s) still hold personal words:\n  ${left.join("\n  ")}` : `clean: ${files.length} files checked, no personal words`);
  return left.length ? 1 : 0;
}

process.exitCode = main();
