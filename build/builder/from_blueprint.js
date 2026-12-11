// Builder, part 0: turn the blueprint (blueprint_version 3) into screens the navigator draws, taking every label,
// description, shape and danger flag from the plug list. Nothing here is hand-made per screen: change the backend,
// re-run Survey and the blueprint maker, and this draws the new app.
// Screen kinds in the blueprint: menu (rows only), list (items you pick, then its fixed parts), item (one picked
// item), view (a fixed part). Every screen may show what it reads and carry buttons. A button whose action still
// needs inputs opens a FORM one level down (required fields), with "more options" one level further (optional ones).
// Each drawn element names the theme piece it needs (`piece`), so the builder can mark pieces the theme lacks.
// For live data (live.js) each screen also keeps where it reads (`readAt`), a list where its items come from
// (`listAt`) and the screen one item opens (`itemTemplate`), and each button where and how it runs (`at`, `method`).

const SHAPE_PIECE = { text: "input.text", number: "input.number", "yes/no": "input.yes_no",
  choice: "input.choice", list: "input.list", item: "input.item", address: "input.address", state: "input.state" };

export function screensFromBlueprint(blueprint, plugList) {
  const plugs = new Map(plugList.plugs.map((p) => [p.id, p]));
  const missing = [];
  const get = (id) => {
    const p = plugs.get(id);
    if (!p) missing.push(id);
    return p || { id, label: id, says: "missing from the plug list" };
  };
  const runs = (p) => p.runs || "workflow " + String(p.source).split(":")[1];

  // a field: its piece by shape; a name from another list is picked (opens that list one level down), a choice
  // opens its choices one level down, yes/no flips; the default is what an empty field means
  function field(id, picks) {
    const p = get(id);
    const from = picks && picks[id];
    const f = { id, label: p.label, says: p.says || "", required: !!p.required, type: p.type || "string",
                piece: from ? "input.pick" : (p.choices ? "input.choice" : (SHAPE_PIECE[p.shape] || "input.text")) };
    if (from) f.pickFrom = from;
    if (p.choices) f.choices = p.choices.filter((c) => c !== null);   // "none" is the empty field itself
    if (p.default !== null && p.default !== undefined && p.default !== "" && !(Array.isArray(p.default) && !p.default.length))
      f.default = typeof p.default === "object" ? JSON.stringify(p.default) : String(p.default);
    return f;
  }

  // a workflow has no gateway path of its own: DAEGON Control runs one through the gateway's test command with the
  // workflow's file and integration on, the typed inputs packed as JSON (DAEGON_Control ui LaunchWindow.tsx), so the
  // builder does the same when the plug list has that command
  const tester = plugs.get("control.test.run");
  const testAt = tester && (tester.at || []).find((x) => /\{file/.test(x.path));

  function button(a) {
    const p = get(a.action);
    const method = ((p.at || []).find((x) => x.path === a.at) || {}).method || "POST";
    const types = Object.fromEntries([...(a.form || []), ...(a.more || [])].map((id) => [id, get(id).type || "string"]));
    const run = { label: a.label, plug: p.id, runs: runs(p), danger: !!p.danger, piece: p.danger ? "button.danger" : "button",
                  required: a.form || [], at: a.at || null, method, types };
    if (!run.at && String(p.source || "").startsWith("workflow:") && testAt) Object.assign(run, { at: testAt.path, method: testAt.method || "POST", viaTest: true });
    if (!(a.form || []).length && !(a.more || []).length) return run;
    const form = { label: a.label, form: true, piece: "form", says: p.says || "", inputs: (a.form || []).map((id) => field(id, a.picks)), actions: [run] };
    if ((a.more || []).length) {
      const more = { label: "more options", form: true, piece: "form.more", inputs: a.more.map((id) => field(id, a.picks)), actions: [run] };
      form.actions = [{ label: `more options (${a.more.length})`, piece: "form.more", more: true, opens: more }, run];
    }
    return { label: a.label, piece: run.piece, danger: run.danger, opens: form };
  }

  function convert(node) {
    if (node.gap) return { gap: true };
    const out = { label: node.label, children: [], rowPiece: "menu.row" };
    const reads = (node.reads || []).map((r) => get(r.read));
    if ((node.reads || []).length) out.readAt = node.reads[0].at;
    if (node.picked) out.value = Object.values(node.picked)[0];   // a known item (a workflow file): its name fills the path
    if (reads.length) out.says = reads[0].says || "";
    // rule 5 of the blueprint: the read the detail panel shows (an item's own facts, or a list's item in focus)
    if (node.detail) {
      // a list's detail is always its row in focus (the list and its item may share one command: status lists every
      // service at services and reads one at services/{service}); any other screen shows its own facts
      const ofItem = node.screen === "list" && node.item && (node.item.reads || []).find((r) => r.read === node.detail);
      const own = !ofItem && (node.reads || []).find((r) => r.read === node.detail);
      out.detailAt = (ofItem || own || {}).at || null;
      out.detailOf = ofItem ? "row" : "self";
    }
    out.actions = (node.actions || []).map(button);
    if (node.screen === "list") {
      out.meta = "list";
      if (node.items_only) { out.itemsOnly = true; out.detailOf = "row"; }   // rows to see, nothing to open: each row's record shows in the detail panel
      const items = node.items || [];
      items.forEach((g) => out.children.push({ ...convert(g), rowPiece: g.screen === "menu" ? "menu.row" : "view.table" }));
      out.listAt = (node.reads || [])[0] ? node.reads[0].at : null;   // live: read this, one row per item
      delete out.readAt;   // a list reads its rows (listAt), never itself as a record
      if (node.item) out.itemTemplate = convert(node.item);
      if (!items.length && node.item) {        // live items come from the gateway: one sample row shows the item screen
        const from = get(node.items_from);
        out.children.push({ ...convert(node.item), sample: true, rowPiece: "view.table",
                            meta: `sample: items come from ${from.runs || from.label}` });
      }
      if (node.items_only && node.items_from) out.says = (out.says ? out.says + " " : "") + `Items come from ${get(node.items_from).runs}.`;
      if (items.length) { out.meta = `${items.reduce((t, g) => t + (g.children || [g]).length, 0)} known`; out.knownItems = true; }
    }
    (node.children || []).forEach((c) => out.children.push(convert(c)));
    // a group of the first screen names what it holds; any other menu says how many lines it has
    if (node.screen === "menu" && !out.meta) out.meta = node.group ? out.children.filter((c) => !c.gap).map((c) => c.label).join(", ") : `${out.children.filter((c) => !c.gap).length}`;
    if (!out.children.length) delete out.children;
    return out;
  }

  return { title: blueprint.title, brand: blueprint.brand || { product: blueprint.title }, menu: convert(blueprint.tree), missing };
}
