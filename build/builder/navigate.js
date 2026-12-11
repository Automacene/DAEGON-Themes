// Builder, part 3: moving through the screens, driven by the theme's controls, danger and navigation settings.
// Navigation stays in its chain (The designer, 2026-12-10): you can go down as far as the app goes, and back up the same way,
// but nothing ever moves you to a place that is not in the chain you came down: no jumps, no links to elsewhere.
// One home per screen. checkTree() refuses a loop, a screen with two homes, and any line that would leave the chain.
// Going down: a row opens its screen; a button with a form opens the form (one level down), "more options" one more.
// Fields take two presses (The designer, 2026-12-10): moving onto a field only highlights it, so up and down pass through
// fields like any line; choose (right arrow, or a click) starts typing; while typing, left and right move the text
// cursor and up or down stops typing and moves on. Back twice quickly (left arrow) goes all the way to the start.
// Live data (live.js): a list reads its items as rows, an item reads its facts, a pick reads the list it picks from, a
// button runs its command.
// Information beside the work (the designer, 2026-12-10): when the template has a detail slot, the facts of the item in
// focus go there, never in the view: on a list, the row the selection is on (its record from the list read, else read
// from the item's path); on an item's own screen, its facts beside its buttons. The view keeps rows, buttons and forms.
import { drawDetail, drawKeys, drawPath, drawReply, drawScreen, missingOn } from "./draw.js";
import { factsOf, fillPath, nameOf, oneRecord, stateOf } from "./live.js";

const DOUBLE_BACK_MS = 400;   // two backs within this many milliseconds go to the start

export function startNavigator(slots, data, theme, onMissing = () => {}, live = null) {
  const root = data.menu;
  const trail = [root];
  let sel = 0, armed = null, replyText = "", editing = false, lastBack = 0;
  const cursor = [];   // where the selection was on each level above, so coming back up lands on the same line
  const values = {};   // what was typed into each input plug, kept while you move around
  const detailCache = new Map();   // item path -> record read for the detail panel; cleared whenever a list is read again
  let detailFor = null, detailTimer = null;
  let entering = false, enterTimer = null;   // a screen just opened: the view is marked is-entering for a moment
  const NOT_CONNECTED = "its facts show here when the gateway is connected";

  const here = () => trail[trail.length - 1];
  const rows = () => (here().children || []).filter((c) => !c.gap);
  const items = () => [...rows(), ...(here().inputs || []).map((f) => ({ ...f, field: true })), ...(here().actions || [])];
  const picked = () => trail.filter((n) => n.value !== undefined).map((n) => n.value);   // values of the items picked on the way down

  function checkTree() {
    const problems = [], seen = new Set();
    (function walk(node, path) {
      if (path.includes(node)) { problems.push("loop at " + node.label); return; }
      if (seen.has(node)) problems.push("two homes: " + node.label);
      seen.add(node);
      if (node.jump || node.link) problems.push("leaves the chain: " + node.label + " leads somewhere else");
      (node.children || []).filter((c) => !c.gap).forEach((c) => walk(c, [...path, node]));
    })(root, []);
    return problems;
  }

  // pointing only moves the highlight: a redraw here would replace the element under the mouse and lose the click
  function point(idx) {
    if (idx === sel) return;
    stopTyping();
    sel = idx;
    slots.view.querySelectorAll(".row, .field, .more, .btn").forEach((e, i) => e.classList.toggle("is-selected", i === sel));
    showSelected();
    showDetail();
  }

  // the detail panel: what the item in focus is (information only; its buttons stay in the view)
  function showDetail() {
    if (!slots.detail) return;
    const node = here();
    if (node.detailOf === "self" && node.value !== undefined) {
      drawDetail(slots.detail, { label: String(node.value), state: node.state, record: live ? node.record || null : null,
        note: live ? node.note || "reading…" : NOT_CONNECTED }, theme);
      return;
    }
    const row = node.detailOf === "row" && sel < rows().length ? rows()[sel] : null;
    if (!row) { detailFor = null; drawDetail(slots.detail, null, theme); return; }
    if (!live || row.sample || row.value === undefined) {
      drawDetail(slots.detail, { label: row.label, state: row.state, record: null, note: NOT_CONNECTED }, theme);
      return;
    }
    if (row.record) { drawDetail(slots.detail, { label: row.label, state: row.state, record: row.record }, theme); return; }
    const path = fillPath(node.detailAt, [...picked(), row.value]);
    detailFor = path;
    const known = detailCache.get(path);
    drawDetail(slots.detail, { label: row.label, state: row.state, record: known ? known.record : null, note: known ? known.note : "reading…" }, theme);
    if (known) return;
    clearTimeout(detailTimer);   // moving quickly down a list reads only the row it stops on
    detailTimer = setTimeout(async () => {
      let got;
      try { const rec = oneRecord(await live.read(path)); got = { record: rec, note: rec ? null : "the gateway has no record of it (it sends no heartbeat)" }; } catch (e) { got = { record: null, note: e.message }; }
      detailCache.set(path, got);
      if (detailFor === path) drawDetail(slots.detail, { label: row.label, state: row.state, record: got.record, note: got.note }, theme);
    }, 150);
  }

  // a long list scrolls inside the view: keep the selected line in sight
  function showSelected() {
    const e = slots.view.querySelectorAll(".row, .field, .more, .btn")[sel];
    if (e) e.scrollIntoView({ block: "nearest" });
  }

  function startTyping() {
    const f = slots.view.querySelector(`[data-index="${sel}"] .field-input`);
    if (!f) return;
    editing = true;
    f.focus();
  }
  function stopTyping() {
    editing = false;
    if (document.activeElement && document.activeElement.classList.contains("field-input")) document.activeElement.blur();
  }

  function draw() {
    slots.view.replaceChildren();
    drawPath(slots.path, trail, theme.marks, up);
    drawScreen(slots.view, here(), sel, armed, theme, values, point, (i) => { sel = i; choose(); }, Boolean(slots.detail));
    drawReply(slots.reply, replyText, theme.marks);
    if (entering) {   // only when a screen opens, never on a move inside it, so nothing replays while you move
      entering = false;
      slots.view.classList.add("is-entering");
      clearTimeout(enterTimer);
      enterTimer = setTimeout(() => slots.view.classList.remove("is-entering"), 700);
    }
    slots.view.querySelectorAll(".field-input").forEach((input) => input.addEventListener("mousedown", () => { editing = true; }));
    if (editing) startTyping();
    showSelected();
    showDetail();
    onMissing({ ...missingOn(slots.view), ...(slots.detail ? missingOn(slots.detail) : {}) }, here());
  }

  // live: read what a screen shows before drawing it (rows of a list, facts of an item)
  async function fill(node) {
    if (!live) return;
    try {
      if (node.listAt && node.itemTemplate && !node.knownItems) {
        const fixed = (node.children || []).filter((c) => !c.sample && !c.liveRow);
        const recs = await live.read(fillPath(node.listAt, picked()));
        const list = Array.isArray(recs) ? recs : [];
        detailCache.clear();
        node.children = [...list.map((rec) => ({ ...structuredClone(node.itemTemplate), label: nameOf(rec), value: nameOf(rec),
          record: rec && typeof rec === "object" ? rec : null,
          state: stateOf(rec), meta: typeof rec === "object" && rec.state ? rec.state : "", rowPiece: "view.table", liveRow: true })), ...fixed];
        if (!list.length) node.says = (node.says || "").replace(/ Nothing here yet\.$/, "") + " Nothing here yet.";
      } else if (node.readAt && node.value !== undefined) {
        const rec = oneRecord(await live.read(fillPath(node.readAt, picked())));
        node.facts = factsOf(rec);
        node.note = rec ? null : "the gateway has no record of it (it sends no heartbeat)";
        node.record = rec && typeof rec === "object" ? rec : null;
        node.state = stateOf(rec) ?? node.state;   // the mark follows the state just read, not the one the row had
      }
    } catch (e) { replyText = e.message; }
  }

  async function down(next) {
    if (trail.includes(next)) { replyText = "already on this path"; draw(); return; }
    stopTyping();
    cursor[trail.length - 1] = sel;
    trail.push(next); sel = 0; armed = null; replyText = "";
    entering = true;
    if (live && (next.listAt || next.value !== undefined)) { replyText = "reading…"; draw(); replyText = ""; await fill(next); }
    draw();
  }

  async function choose() {
    const pick = items()[sel];
    if (!pick) return;
    if (pick.field) { chooseField(pick); return; }
    if (sel < rows().length && pick.setValue) {        // a choice or a picked item: it fills its field, then back up
      values[pick.setValue[0]] = pick.setValue[1]; up(trail.length - 2); return;
    }
    if (sel < rows().length) { down(pick); return; }   // a row: its screen
    if (pick.opens) { down(pick.opens); return; }      // a button with a form, or "more options"
    const label = (id) => (id.split(".input.")[1] || id).replace(/_/g, " ");
    const empty = (pick.required || []).filter((id) => !values[id]).map(label);
    if (empty.length) { here().tried = true; replyText = "needs: " + empty.join(", "); draw(); return; }
    if (pick.danger && armed !== pick && theme.danger.confirm === "second_press") {
      armed = pick; replyText = theme.danger.armed_reply.replace("{label}", pick.label); draw();
      setTimeout(() => { if (armed === pick) { armed = null; replyText = ""; draw(); } }, theme.danger.timeout_ms);
      return;
    }
    armed = null;
    const mine = pick.plug.replace(/\.run$/, ".input.");
    const given = Object.keys(values).filter((id) => values[id] && id.startsWith(mine));
    if (live && pick.at) {
      const body = Object.fromEntries(given.map((id) => [id.split(".input.")[1], values[id]]));
      const names = [...picked(), ...given.filter((id) => /\.input\.names$/.test(id)).map((id) => values[id])];
      replyText = `running: ${pick.runs}…`; draw();
      try {
        const res = await live.run(pick.method || "POST", fillPath(pick.at, names), body);
        replyText = `done: ${res.result || pick.runs}`;
        for (const n of trail) if (n.value !== undefined || n.listAt) await fill(n);   // what changed shows at once
      } catch (e) { replyText = e.message; }
      draw(); return;
    }
    replyText = "would run: " + pick.runs + (given.length ? " " + given.map((id) => `${label(id)}="${values[id]}"`).join(" ") : ""); draw();
  }

  // a field: a choice or a pick opens its list one level down; yes/no flips; anything else starts typing
  async function chooseField(f) {
    if (f.choices) {
      down({ label: f.label.toLowerCase(), children: f.choices.map((c) => ({ label: String(c), setValue: [f.id, String(c)], rowPiece: "menu.row" })) });
    } else if (f.pickFrom) {
      const node = { label: `pick from ${f.pickFrom}`, says: `The ${f.pickFrom} are listed here when the gateway is connected; picking one fills ${f.label.toLowerCase()}.` };
      if (live) {
        replyText = "reading…"; draw(); replyText = "";   // every action shows a reaction, the read of the list too
        try {
          const recs = await live.read(f.pickFrom);
          node.says = `Picking one fills ${f.label.toLowerCase()}.`;
          node.children = (Array.isArray(recs) ? recs : []).map((rec) => ({ label: nameOf(rec), setValue: [f.id, nameOf(rec)], state: stateOf(rec),
            meta: typeof rec === "object" && rec.state ? rec.state : "", rowPiece: "view.table" }));
        } catch (e) { node.says = e.message; }
      }
      down(node);
    } else if (f.piece === "input.yes_no") {
      const on = values[f.id] ? values[f.id] === "yes" : f.default === "true";
      values[f.id] = on ? "no" : "yes"; draw();
    } else startTyping();
  }

  async function up(i) {
    if (i < 0 || i >= trail.length - 1) return;
    stopTyping();
    const left = trail[i + 1];
    trail.length = i + 1; armed = null; replyText = "";
    entering = true;
    const found = items().findIndex((x) => x === left || x.opens === left);
    sel = cursor[i] !== undefined ? cursor[i] : Math.max(0, found);
    cursor.length = i;
    if (live && here().listAt) {   // a list read again, so a stop or remove shows on the way back
      replyText = "reading…"; draw(); replyText = "";   // a reaction at once, as on the way down
      await fill(here());
    }
    draw();
  }

  const keys = theme.controls;
  document.addEventListener("keydown", (e) => {
    const n = items().length;
    if (editing) {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") return;                 // typing: they move the text cursor
      if (keys.move_down.includes(e.key) || keys.move_up.includes(e.key)) stopTyping();   // up or down stops typing, then moves
      else return;
    }
    if (keys.move_down.includes(e.key) && n) sel = (sel + 1) % n;
    else if (keys.move_up.includes(e.key) && n) sel = (sel - 1 + n) % n;
    else if (keys.choose.includes(e.key)) { e.preventDefault(); choose(); return; }
    else if (keys.back.includes(e.key)) {
      e.preventDefault();
      const now = Date.now();
      if (now - lastBack < DOUBLE_BACK_MS && trail.length > 1) { lastBack = 0; up(0); return; }   // back twice: the start
      lastBack = now; up(trail.length - 2); return;
    }
    else return;
    e.preventDefault(); draw();
  });

  slots["head.title"].textContent = data.title;
  slots["head.status"].textContent = data.status;
  // brand slots (white label, personal themes): filled from the app's brand file when the theme places them
  const brand = data.brand || {};
  if (slots["brand.product"]) slots["brand.product"].textContent = brand.product || data.title;
  if (slots["brand.maker"]) slots["brand.maker"].textContent = brand.maker || "";
  if (slots["brand.logo"] && brand.logo) { const img = document.createElement("img"); img.src = "../../" + brand.logo; img.alt = brand.product || ""; slots["brand.logo"].replaceChildren(img); }
  drawKeys(slots.keys, theme.key_hints);
  const problems = checkTree();
  if (problems.length) { replyText = "menu problem: " + problems[0]; console.error("menu is not a tree:", problems); }
  draw();
  return { checkTree, state: () => ({ path: trail.map((n) => n.label), sel, reply: replyText, editing }) };
}
