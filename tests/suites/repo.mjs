// The repo stays in order: only the agreed folders and files at the top, every theme its own daegon_<name> folder,
// no personal words in anything git would publish, and the agents' copies of the skills and hooks in step.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
export const name = "repo";
export const once = true;   // about the repo, not a theme
export const slow = true;

const TOP_DIRS = new Set([".git", ".github", ".claude", "NOTES", "AGENT_TOOLS", "build", "tools", "tests", "node_modules"]);
const TOP_FILES = new Set(["README.md", "LICENSE", "LICENSE.md", ".gitignore", ".gitattributes", "package.json", "package-lock.json"]);

// the verdict on one run of AGENT_TOOLS/sync_tools.mjs --check: null when fine, else the failure. The ONLY failure that
// passes is "the originals are not on this machine" (ST_E2 for every missing folder, nothing else printed as a problem).
export function judgeSync(r) {
  const fail = (says, fix) => ({ file: "AGENT_TOOLS/mirrors.yaml", line: 1, says, fix });
  if (r.status === 0) return null;
  const out = `${r.stdout || ""}`;
  const lines = out.split("\n").filter((l) => /^(ST_E\d|DIFFERS)/.test(l));
  if (r.status === 1 && lines.length && lines.every((l) => l.startsWith("ST_E2"))) return null;   // no originals on this machine (another agent's clone)
  const differs = lines.filter((l) => l.startsWith("DIFFERS"));
  if (differs.length) return fail(`copies out of step: ${differs.slice(0, 3).join(" / ")}`, "run npm run sync");
  return fail(`the sync check failed (exit ${r.status}): ${(lines[0] || out.trim().split("\n")[0] || String(r.stderr || (r.error && r.error.message) || "no output")).slice(0, 160)}`, "run node AGENT_TOOLS/sync_tools.mjs --check and read what it says");
}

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
  // both need files that live only on the designer's machine, on purpose: the private word list (tools/local/, never
  // published) and the skill originals (~/.claude/). Without them (a GitHub runner, someone's clone) they are skipped.
  const noWords = !existsSync(join(t.repo, "tools", "local", "scrub.yaml")) && "the private word list (tools/local/scrub.yaml) is only on the designer's machine";
  const noOriginals = !existsSync(join(homedir(), ".claude", "skills", "daegon-themes")) && "the skill originals (~/.claude/skills/) are only on the designer's machine";
  out.push({ id: "repo.no_personal_words", about: `no personal words in anything git would publish${noWords ? ` (skipped: ${noWords})` : ""}`, skip: noWords || undefined, check: () => {
    const r = spawnSync("node", ["tools/scrub_repo.mjs"], { cwd: t.repo, encoding: "utf8" });
    return r.status === 0 ? null : fail("tools/scrub_repo.mjs", 1, `personal words found: ${r.stdout.trim().split("\n").slice(0, 3).join(" / ")}`, "run node tools/scrub_repo.mjs --fix, then check the changes");
  } });
  out.push({ id: "repo.agent_copies", about: `the agents' copies of the skills and hooks match the originals${noOriginals ? ` (skipped: ${noOriginals})` : ""}`, skip: noOriginals || undefined, check: () => {
    const r = spawnSync("node", ["AGENT_TOOLS/sync_tools.mjs", "--check"], { cwd: t.repo, encoding: "utf8" });
    return judgeSync(r);
  } });
  // the rule that judges the sync check proves itself on known answers: only "the originals are not on this machine"
  // may pass; every other failure (the list unreadable, a copy that differs, the tool crashing or not starting) fails
  const SAMPLES = [
    ["a clean check", { status: 0, stdout: "SAME  a\nSAME  b\n" }, true],
    ["no originals on this machine", { status: 1, stdout: "ST_E2 missing: /home/x/.claude/skills/daegon-themes\n" }, true],
    ["a copy that differs", { status: 1, stdout: "DIFFERS  AGENT_TOOLS/a\n    x\n" }, false],
    ["a copy that differs and an original missing", { status: 1, stdout: "ST_E2 missing: /x\nDIFFERS  AGENT_TOOLS/a\n" }, false],
    ["the list unreadable", { status: 2, stdout: "ST_E1 mirrors.yaml: bad\n" }, false],
    ["a refused sync", { status: 1, stdout: "ST_E3 --from-repo refused\n" }, false],
    ["a crash with no output", { status: 1, stdout: "", stderr: "TypeError: x" }, false],
    ["a tool that did not start", { status: null, stdout: "", error: new Error("spawn ENOENT") }, false],
  ];
  for (const [what, r, passes] of SAMPLES) out.push({ id: `repo.agent_copies.judges.${what}`, about: `the sync check ${passes ? "passes" : "fails"} on ${what}`, check: () =>
    (judgeSync(r) === null) === passes ? null : fail("tests/suites/repo.mjs", 1, `the sync check ${passes ? "fails" : "passes"} on ${what}, and must ${passes ? "pass" : "fail"}`, "fix judgeSync() in tests/suites/repo.mjs") });
  return out;
}
