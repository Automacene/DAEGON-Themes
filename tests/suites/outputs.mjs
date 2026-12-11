// What the build made is right: the plug list, the blueprint and Check's results, read back and checked one entry at a
// time. Runs after the build steps (the build suite) on a full run; on a quick run it checks the last outputs made.
import { noPlugList } from "../lib/daegon_data.mjs";
import { existsSync } from "node:fs";
import { join } from "node:path";
import * as yamlIo from "../../tools/yaml_io.mjs";
export const name = "outputs";

const KINDS = new Set(["action", "input", "readout"]);

export function cases(t) {
  const why = noPlugList();
  if (why) return [{ id: "outputs", about: `the build's outputs (skipped: ${why})`, skip: true, check: () => null }];
  const out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const PLUGS = "build/survey/output/daegon_plugs.yaml", BP = "build/blueprint/output/daegon_control.blueprint.yaml", TB = "build/check/output/to_build.yaml";
  const load = (rel) => existsSync(join(t.repo, rel)) ? yamlIo.read(join(t.repo, rel)) : null;
  const plugs = load(PLUGS), bp = load(BP), tb = load(TB);
  out.push({ id: "outputs.plug_list.exists", about: "the plug list was made", check: () => plugs ? null : fail(PLUGS, 1, "there is no plug list", "run npm run all (Survey makes it)") });
  out.push({ id: "outputs.blueprint.exists", about: "the blueprint was made", check: () => bp ? null : fail(BP, 1, "there is no blueprint", "run npm run all") });
  if (plugs) {
    const ids = new Set();
    for (const p of plugs.plugs || []) {
      out.push({ id: `outputs.plug.${p.id}`, about: `plug ${p.id} is whole`, check: () => {
        if (!p.id || !KINDS.has(p.plug)) return fail(PLUGS, 1, `plug '${p.id}' has no id or an unknown kind '${p.plug}'`, "fix Survey's make_plugs.mjs");
        if (ids.has(p.id)) return fail(PLUGS, 1, `plug id '${p.id}' appears twice`, "ids must be unique: fix Survey");
        ids.add(p.id);
        if (p.plug === "input" && !p.feeds) return fail(PLUGS, 1, `input '${p.id}' feeds no action`, "fix Survey: every input feeds its action");
        if (!p.shape) return fail(PLUGS, 1, `plug '${p.id}' has no shape`, "fix Survey: every plug carries a shape");
        return null;
      } });
    }
  }
  if (bp) {
    out.push({ id: "outputs.blueprint.version", about: "the blueprint is version 3", check: () => bp.blueprint_version === 3 ? null : fail(BP, 1, `blueprint version is ${bp.blueprint_version}`, "rebuild it with the current blueprint maker") });
    out.push({ id: "outputs.blueprint.brand", about: "the blueprint carries the app's brand", check: () => bp.brand && bp.brand.product ? null : fail(BP, 1, "the blueprint has no brand", "check build/blueprint/sources/brand.yaml") });
    const walk = (n, path) => {
      const here = [...path, n.label || "?"].join(" / ");
      out.push({ id: `outputs.screen.${here}`, about: `screen '${here}' is whole`, check: () => {
        if (!n.label) return fail(BP, 1, `a screen under '${path.join(" / ")}' has no label`, "fix the blueprint rules (build/blueprint/screens.mjs)");
        if (n.screen && !["menu", "list", "item", "view"].includes(n.screen)) return fail(BP, 1, `screen '${here}' has unknown kind '${n.screen}'`, "fix the blueprint rules");
        if (n.screen === "list" && !n.items_from && !(n.items || []).length) return fail(BP, 1, `list '${here}' says nowhere where its items come from`, "fix the blueprint rules");
        return null;
      } });
      for (const k of ["children", "items"]) (n[k] || []).forEach((c) => !c.gap && walk(c, [...path, n.label]));
      if (n.item) walk(n.item, [...path, n.label]);
    };
    if (bp.tree) walk(bp.tree, []);
  }
  out.push({ id: "outputs.to_build.empty", about: `Check lists no component left to build for ${t.name}`, check: () =>
    !tb ? fail(TB, 1, "Check has not run", "run npm run check") : tb.theme !== t.name ? null
      : tb.count ? fail(TB, 1, `Check lists ${tb.count} components ${t.name} still has to make: ${tb.pieces.map((p) => p.id).join(", ")}`, "build them (skill daegon-themes-build-pieces), then run Check again") : null });
  return out;
}
