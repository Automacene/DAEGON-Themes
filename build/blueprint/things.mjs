// The tree of things a backend declares, read from where its commands sit (Survey's `at` on each action plug).
// A DAEGON gateway puts every command at a path in its tree of things (x-daegon-tree):
//   services                     the whole list of services         GET = read the list
//   services/{service}           one service (picked from the list) GET = read it
//   services/{service}:stop      an action on one service           the word after ':' names the action
//   services/{names[]}:deploy    an action on several picked ones   [] = several
//   services/*/logs              something about all of them        * = all
//   machines/self/network        a fixed part of the list           a plain word is a fixed screen
// Nothing here knows DAEGON's sections: any backend that declares paths like these gets the same treatment.
// Node fields: word (its path segment), path, children (Map word -> Node: fixed parts, in the order first seen),
// item (the Node for one picked item, all {param} spellings merged), params (every spelling of that item's param,
// e.g. file, workflow; single holds those that name one item, not several), reads [[plug, path]], actions [[verb, plug, path, several]].
const METHOD_VERB = { POST: "add", PUT: "set", PATCH: "change", DELETE: "remove" };

export class Node {
  constructor(word, path) {
    this.word = word; this.path = path;
    this.children = new Map(); this.item = null; this.params = []; this.single = new Set();   // single: params naming ONE item
    this.reads = []; this.actions = [];
  }
  child(word) {
    if (!this.children.has(word)) this.children.set(word, new Node(word, `${this.path}/${word}`.replace(/^\/+|\/+$/g, "")));
    return this.children.get(word);
  }
  // one picked item: every spelling of the param at this place ({service}, {source}) is the same item
  itemNode(param, several = false) {
    if (!this.item) this.item = new Node("{item}", `${this.path}/{item}`.replace(/^\/+|\/+$/g, ""));
    if (!this.params.includes(param)) this.params.push(param);
    if (!several) this.single.add(param);
    return this.item;
  }
}

// '{names[]*}' -> ['names', true]; a plain word -> [null, false]
export function splitParam(seg) {
  if (!(seg.startsWith("{") && seg.endsWith("}"))) return [null, false];
  const inner = seg.slice(1, -1);
  return [inner.replaceAll("[]", "").replaceAll("*", ""), inner.includes("[]")];
}

// put one action plug at every path it declares
function place(root, plug) {
  for (const at of plug.at || []) {
    let path = at.path, verb = null;
    const last = path.slice(path.lastIndexOf("/") + 1);
    if (last.includes(":")) { verb = path.slice(path.lastIndexOf(":") + 1); path = path.slice(0, path.lastIndexOf(":")); }
    let node = root, several = false;
    const segs = path.split("/").filter(Boolean);
    segs.forEach((seg, i) => {
      const [name, many] = splitParam(seg);
      if (name === null && seg === "*") return;                 // services/*/logs: about all of them
      if (name === null) node = node.child(seg);
      else if (many && i === segs.length - 1) { several = true; node.itemNode(name, true); }   // several picked: on the list
      else node = node.itemNode(name);
    });
    if (at.method === "GET") node.reads.push([plug, at.path]);
    else node.actions.push([verb || METHOD_VERB[at.method] || at.method.toLowerCase(), plug, at.path, several]);
  }
}

// the whole tree from every action plug that declares where it sits
export function build(plugs) {
  const root = new Node("", "");
  for (const p of [...plugs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) if (p.plug === "action") place(root, p);
  return root;
}

// every param in a path, in order: networks/{network}/members/{member} -> ['network', 'member']
export function paramsIn(path) {
  return path.split(":")[0].split("/").map((s) => splitParam(s)[0]).filter((n) => n);
}
