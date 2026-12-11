// Mockup behaviour: draws the menu from MENU (menu.js) and moves through it.
// Keys: up/down move, right arrow chooses, left arrow goes back. Mouse: pointing selects, clicking chooses,
// clicking a level in the path goes back up to it.
// A submenu opens a deeper level; a thing with facts or lines shows them with its actions as outline buttons.
// Choosing an action writes what it would run on the reply line; a danger action asks for a second press.
// Nothing is called.
const view = document.getElementById("view");
const pathEl = document.getElementById("path");
const reply = document.getElementById("reply");
document.getElementById("status").textContent = STATUS;

const trail = [MENU];   // the levels you are inside, top first
let sel = 0;            // selected position among the choosable items of this level
let armed = null;       // a danger action waiting for its second press

const here = () => trail[trail.length - 1];
const items = () => {
  const node = here();
  if (node.children) return node.children.filter((c) => !c.gap);
  return node.actions || [];
};

// Pointing moves the highlight in place: a full redraw here would replace the element under the mouse and lose the
// click that follows (found 2026-12-10).
function point(idx) {
  if (idx === sel) return;
  sel = idx;
  view.querySelectorAll(".row, .btn").forEach((e, i) => e.classList.toggle("is-selected", i === sel));
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function drawPath() {
  pathEl.replaceChildren();
  trail.forEach((n, i) => {
    if (i) pathEl.append(el("span", "path-sep", "/"));
    const part = el("span", "path-part" + (i < trail.length - 1 ? " is-link" : ""), n.label);
    if (i < trail.length - 1) part.addEventListener("click", () => up(i));   // mouse back: click a level above
    pathEl.append(part);
  });
}

function drawMenu(node) {
  const ul = el("ul", "menu");
  let i = 0;
  node.children.forEach((c) => {
    if (c.gap) { ul.append(el("li", "row-gap")); return; }
    const idx = i++;
    const li = el("li", "row" + (idx === sel ? " is-selected" : ""));
    li.append(el("span", "row-caret", ">"), el("span", "", c.label));
    const meta = el("span", "row-meta" + (c.state ? " state-" + c.state : ""), c.meta || "");
    li.append(meta);
    li.addEventListener("mouseenter", () => point(idx));
    li.addEventListener("click", () => { sel = idx; choose(); });
    ul.append(li);
  });
  view.append(ul);
}

function drawThing(node) {
  if (node.facts) {
    const dl = el("dl", "facts");
    node.facts.forEach(([k, v]) => {
      const dd = el("dd", "", v);
      if (k === "state" && node.state) dd.className = "state-" + node.state;
      dl.append(el("dt", "", k), dd);
    });
    view.append(dl);
  }
  if (node.lines) {
    const ul = el("ul", "lines");
    node.lines.forEach((l) => ul.append(el("li", "", l)));
    view.append(ul);
  }
  const row = el("div", "actions");
  (node.actions || []).forEach((a, idx) => {
    const armedHere = armed === a;
    const b = el("button", "btn" + (a.danger ? " btn-danger" : "") + (idx === sel ? " is-selected" : "") + (armedHere ? " is-armed" : ""),
                 armedHere ? "press again: " + a.label : a.label);
    b.addEventListener("mouseenter", () => point(idx));
    b.addEventListener("click", () => { sel = idx; choose(); });
    row.append(b);
  });
  view.append(row);
}

function draw() {
  view.replaceChildren();
  drawPath();
  const node = here();
  node.children ? drawMenu(node) : drawThing(node);
}

function choose() {
  const list = items();
  const pick = list[sel];
  if (!pick) return;
  if (here().children) {           // a menu line: go one level deeper
    if (trail.includes(pick)) { reply.textContent = "already on this path; not opened again"; return; }
    trail.push(pick); sel = 0; armed = null; reply.textContent = ""; draw(); return;
  }
  if (pick.danger && armed !== pick) {   // first press of a danger action
    armed = pick; reply.textContent = pick.label + ": press again to confirm"; checkTree();
draw();
    setTimeout(() => { if (armed === pick) { armed = null; reply.textContent = ""; draw(); } }, 3000);
    return;
  }
  armed = null;
  reply.textContent = "would run: " + pick.runs;
  checkTree();
draw();
}

// Go back up to level i of the real path (0 = the top); the level you leave stays selected.
function up(i) {
  if (i >= trail.length - 1) return;
  const left = trail[i + 1];
  trail.length = i + 1; armed = null; reply.textContent = "";
  sel = Math.max(0, items().indexOf(left)); draw();
}

function back() { up(trail.length - 2); }

// Navigation stays in its chain (The designer, 2026-12-10): as deep as the app goes, back up the same way, never moved to a
// place outside the chain you came down (no jumps, no links). One home per screen. Checked once on load.
function checkTree() {
  const problems = [], homes = new Map();
  (function walk(node, path) {
    if (path.includes(node)) { problems.push("loop: " + path.map((n) => n.label).join(" / ") + " / " + node.label); return; }
    if (homes.has(node)) problems.push("two homes: " + node.label);
    homes.set(node, true);
    if (node.jump || node.link) problems.push("leaves the chain: " + node.label);
    (node.children || []).filter((c) => !c.gap).forEach((c) => walk(c, [...path, node]));
  })(MENU, []);
  if (problems.length) { console.error("menu is not a tree:", problems); reply.textContent = "menu problem: " + problems[0]; }
  return problems;
}

document.addEventListener("keydown", (e) => {
  const n = items().length;
  // the designer, 2026-12-10: right arrow chooses, left arrow goes back, up and down move. Enter and Escape do nothing.
  if (e.key === "ArrowDown") { sel = (sel + 1) % n; e.preventDefault(); draw(); }
  else if (e.key === "ArrowUp") { sel = (sel - 1 + n) % n; e.preventDefault(); draw(); }
  else if (e.key === "ArrowRight") { e.preventDefault(); choose(); }
  else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
});

checkTree();
draw();
