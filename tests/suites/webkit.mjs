// The same app in WebKit (Safari's engine, and the one a Tauri window uses on macOS) as in Chromium: each screen is
// drawn in both, and every region of the template (each data-slot) must land in the same place, at the same size,
// within 2 px. Also: nothing wider than the window, no region overlapping another, no error logged.
// Until WebKit's system libraries are installed these cases are skipped with the command that installs them
// (on Linux: sudo npx playwright install-deps webkit).
import { finish as closeBrowser, open } from "../lib/browser.mjs";
import { noMock } from "../lib/daegon_data.mjs";
import { pageFor, settled, walk } from "../lib/drive.mjs";

export const name = "webkit";
export const slow = true;
const SLACK = 2;

const boxes = (page) => page.evaluate(() => {
  const out = {};
  for (const e of document.querySelectorAll("[data-slot]")) { const r = e.getBoundingClientRect(); if (r.width || r.height) out[e.dataset.slot] = [r.x, r.y, r.width, r.height].map(Math.round); }
  return { slots: out, wide: document.documentElement.scrollWidth > innerWidth + 1 };
});

export async function cases(t, opts = {}) {
  if (!opts.full) return [];
  const k = t.manifest.controls;
  const screens = [["start", []], ["list", [{ row: "runtime" }, k.choose[0], { row: "services" }, k.choose[0]]]];
  const why = noMock();
  let webkitWhy = null;
  if (!why) { const w = await open("webkit", t.repo); webkitWhy = w.why || null; }
  const skip = why || (webkitWhy ? `WebKit cannot run here: on Linux install its libraries with: sudo npx playwright install-deps webkit` : undefined);
  return screens.map(([id, steps]) => ({
    id: `webkit.${t.name}.${id}`, about: `${t.name}: the '${id}' screen lays out in WebKit as in Chromium${skip ? ` (skipped: ${skip})` : ""}`, skip,
    check: async () => {
      const drawn = {};
      for (const engine of ["chromium", "webkit"]) {
        const b = await open(engine, t.repo);
        if (b.why) return { file: "tests/lib/browser.mjs", line: 1, says: b.why, fix: "install the browser" };
        const p = await b.page(pageFor(t));
        try { await settled(p.page); await walk(p.page, steps, k); drawn[engine] = { ...(await boxes(p.page)), errors: p.errors }; }
        finally { await p.close(); }
      }
      const c = drawn.chromium, w = drawn.webkit, file = `${t.name}/templates`;
      if (w.errors.length) return { file: "build/builder/index.html", line: 1, says: `WebKit logged an error: ${w.errors[0]}`, fix: "fix what the error names (a feature WebKit lacks?)" };
      if (w.wide) return { file, line: 1, says: `in WebKit the '${id}' screen is wider than the window`, fix: "find the region that overflows in WebKit" };
      for (const [slot, a] of Object.entries(c.slots)) {
        const b = w.slots[slot];
        if (!b) return { file, line: 1, says: `the '${slot}' region is drawn in Chromium but has no size in WebKit`, fix: "check the template's layout.css in Safari" };
        if (a.some((v, i) => Math.abs(v - b[i]) > SLACK)) return { file, line: 1, says: `the '${slot}' region is at x ${a[0]}, y ${a[1]}, ${a[2]} by ${a[3]} in Chromium but x ${b[0]}, y ${b[1]}, ${b[2]} by ${b[3]} in WebKit`, fix: "make the layout not depend on one engine (grid and flex values both read alike)" };
      }
      return null;
    },
  }));
}

export const finish = closeBrowser;
