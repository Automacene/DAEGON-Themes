// Visual regression: the app drawn in each theme, in a real browser, compared pixel by pixel with the look the
// designer approved. Catches what reading the files cannot: a token change that moves the layout, a panel that
// overlaps, text that no longer fits, a component that stopped loading.
// Screens: the start screen, a list (its first row's facts in the detail panel), the selection moved down, an item's
// own screen, a button's form, and a dangerous button armed after its first press.
// The builder's own corners (test panel, to-build list) are removed first: they are not part of the theme.
//   node tests/run.mjs --suite visual --approve     take what is drawn now as the approved look
// Approved looks: tests/fixtures/visual/<theme>/<screen>.png. What was drawn on a failure: tests/output/visual/.
// Approved looks are made on the designer's machine; fonts differ between machines, so on CI (CI=true) these cases
// are skipped and the behaviour suite holds the layout instead.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { finish as closeBrowser, open } from "../lib/browser.mjs";
import { compare, decode } from "../lib/png.mjs";
import { noMock } from "../lib/daegon_data.mjs";
import { pageFor, settled, steady, walk } from "../lib/drive.mjs";

export const name = "visual";
export const slow = true;
const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = dirname(dirname(HERE));
const MAX_SHARE = 0.001;   // more than 0.1% of the pixels changed is a different look

// steps are key names from the theme's controls, or a row to go to by its label
const SCREENS = (k) => [
  { id: "start", steps: [] },
  { id: "list", about: "a list with the first item's facts in the detail panel", steps: [{ row: "runtime" }, k.choose[0], { row: "services" }, k.choose[0]] },
  { id: "list_moved", about: "the selection two rows down, its facts in the panel", steps: [{ row: "runtime" }, k.choose[0], { row: "services" }, k.choose[0], k.move_down[0], k.move_down[0]] },
  { id: "item", about: "one item's own screen: its buttons, its facts beside them", steps: [{ row: "runtime" }, k.choose[0], { row: "services" }, k.choose[0], k.choose[0]] },
  { id: "form", about: "a command's form in all commands: required fields, a pick, its options folded under more options", steps: [{ row: "tools" }, k.choose[0], { row: "all commands" }, k.choose[0], { row: "stack" }, k.choose[0], { button: "placement set" }, k.choose[0]] },
  { id: "danger_armed", about: "a dangerous button after its first press", steps: [{ row: "system" }, k.choose[0], { row: "stack" }, k.choose[0], { button: "build" }, k.choose[0]] },
];


export async function cases(t, opts = {}) {
  if (!opts.full) return [];
  const keys = t.manifest.controls;
  return SCREENS(keys).map((s) => ({
    id: `visual.${t.name}.${s.id}`, about: `${t.name}: the '${s.id}' screen looks as approved${s.about ? ` (${s.about})` : ""}`,
    skip: noMock() || (process.env.CI ? "approved looks are made on the designer's machine" : undefined),
    check: async () => {
      const b = await open("chromium", t.repo);
      const approved = join(HERE, "..", "fixtures", "visual", t.name, `${s.id}.png`);
      const where = relative(REPO, approved);
      if (b.why) return { file: where, line: 1, says: b.why, fix: "install Playwright's browser" };
      const p = await b.page(pageFor(t));
      try {
        await settled(p.page);
        await walk(p.page, s.steps, keys);
        await steady(p.page);
        const shot = await p.page.screenshot({ animations: "disabled" });
        if (p.errors.length) return { file: "build/builder/index.html", line: 1, says: `the page logged an error drawing ${t.name}: ${p.errors[0]}`, fix: "fix what the error names" };
        if (opts.approve || !existsSync(approved)) {
          if (!opts.approve) return { file: where, line: 1, says: `no approved look for '${s.id}' yet`, fix: "look at the app, then run: node tests/run.mjs --suite visual --approve" };
          mkdirSync(dirname(approved), { recursive: true }); writeFileSync(approved, shot); return null;
        }
        const d = compare(decode(readFileSync(approved)), decode(shot));
        if (!d.sizeDiffers && d.share <= MAX_SHARE) return null;
        const drawn = join(REPO, "tests", "output", "visual", t.name, `${s.id}.png`);
        mkdirSync(dirname(drawn), { recursive: true }); writeFileSync(drawn, shot);
        const box = d.box ? ` around x ${d.box.x}, y ${d.box.y}, ${d.box.width} by ${d.box.height} px` : "";
        return { file: where, line: 1, says: d.sizeDiffers ? `the '${s.id}' screen is a different size than approved` : `the '${s.id}' screen changed: ${d.differing} pixels (${(d.share * 100).toFixed(2)}%)${box}; drawn now: ${relative(REPO, drawn)}`,
          fix: "if the change was meant, approve it (node tests/run.mjs --suite visual --approve); if not, find the token or component that moved it" };
      } finally { await p.close(); }
    },
  }));
}

export const finish = closeBrowser;
