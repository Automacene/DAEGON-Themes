// Builder, part 4: live data from the gateway the preview server connects to (tools/connect/auto.mjs: the real
// DAEGON gateway as this account's enrolled operator, else the mock gateway, else none). ?gateway=<address> points it
// elsewhere (agents and tests only). With a gateway:
//   a list screen   reads its items (GET /tree/<list path>) and shows one row per item, its state as a mark
//   an item screen  reads the picked item (GET /tree/<path with the pick filled in>) and shows its facts
//   a pick field    reads the list it picks from and offers its items
//   a view screen   reads what it shows (GET /tree/<path>): a record's facts, or a list's rows
//   a button        runs its command (POST, PUT, PATCH or DELETE /tree/<path>), its values sent as their real types,
//                   and shows what it gave back
// Errors: BL_E8 the gateway cannot be reached, BL_E7 the gateway refused (its own words are shown).
const KEYS = ["service", "name", "id", "pick", "file", "version", "container"];   // the field that names an item, first one found (the real gateway gives a container with no heartbeat service: null and only its container name)
const FINE = /^(listening|online|ready|up|done|running|ok|installed|current)/;
const WAITING = /^(starting|parked|new|stale|waiting)/;

export const nameOf = (rec) => (rec && typeof rec === "object" ? String(KEYS.map((k) => rec[k]).find((v) => v !== undefined && v !== null) ?? "?") : String(rec));
export const stateOf = (rec) => {
  const s = rec && typeof rec === "object" && typeof rec.state === "string" ? rec.state : "";
  return s ? (FINE.test(s) ? "fine" : WAITING.test(s) ? "waiting" : "trouble") : null;
};

// fill each {param} of a tree path with the picked values, in order; several picked ({names[]}) are joined by commas
export function fillPath(path, picked) {
  let i = 0;
  return path.replace(/\{[^}]+\}/g, () => encodeURIComponent(picked[i++] ?? ""));
}

// fill each {param} by its name first (a value typed or picked in the form for that param: a member, a secret's name,
// the services to deploy), else with the next item picked on the way down; a list of names is joined by commas
export function fillPathBy(path, byName, picked) {
  let i = 0;
  return path.replace(/\{([^}]+)\}/g, (_, raw) => {
    const name = raw.replace(/[[\]*]/g, "");
    const given = byName ? byName[name] : undefined;
    const v = given !== undefined && given !== "" ? (Array.isArray(given) ? given.join(",") : given) : picked[i++];
    return encodeURIComponent(v ?? "");
  });
}

// what was typed into a field, as the value its command expects (the plug list's type): yes/no as true or false, a
// number as a number, a list typed "a, b" as a list, a record typed "k=v, k=v" as a record; text that does not read as
// its type is sent as typed, so the gateway's own error says what is wrong
export function typedValue(text, type) {
  const s = String(text ?? "").trim();
  if (/^(bool|boolean)$/.test(type)) return s === "yes" || s === "true" ? true : s === "no" || s === "false" ? false : s;
  if (/^(int|integer)$/.test(type)) return /^-?\d+$/.test(s) ? Number(s) : s;
  if (/^(float|number)$/.test(type)) return s !== "" && !Number.isNaN(Number(s)) ? Number(s) : s;
  if (/^(list|array)$/.test(type)) return s ? s.split(",").map((x) => x.trim()).filter(Boolean) : [];
  if (/^(object|dict|map)$/.test(type)) return Object.fromEntries(s.split(",").map((x) => x.trim()).filter(Boolean).map((kv) => {
    const at = kv.indexOf("="); return at < 0 ? [kv, ""] : [kv.slice(0, at).trim(), kv.slice(at + 1).trim()];
  }));
  return s;
}

// one item's record from a read of one item: the gateway may answer a list holding it (services/<name> answers
// [record]); an empty list means it has no record of that item
export const oneRecord = (rec) => Array.isArray(rec) ? (rec.length ? rec[0] : null) : rec;

// the facts of one record: plain values as they are, lists as how many, nested records left out
export function factsOf(rec) {
  if (!rec || typeof rec !== "object" || Array.isArray(rec)) return [];
  return Object.entries(rec).filter(([, v]) => v === null || typeof v !== "object" || Array.isArray(v))
    .map(([k, v]) => [k, Array.isArray(v) ? `${v.length} ${v.length === 1 ? "item" : "items"}` : v === null || v === "" ? "-" : String(v)]);
}

export function makeLive(base) {
  if (!base) return null;
  const root = base.replace(/\/+$/, "") + "/tree/";
  async function call(method, path, body) {
    let r;
    try {
      r = await fetch(root + path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    } catch (e) { throw new Error(`BL_E8 the gateway at ${base} cannot be reached`); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`BL_E7 ${data.error || r.status}`);
    return data;
  }
  return {
    base,
    async hello() { try { const r = await fetch(root.slice(0, -1)); return r.ok ? await r.json() : null; } catch { return null; } },
    read: (path) => call("GET", path),
    run: (method, path, body) => call(method, path, body),
  };
}
