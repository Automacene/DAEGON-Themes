// Builder, part 2: draw what fills each slot, using only the theme pieces' classes and the theme's marks. No styling
// here. Every element names the theme piece it needs (data-piece). A piece the theme does not provide (theme.yaml
// `provides`) is still drawn with the nearest piece, and marked missing (data-missing, styled by the builder's own
// missing.css, never by the theme), so the designer sees on screen what is left to make.

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function mark(text) { return el("span", "mark", text); }

// name the piece an element needs; mark it when the theme lacks it
function piece(e, name, theme) {
  e.dataset.piece = name;
  if (!theme.provides[name]) { e.dataset.missing = name; e.classList.add("is-missing"); }
  return e;
}

export function drawPath(slot, trail, marks, onUp) {
  slot.replaceChildren();
  trail.forEach((node, i) => {
    if (i) slot.append(el("span", "path-sep", marks.path_separator));
    const last = i === trail.length - 1;
    const part = el("span", "path-part" + (last ? " is-current" : " is-link"), node.label);
    if (!last) part.addEventListener("click", () => onUp(i));
    slot.append(part);
  });
}

// One screen: what it says, its rows (items and fixed parts), its fields, its buttons. Selection runs through all
// of them in that order, the same order they sit in the page.
export function drawScreen(slot, node, sel, armed, theme, values, onPoint, onChoose, factsElsewhere = false) {
  const marks = theme.marks;
  let i = 0;
  slot.removeAttribute("data-piece"); slot.removeAttribute("data-missing"); slot.classList.remove("is-missing");
  if (node.says) slot.append(piece(el("p", "says", node.says), "says", theme));
  if (node.form) piece(slot, "form", theme);
  if (!factsElsewhere && (node.facts || []).length) {   // live, and no detail panel in this template: the facts in the view
    const dl = piece(el("dl", "facts"), "value.item", theme);
    node.facts.forEach(([k, v]) => {
      const dd = el("dd", "fact-value");
      if (k === "state" && node.state && marks.state[node.state]) dd.append(mark(marks.state[node.state]));
      dd.append(v === "-" ? marks.empty_value : v);
      dl.append(el("dt", "fact-label", k), dd);
    });
    slot.append(dl);
  }
  const rows = (node.children || []);
  if (rows.length) {
    const ul = el("ul", "menu");
    rows.forEach((c) => {
      if (c.gap) { ul.append(el("li", "row-gap")); return; }
      const idx = i++;
      const li = piece(el("li", "row" + (idx === sel ? " is-selected" : "") + (c.sample ? " is-sample" : "")), c.rowPiece || "menu.row", theme);
      li.append(el("span", "caret", marks.selected), el("span", "", c.label));
      const meta = el("span", "row-meta");
      if (c.state && marks.state[c.state]) meta.append(mark(marks.state[c.state]));
      meta.append(c.meta || "");
      li.append(meta);
      li.addEventListener("mouseenter", () => onPoint(idx));
      li.addEventListener("click", () => onChoose(idx));
      ul.append(li);
    });
    slot.append(ul);
  }
  const inputs = node.inputs || [];
  if (inputs.length) {
    const box = el("div", "fields");
    inputs.forEach((f) => {
      const idx = i++;
      box.append(...drawField(f, idx, idx === sel, node.tried, theme, values, onPoint, onChoose));
    });
    slot.append(box);
  }
  const acts = node.actions || [];
  const more = acts.filter((a) => a.more), buttons = acts.filter((a) => !a.more);
  more.forEach((a) => {   // form.more: a dim line before the buttons, in the same order as the selection
    const idx = i++;
    const m = piece(el("button", "more" + (idx === sel ? " is-selected" : "")), a.piece, theme);
    m.append(mark(marks.more), a.label);
    m.addEventListener("mouseenter", () => onPoint(idx));
    m.addEventListener("click", () => onChoose(idx));
    slot.append(m);
  });
  if (buttons.length) {
    const row = el("div", "actions");
    buttons.forEach((a) => {
      const idx = i++;
      const b = theme.loaded.Button({   // the theme's own Button component (organisms/Button.ts)
        label: a.label, marks, danger: a.danger, selected: idx === sel, armed: armed === a,
        armedLabel: theme.danger.armed_label.replace("{label}", a.label),
        onPoint: () => onPoint(idx), onChoose: () => onChoose(idx),
      });
      row.append(piece(b, a.piece || "button", theme));
    });
    slot.append(row);
  }
}

// One field of a form, drawn by its piece. Returns the field line, and for a list or a record the values under it.
//   input.pick / input.choice   the value, and what opens it at the right end (right arrow opens it one level down)
//   input.yes_no                both words with their marks, the one that is on bright (right arrow flips it)
//   input.number                a short right-aligned box, and what empty means
//   input.list / input.item     typed as a, b, c (or k=v, k=v), shown one per line under the field
//   input.address               a box with its kind as a word; anything else a plain box
function drawField(f, idx, selected, tried, theme, values, onPoint, onChoose) {
  const marks = theme.marks;
  const wanting = tried && f.required && !values[f.id];
  const row = piece(el("label", "field" + (selected ? " is-selected" : "") + (wanting ? " is-wanting" : "")), f.piece || "input.text", theme);
  row.dataset.index = idx;
  const name = el("span", "", f.label.toLowerCase());
  if (f.required) { const star = piece(el("span", "req", " *"), "input.required", theme); name.append(star); }
  const line = el("span", "field-line");
  const value = values[f.id];
  if (f.pickFrom || f.choices) {
    line.append(el("span", "field-value" + (value ? "" : " is-empty"), value || marks.empty_value),
                el("span", "opens", (f.pickFrom ? `pick from ${f.pickFrom}` : `${f.choices.length} choices`) + marks.opens));
    row.addEventListener("click", () => onChoose(idx));
  } else if (f.piece === "input.yes_no") {
    const on = value ? value === "yes" : f.default === "true";
    const t = el("span", "toggle");
    t.append(el("span", "toggle-side" + (on ? " is-on" : ""), marks.yes + "yes"), el("span", "toggle-side" + (on ? "" : " is-on"), marks.no + "no"));
    line.append(t);
    row.addEventListener("click", () => onChoose(idx));
  } else {
    const input = el("input", "field-input" + (f.piece === "input.number" ? " is-number" : ""));
    input.placeholder = f.piece === "input.list" ? "a, b, c" : f.piece === "input.item" ? "key=value, key=value" : (f.default || f.says || f.label);
    input.value = value || "";
    input.dataset.plug = f.id;
    input.addEventListener("input", () => { values[f.id] = input.value; });
    input.addEventListener("focus", () => onPoint(idx));
    line.append(input);
    if (f.piece === "input.address") line.append(el("span", "field-kind", "path"));
    if (f.default !== undefined) line.append(piece(el("span", "field-default", `empty = ${f.default}`), "input.default", theme));
  }
  row.append(el("span", "caret", marks.selected), name, line);
  row.addEventListener("mouseenter", () => onPoint(idx));
  const out = [row];
  if ((f.piece === "input.list" || f.piece === "input.item") && value) {
    const multi = piece(el("div", "multi"), f.piece, theme);
    value.split(",").map((v) => v.trim()).filter(Boolean).forEach((v) => {
      const l = el("div", "multi-line");
      const [k, ...rest] = v.split("=");
      const text = el("span", "");
      if (f.piece === "input.item" && rest.length) text.append(el("span", "multi-key", k.trim()), " = " + rest.join("=").trim());
      else text.append(v);
      l.append(el("span", "caret", marks.selected), text);
      multi.append(l);
    });
    out.push(multi);
  }
  return out;
}

// The detail panel: what the item in focus is, as read from the gateway. Information only, never buttons (the designer,
// 2026-12-10: information beside the work, actions in the center). Its plain values as facts (value.item), each list
// in full under its name (value.list). Empty when nothing is in focus, and the template hides it then.
//   focus  {label, state, record} or null; record null while it is being read or when nothing is connected
// a field's name as words: lastSeenSeconds -> last seen seconds, started_at -> started at
const wordsOf = (k) => k.replace(/_/g, " ").replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();

export function drawDetail(slot, focus, theme) {
  if (!slot) return;
  slot.replaceChildren();
  if (!focus) { delete slot.dataset.focus; return; }
  if (slot.dataset.focus !== focus.label) {   // a different item: mark the moment, so its facts fade in once
    slot.dataset.focus = focus.label;
    slot.classList.add("is-entering");
    clearTimeout(slot._entering);
    slot._entering = setTimeout(() => slot.classList.remove("is-entering"), 400);
  }
  const marks = theme.marks;
  const title = el("p", "says", focus.label);
  if (focus.state && marks.state[focus.state]) title.prepend(mark(marks.state[focus.state]));
  slot.append(piece(title, "says", theme));
  const rec = focus.record;
  if (!rec || typeof rec !== "object") { slot.append(piece(el("p", "says t-muted", focus.note || "reading…"), "says", theme)); return; }
  const plain = Object.entries(rec).filter(([, v]) => v === null || typeof v !== "object");
  const lists = Object.entries(rec).filter(([, v]) => Array.isArray(v));
  if (plain.length) {
    const dl = piece(el("dl", "facts facts-stacked"), "value.item", theme);   // stacked: the panel is narrow
    plain.forEach(([k, v]) => dl.append(el("dt", "fact-label", wordsOf(k)), el("dd", "fact-value", v === null || v === "" ? marks.empty_value : String(v))));
    slot.append(dl);
  }
  lists.forEach(([k, v]) => {   // a list in full, under its name and how many it holds
    const ul = piece(el("ul", "value-list"), "value.list", theme);
    (v.length ? v : [marks.empty_value]).forEach((x) => ul.append(el("li", "", typeof x === "object" ? JSON.stringify(x) : String(x))));
    slot.append(el("p", "fact-label", `${wordsOf(k)} (${v.length})`), ul);
  });
}

export function drawKeys(slot, hints) {
  slot.replaceChildren();
  hints.forEach(([key, does]) => {
    const h = el("span", "hint");
    h.append(el("span", "key", key), " " + does);
    slot.append(h);
  });
}

export function drawReply(slot, text, marks) {
  slot.replaceChildren();
  if (text) slot.append(mark(marks.reply), text);
}

// what the theme still has to make, from what this screen drew: piece -> how many times
export function missingOn(slot) {
  const n = {};
  slot.querySelectorAll("[data-missing]").forEach((e) => { n[e.dataset.missing] = (n[e.dataset.missing] || 0) + 1; });
  if (slot.dataset.missing) n[slot.dataset.missing] = (n[slot.dataset.missing] || 0) + 1;
  return n;
}
