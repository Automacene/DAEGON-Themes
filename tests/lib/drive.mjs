// Driving the builder page the way a person does, for the visual and behaviour suites: wait until it has drawn,
// move the selection with the theme's own keys to a row, button or field by its label, and read what is shown.

export const pageFor = (t) => `/build/builder/?theme=${t.name}`;

// waits until the page has drawn and read everything (no "reading…" left anywhere)
export async function settled(page) {
  try {
    // only the app's own regions: the builder's test panel may quote "reading…" from an earlier failure
    await page.waitForFunction(() => document.querySelector('[data-slot="view"]')?.children.length > 0
      && ![...document.querySelectorAll("[data-slot]")].some((e) => e.innerText.includes("reading…")), null, { timeout: 20000, polling: 100 });
  } catch (e) {
    // say what never finished, so a stall names its own cause
    const stuck = await page.evaluate(() => [...document.querySelectorAll("[data-slot]")].filter((x) => x.innerText.includes("reading…"))
      .map((x) => `${x.dataset.slot}: "${x.innerText.trim().slice(0, 80)}"`).join("; ")
      || (document.querySelector('[data-slot="view"]') ? "the view is empty" : `there is no view; the page shows: "${document.getElementById("app")?.innerText.trim().slice(0, 160) || document.body.innerText.trim().slice(0, 160)}"`)).catch(() => "the page is gone");
    throw new Error(`the page did not settle in 20 s; still waiting: ${stuck}`);
  }
  await page.waitForLoadState("networkidle");
}

// what changes between runs and is not the theme: the builder's own corners (shown or not by the last test run) are
// removed, and the status line's mock address (a free port each run) reads the same every time
export async function steady(page) {
  await page.evaluate(() => {
    for (const id of ["tests", "to-build"]) document.getElementById(id)?.remove();
    const s = document.querySelector('[data-slot="head.status"]');
    if (s) s.textContent = s.textContent.replace(/127\.0\.0\.1:\d+/, "127.0.0.1:8790");
  });
}

// the label of what the selection is on: { kind: row|field|button|more, label, index }
export const selected = (page) => page.evaluate(() => {
  const all = [...document.querySelectorAll('[data-slot="view"] .row, [data-slot="view"] .field, [data-slot="view"] .more, [data-slot="view"] .btn')];
  const e = all.find((x) => x.classList.contains("is-selected"));
  if (!e) return { kind: null, label: null, index: -1, count: all.length };
  const kind = e.classList.contains("row") ? "row" : e.classList.contains("field") ? "field" : e.classList.contains("more") ? "more" : "button";
  const raw = kind === "row" ? e.children[1]?.textContent : kind === "field" ? e.children[1]?.firstChild?.textContent : e.textContent;
  return { kind, label: (raw || "").replace(/^[^a-z0-9]+/i, "").trim(), index: all.indexOf(e), count: all.length };
});

// the path shown at the top, as labels
export const path = (page) => page.evaluate(() => [...document.querySelectorAll('[data-slot="path"] > *')]
  .map((e) => e.textContent.trim()).filter((s) => s && !/^[/>›»]$/.test(s)));

export const reply = (page) => page.evaluate(() => document.querySelector('[data-slot="reply"]')?.textContent || "");

// moves the selection down to the row, button or field with this label (key presses, as a person would)
export async function goTo(page, kind, label, keys) {
  for (let i = 0; i < 80; i++) {
    const s = await selected(page);
    if (s.kind === kind && s.label === label) return;
    await page.keyboard.press(keys.move_down[0]);
  }
  throw new Error(`no ${kind} '${label}' on this screen`);
}

// runs steps: a key name, or { row | button | field: label } to move to it first
export async function walk(page, steps, keys) {
  for (const k of steps) {
    if (typeof k === "string") await page.keyboard.press(k);
    else { const [kind, label] = Object.entries(k)[0]; await goTo(page, kind === "row" ? "row" : kind, label, keys); }
    await settled(page);
  }
}
