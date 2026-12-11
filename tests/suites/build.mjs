// The build steps work: the theme's TypeScript compiles and its generated JavaScript is current; and (full run only)
// the pipeline runs from end to end: the blueprint, Check against this theme, and the score against the answer key.
// Survey runs too when this machine has DAEGON (it reads the backend's folders); without them it is skipped, not failed.
import { noCatalog, noPlugList } from "../lib/daegon_data.mjs";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
export const name = "build";
export const slow = true;   // skipped by --quick (the watch and the editor hook run quick)

const run = (repo, args) => spawnSync("node", args, { cwd: repo, encoding: "utf8", timeout: 240000 });
const hash = (f) => existsSync(f) ? createHash("sha1").update(readFileSync(f)).digest("hex") : null;

export function cases(t, opts = {}) {
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const scripts = [...t.components.values()].filter((c) => c.script);
  const gen = (c) => join(t.root, "generated", c.script.replace(/\.ts$/, ".js"));
  let before = null, built = null;
  out.push({ id: "build.components", about: "the theme's TypeScript builds (npm run components)", check: () => {
    before = new Map(scripts.map((c) => [c.name, hash(gen(c))]));
    built = run(t.repo, ["build/components/build_components.mjs", t.root]);
    return built.status === 0 ? null : fail("build/components/build_components.mjs", 1, `building ${t.name}'s TypeScript failed: ${(built.stdout + built.stderr).split("\n").filter((l) => /E\d|rror/.test(l))[0] || built.status}`, "fix the .ts file it names (the error code says what is wrong)");
  } });
  for (const c of scripts) out.push({ id: `build.current.${c.name}`, about: `${c.name}'s generated JavaScript was current`, check: () =>
    !before ? null : before.get(c.name) === hash(gen(c)) ? null
      : fail(c.script, 1, `generated JavaScript for ${c.name} was out of date (the .ts changed without npm run components)`, "it is rebuilt now; run npm run components after every .ts change") });
  if (!opts.full) return out;
  const step = (id, about, args, file, okLine) => out.push({ id, about, check: () => {
    const r = run(t.repo, args);
    const text = r.stdout + r.stderr;
    if (r.status !== 0) return fail(file, 1, `${about} failed: ${text.split("\n").filter(Boolean).slice(-2).join(" / ").slice(0, 300)}`, "open its report; the error code says what to fix");
    if (okLine && !okLine.test(text)) return fail(file, 1, `${about} ran but did not report success: ${text.trim().split("\n").pop().slice(0, 200)}`, "open its report");
    return null;
  } });
  const daegon = run(t.repo, ["tools/connect/find_daegon.mjs", "--json"]);
  let found = {}; try { found = JSON.parse(daegon.stdout); } catch { /* none */ }
  const canSurvey = found.workflows && found.specs && !noCatalog();   // Survey needs DAEGON's folders AND its command catalog
  if (canSurvey) step("build.survey", "Survey (the plug list)", ["build/survey/survey.mjs"], "build/survey/survey.mjs", /0 errors/);
  else out.push({ id: "build.survey", about: `Survey (skipped: ${!(found.workflows && found.specs) ? "no DAEGON on this machine" : noCatalog()})`, skip: true, check: () => null });
  const why = !canSurvey && noPlugList();   // no DAEGON and no plug list from before: nothing to build from
  if (why) { for (const id of ["blueprint", "check", "score"]) out.push({ id: `build.${id}`, about: `build.${id} (skipped: ${why})`, skip: true, check: () => null }); return out; }
  step("build.blueprint", "the blueprint", ["build/blueprint/make_blueprint.mjs"], "build/blueprint/make_blueprint.mjs", /blueprint v\d/);
  step("build.check", `Check against ${t.name}`, ["build/check/check.mjs", "--theme", t.name, "--theme-dir", t.root], "build/check/check.mjs", /0 pieces to build/);
  step("build.score", "the score against the old UI's answer key", ["build/check/score.mjs"], "build/check/score.mjs", /\(100%\)/);
  return out;
}
