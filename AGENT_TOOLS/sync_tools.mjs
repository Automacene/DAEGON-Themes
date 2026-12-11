// Keep AGENT_TOOLS' copies of the theme skills and hooks the same as their originals (pairs in mirrors.yaml).
//   node AGENT_TOOLS/sync_tools.mjs              copy every original over its copy (Claude edits the originals)
//   node AGENT_TOOLS/sync_tools.mjs --check      only report which pairs differ (exit code 1 if any)
//   node AGENT_TOOLS/sync_tools.mjs --from-repo  copy the repo's copies back over the originals (when another agent
//                                                edited the copies in the repo)
// A copy is made file by file: files that changed are written, files gone from the source are removed from the
// target, and nothing outside the pair's two folders is touched. Text files are written through scrub.mjs: the
// personal words in tools/local/scrub.yaml (git ignores it) are replaced, so the copies in the public repo carry
// no names, paths or addresses while the originals keep them. --check compares the cleaned original with the copy.
// Errors: ST_E1 mirrors.yaml unreadable, ST_E2 a source folder is missing, ST_E3 --from-repo refused while scrub rules
// exist (the copies are cleaned: copying them back would replace the originals' own words; edit the originals).
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as yamlIo from "../tools/yaml_io.mjs";
import { isText, load as loadRules, scrub } from "../tools/scrub.mjs";

const TOOLS = dirname(fileURLToPath(import.meta.url));
const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const expand = (p) => (p.startsWith("~/") ? join(homedir(), p.slice(2)) : p);

function load() {
  try { return yamlIo.read(join(TOOLS, "mirrors.yaml")); } catch (e) { console.log(`ST_E1 ${e.message}`); process.exit(2); }
}

// every file under root (relative path -> full path), leaving out paths that contain a skip word
function files(root, skip) {
  const out = new Map();
  if (!existsSync(root) || !statSync(root).isDirectory()) return out;
  for (const rel of readdirSync(root, { recursive: true })) {
    const full = join(root, rel);
    if (statSync(full).isFile() && !skip.some((s) => full.includes(s))) out.set(rel, full);
  }
  return out;
}

const RULES = loadRules();
// what an original becomes in the repo: text files cleaned of personal words, anything else as it is
const asCopy = (path) => (isText(path) && RULES.length ? Buffer.from(scrub(readFileSync(path, "utf8"), RULES)) : readFileSync(path));
const same = (orig, copy) => asCopy(orig).equals(readFileSync(copy));

function differences(a, b, skip) {
  const fa = files(a, skip), fb = files(b, skip);
  return [
    ...[...fa.keys()].filter((r) => !fb.has(r)).sort(byText).map((r) => `only in ${a}: ${r}`),
    ...[...fb.keys()].filter((r) => !fa.has(r)).sort(byText).map((r) => `only in ${b}: ${r}`),
    ...[...fa.keys()].filter((r) => fb.has(r) && !same(fa.get(r), fb.get(r))).sort(byText).map((r) => `differs: ${r}`),
  ];
}

function copy(src, dst, skip) {
  if (!existsSync(src)) { console.log(`ST_E2 missing: ${src}`); return false; }
  const fs = files(src, skip), fd = files(dst, skip);
  for (const [rel, path] of fs) {
    if (!fd.has(rel) || !same(path, fd.get(rel))) {
      mkdirSync(dirname(join(dst, rel)), { recursive: true });
      writeFileSync(join(dst, rel), asCopy(path));
      chmodSync(join(dst, rel), statSync(path).mode);
    }
  }
  for (const [rel, path] of fd) if (!fs.has(rel)) unlinkSync(path);
  return true;
}

function main() {
  const cfg = load();
  const mode = process.argv[2] || "--sync";
  const skip = cfg.skip || [];
  let anyDiff = false;
  for (const pair of cfg.pairs) {
    const original = expand(pair.original), repoCopy = join(TOOLS, pair.copy);
    const diff = differences(original, repoCopy, skip);
    if (mode === "--check") {
      anyDiff ||= diff.length > 0;
      console.log(`${diff.length ? "DIFFERS" : "SAME"}  ${pair.copy}` + diff.slice(0, 10).map((d) => `\n    ${d}`).join(""));
    } else if (mode === "--from-repo") {
      if (RULES.length) { console.log(`ST_E3 --from-repo refused: the repo copies are cleaned of personal words; edit ${pair.original} instead`); continue; }
      copy(repoCopy, original, skip);
      console.log(`${diff.length ? "copied back" : "same"}  ${pair.copy} -> ${pair.original}`);
    } else {
      copy(original, repoCopy, skip);
      console.log(`${diff.length ? "updated" : "same"}  ${pair.original} -> ${pair.copy}`);
    }
  }
  return anyDiff ? 1 : 0;
}

process.exitCode = main();
