// The repo stays in order: only the agreed folders and files at the top, every theme its own daegon_<name> folder,
// no personal words in anything git would publish, and the agents' copies of the skills and hooks in step.
import { spawnSync } from "node:child_process";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
export const name = "repo";
export const once = true;   // about the repo, not a theme
export const slow = true;

const TOP_DIRS = new Set([".git", ".github", ".claude", "NOTES", "AGENT_TOOLS", "build", "tools", "tests", "node_modules"]);
const TOP_FILES = new Set(["README.md", "LICENSE", "LICENSE.md", ".gitignore", ".gitattributes", "package.json", "package-lock.json"]);

export function cases(t) {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  for (const n of readdirSync(t.repo)) {
    const dir = statSync(join(t.repo, n)).isDirectory();
    out.push({ id: `repo.top.${n}`, about: `'${n}' belongs at the top`, check: () => {
      if (dir && (TOP_DIRS.has(n) || /^daegon_[a-z0-9_]+$/.test(n))) return null;
      if (!dir && TOP_FILES.has(n)) return null;
      return fail(n, 1, `'${n}' at the top of the repo is not in the agreed layout`, dir ? "move it into build/, tools/, tests/ or AGENT_TOOLS/, or name a theme daegon_<name>; a new top folder needs the designer's yes" : "notes go in NOTES/, scripts in build/ or tools/");
    } });
  }
  out.push({ id: "repo.no_personal_words", about: "no personal words in anything git would publish", check: () => {
    const r = spawnSync("node", ["tools/scrub_repo.mjs"], { cwd: t.repo, encoding: "utf8" });
    return r.status === 0 ? null : fail("tools/scrub_repo.mjs", 1, `personal words found: ${r.stdout.trim().split("\n").slice(0, 3).join(" / ")}`, "run node tools/scrub_repo.mjs --fix, then check the changes");
  } });
  out.push({ id: "repo.agent_copies", about: "the agents' copies of the skills and hooks match the originals", check: () => {
    const r = spawnSync("node", ["AGENT_TOOLS/sync_tools.mjs", "--check"], { cwd: t.repo, encoding: "utf8" });
    if (r.status === 0) return null;
    if (/ST_E\d/.test(r.stdout) && !/DIFFERS/.test(r.stdout)) return null;   // no originals on this machine (another agent's clone)
    return fail("AGENT_TOOLS/mirrors.yaml", 1, `copies out of step: ${r.stdout.split("\n").filter((l) => /DIFFERS/.test(l)).slice(0, 3).join(" / ")}`, "run npm run sync");
  } });
  return out;
}
