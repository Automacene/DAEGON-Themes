// Behaviour: the app in a real browser, driven with the theme's own keys, checked against how DAEGON's navigation
// must work (reference/navigation.md): moving, opening, going back to the same line, back twice to the start, fields
// that take two presses, required fields, picks, dangerous buttons that need a second press and disarm by themselves,
// the detail panel following the selection, entering motion only when a screen opens, reduced motion honoured, and
// no error logged. One case per rule; each opens its own page on the test server (tests/lib/browser.mjs, mock data).
// The screens used are found by label, through the menu's groups: runtime / services (a list), tools / all commands /
// stack / placement set (a form with required fields and a pick from machines), system / stack / build (a dangerous
// button that needs no typing).
import { finish as closeBrowser, open } from "../lib/browser.mjs";
import { noMock } from "../lib/daegon_data.mjs";
import { goTo, pageFor, path, reply, selected, settled, walk } from "../lib/drive.mjs";

export const name = "behaviour";
export const slow = true;
const NAV = "build/builder/navigate.js";

export async function cases(t, opts = {}) {
  if (!opts.full) return [];
  const k = t.manifest.controls, danger = t.manifest.danger || {};
  const D = k.move_down[0], U = k.move_up[0], C = k.choose[0], B = k.back[0];
  // a form with required fields and a pick: all commands / stack / placement set (where the stack runs a raw service)
  const SET_FORM = [{ row: "tools" }, C, { row: "all commands" }, C, { row: "stack" }, C, { button: "placement set" }, C];
  const BUILD = [{ row: "system" }, C, { row: "stack" }, C, { button: "build" }];   // a dangerous button that needs no typing

  const RULES = [
    ["down moves the selection one line", async (p) => {
      const a = await selected(p); await p.keyboard.press(D); const b = await selected(p);
      return b.index === a.index + 1 ? null : `selection went from line ${a.index} to ${b.index}`;
    }],
    ["up on the first line goes round to the last", async (p) => {
      await p.keyboard.press(U); const s = await selected(p);
      return s.index === s.count - 1 ? null : `selection is on line ${s.index} of ${s.count}`;
    }],
    ["choose on a row opens its screen", async (p) => {
      await walk(p, [{ row: "runtime" }, C, { row: "services" }, C], k); const at = await path(p);
      return at.at(-1) === "services" ? null : `the path shows ${at.join(" / ")}`;
    }],
    ["back goes up one level and lands on the line it came from", async (p) => {   // stack is not the first line, so landing on line one would show
      await walk(p, [{ row: "system" }, C, { row: "stack" }, C, D], k); await p.keyboard.press(B); await settled(p);
      const at = await path(p), s = await selected(p);
      return at.at(-1) === "system" && s.label === "stack" ? null : `after back: path ${at.join(" / ")}, selection on '${s.label}'`;
    }],
    ["one back from two levels down goes up only one", async (p) => {
      await walk(p, [{ row: "runtime" }, C, { row: "services" }, C, C], k); await p.keyboard.press(B); await settled(p);
      const at = await path(p);
      return at.at(-1) === "services" ? null : `after one back the path shows ${at.join(" / ")}`;
    }],
    ["back twice quickly goes to the start", async (p) => {   // from three levels down, where two single backs would not
      await walk(p, SET_FORM, k); await p.keyboard.press(B); await p.keyboard.press(B); await settled(p);
      const at = await path(p);
      return at.length === 1 ? null : `after a double back the path shows ${at.join(" / ")}`;
    }],
    ["moving onto a field only highlights it; choose starts typing; down stops typing and keeps the text", async (p) => {
      await walk(p, [...SET_FORM, { field: "name" }], k);
      if (await p.evaluate(() => document.activeElement?.classList.contains("field-input"))) return "moving onto the field started typing";
      await p.keyboard.press(C);
      if (!(await p.evaluate(() => document.activeElement?.classList.contains("field-input")))) return "choose did not start typing";
      await p.keyboard.type("web_1"); await p.keyboard.press(D); await settled(p);
      if (await p.evaluate(() => document.activeElement?.classList.contains("field-input"))) return "down did not stop typing";
      const kept = await p.evaluate(() => [...document.querySelectorAll(".field-input")].some((i) => i.value === "web_1"));
      return kept ? null : "the typed text was lost after moving on";
    }],
    ["a button with empty required fields says what it needs and marks them", async (p) => {
      await walk(p, [...SET_FORM, { button: "placement set" }, C], k);
      const r = await reply(p), wanting = await p.evaluate(() => document.querySelectorAll(".field.is-wanting").length);
      return /^\W*needs:/.test(r.trim()) && wanting > 0 ? null : `reply '${r.trim()}', ${wanting} fields marked`;
    }],
    ["a pick field opens its list one level down, and picking fills the field", async (p) => {
      await walk(p, [...SET_FORM, { field: "machine" }, C], k);
      const at = await path(p);
      if (!/pick from machines/.test(at.at(-1) || "")) return `choose on the pick field opened ${at.join(" / ")}`;
      const first = (await selected(p)).label; await p.keyboard.press(C); await settled(p);
      const value = await p.evaluate(() => [...document.querySelectorAll(".field")].find((f) => /machine/.test(f.textContent))?.querySelector(".field-value")?.textContent);
      return value === first ? null : `picked '${first}', the field shows '${value}'`;
    }],
    ["a dangerous button needs a second press", async (p) => {
      if (danger.confirm !== "second_press") return null;
      await walk(p, [...BUILD, C], k);
      const armed = await p.evaluate(() => Boolean(document.querySelector(".btn.is-armed")));
      if (!armed || /running|done|would run/.test(await reply(p))) return "the first press ran it instead of asking for a second";
      await p.keyboard.press(C); await settled(p);
      const r = await reply(p);
      return /running|done|would run/.test(r) ? null : `the second press did not run it (reply '${r.trim()}')`;
    }],
    ["an armed dangerous button disarms by itself after the theme's time", async (p) => {
      if (danger.confirm !== "second_press") return null;
      await walk(p, [...BUILD, C], k);
      const t0 = Date.now();
      await p.waitForFunction(() => !document.querySelector(".btn.is-armed"), null, { timeout: danger.timeout_ms + 3000 });
      const took = Date.now() - t0;
      return took >= danger.timeout_ms - 300 ? null : `it disarmed after ${took} ms, the theme says ${danger.timeout_ms}`;
    }],
    ["the detail panel shows the item the selection is on", async (p) => {
      if (!(await p.$('[data-slot="detail"]'))) return null;
      await walk(p, [{ row: "runtime" }, C, { row: "services" }, C, D, D], k);
      await p.waitForFunction(() => !document.querySelector('[data-slot="detail"]')?.textContent.includes("reading"), null, { timeout: 5000 });
      const s = await selected(p), d = await p.evaluate(() => document.querySelector('[data-slot="detail"]')?.textContent || "");
      return d.includes(s.label) ? null : `selection on '${s.label}', the panel shows '${d.slice(0, 60)}'`;
    }],
    ["the entering motion plays when a screen opens, never on a move inside it", async (p) => {
      await walk(p, [{ row: "runtime" }, C, { row: "services" }], k); await p.keyboard.press(C);
      const opened = await p.evaluate(() => document.querySelector('[data-slot="view"]').classList.contains("is-entering"));
      if (!opened) return "opening a screen did not mark it entering";
      await p.waitForFunction(() => !document.querySelector('[data-slot="view"]').classList.contains("is-entering"), null, { timeout: 3000 });
      await p.keyboard.press(D);
      const moved = await p.evaluate(() => document.querySelector('[data-slot="view"]').classList.contains("is-entering"));
      return moved ? "a move inside the screen replayed the entering motion" : null;
    }],
    ["with reduced motion asked for, nothing animates", async (p) => {
      await walk(p, [{ row: "runtime" }, C, { row: "services" }], k); await p.keyboard.press(C);
      const moving = await p.evaluate(() => [...document.querySelectorAll('[data-slot="view"] *, [data-slot="detail"] *')]
        .filter((e) => { const s = getComputedStyle(e); return s.animationName !== "none" && parseFloat(s.animationDuration) > 0.001; }).length);
      return moving ? `${moving} elements still animate with reduced motion asked for` : null;
    }],
    ["a list of 1000 rows opens in under 1.5 s and a move redraws in under 150 ms", async (p) => {
      const many = Array.from({ length: 1000 }, (_, i) => ({ service: `svc_${String(i).padStart(4, "0")}`, state: i % 7 ? "listening" : "starting" }));
      await p.route(/\/tree\/services$/, (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify(many) }));
      await walk(p, [{ row: "runtime" }, C, { row: "services" }], k);
      const t0 = Date.now(); await p.keyboard.press(C); await settled(p); const opened = Date.now() - t0;
      const rows = await p.evaluate(() => document.querySelectorAll('[data-slot="view"] .row').length);
      if (rows < 1000) return `only ${rows} rows were drawn`;
      const moved = await p.evaluate(async (key) => {
        const t = performance.now(); document.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); return performance.now() - t;
      }, D);
      return opened <= 1500 && moved <= 150 ? null : `opening took ${opened} ms (limit 1500), a move ${moved.toFixed(0)} ms (limit 150)`;
    }],
    ["the builder's test and to-build panels stay inside the window, however many failures they list", async (p) => {
      const long = (i) => ({ theme: t.name, suite: "contrast", file: `molecules/A_very_long_component_file_name_${i}.css`, line: i,
        says: `molecules/A_very_long_component_file_name_${i}.css:${i} .some-selector-with-a-long-name: text #4f4f4c on #0b0b0c is 2.39:1; normal text needs 4.5:1 (WCAG AA)`,
        fix: "use the nearest passing colour #797975 for this token, one change in atoms/colors.css" });
      const yaml = "ran_at: x\nmode: quick\npassed: 1\nfailed: 40\nproblems:\n" + Array.from({ length: 40 }, (_, i) => long(i))
        .map((x) => "  - " + JSON.stringify(x)).join("\n") + "\n";
      await p.route(/results\.yaml$/, (r) => r.fulfill({ contentType: "application/yaml", body: yaml }));
      await p.setViewportSize({ width: 800, height: 380 });   // a small window: the browser pane beside the chat
      await p.reload({ waitUntil: "networkidle" }); await settled(p);
      await p.waitForFunction(() => !document.getElementById("tests")?.hidden, null, { timeout: 8000, polling: 100 });
      const out = await p.evaluate(() => ["tests", "to-build"].map((id) => document.getElementById(id)).filter((e) => e && !e.hidden).map((e) => {
        const r = e.getBoundingClientRect();
        return r.top < 0 || r.left < 0 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1 ? `#${e.id} reaches x ${Math.round(r.left)}..${Math.round(r.right)}, y ${Math.round(r.top)}..${Math.round(r.bottom)} in a ${innerWidth} by ${innerHeight} window` : null;
      }).filter(Boolean));
      return out.length ? out.join("; ") : null;
    }, "build/builder/missing.css", "keep the panel inside the window: max-height and overflow in build/builder/missing.css"],
    ["walking the app logs no error", async (p, errors) => {
      await walk(p, [{ row: "runtime" }, C, { row: "services" }, C, D, C, B, B, ...SET_FORM, { field: "machine" }, C, C, B, B], k);
      return errors.length ? `the page logged: ${errors[0]}` : null;
    }],
  ];

  const why = noMock();
  return RULES.map(([about, run, file = NAV, fix = "fix the navigator (or the theme's controls/danger settings in theme.yaml)"]) => ({
    id: `behaviour.${t.name}.${about}`, about: `${t.name}: ${about}${why ? ` (skipped: ${why})` : ""}`, skip: why || undefined,
    check: async () => {
      const b = await open("chromium", t.repo);
      if (b.why) return { file: "tests/lib/browser.mjs", line: 1, says: b.why, fix: "install Playwright's browser" };
      const pg = await b.page(pageFor(t));
      try {
        let wrong;
        try { await settled(pg.page); wrong = await run(pg.page, pg.errors); }
        catch (e) { throw new Error(`${e.message}${pg.errors.length ? `; the page logged: ${pg.errors.slice(0, 3).join(" | ")}` : "; the page logged nothing"}`); }
        return wrong ? { file, line: 1, says: `${about}: ${wrong}`, fix } : null;
      } finally { await pg.close(); }
    },
  }));
}

export const finish = closeBrowser;
