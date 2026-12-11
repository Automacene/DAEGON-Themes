// Read DAEGON Control's own commands from the gateway's catalog. Reads only; runs nothing.
// The gateway publishes every command as an OpenAPI 3.1 document, and DAEGON Control builds its screens from it. The
// `daegon` command keeps a copy in ~/.cache/daegon/commands/<hash>.json; this reads the newest copy (or a given file).
// For each command under /commands/ (hidden ones skipped) it gives: name, group (the catalog's tag), says (summary),
// kind (read, check, action), confirm (a person confirms first), view (how the result is shown), its fields (type,
// description, default, required), and `at`: every place it sits in the catalog's tree of things (x-daegon-tree,
// e.g. services/{service}:stop) with its method. The blueprint maker arranges screens from that tree path.
// Errors: SV_E5 no catalog found, SV_E6 catalog unreadable.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

export const CACHE = join(homedir(), ".cache", "daegon", "commands");

export function newestCatalog(path) {
  if (path) return path;
  if (!existsSync(CACHE)) return null;
  const files = readdirSync(CACHE).filter((f) => f.endsWith(".json")).map((f) => join(CACHE, f));
  files.sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs);
  return files.length ? files[files.length - 1] : null;
}

export function read(path) {
  const file = newestCatalog(path);
  if (!file || !existsSync(file)) return { source: null, commands: [], errors: [`SV_E5 no catalog in ${CACHE} (run any daegon read command once to cache it)`] };
  let doc;
  try { doc = JSON.parse(readFileSync(file, "utf8")); } catch (e) { return { source: null, commands: [], errors: [`SV_E6 ${file}: ${e.message}`] }; }
  const at = {};   // command name -> where it sits in the tree of things
  for (const item of Object.values(doc.paths || {})) {
    for (const [method, op] of Object.entries(item)) {
      if (op && typeof op === "object" && op["x-daegon-tree"] && op["x-daegon-command"])
        (at[op["x-daegon-command"]] ||= []).push({ path: op["x-daegon-tree"], method: method.toUpperCase() });
    }
  }
  const commands = [];
  for (const [route, item] of Object.entries(doc.paths || {})) {
    if (!route.startsWith("/commands/")) continue;
    for (const op of Object.values(item)) {
      if (!op || typeof op !== "object" || (op["x-daegon-cli"] || {}).hidden) continue;
      const schema = op.requestBody?.content?.["application/json"]?.schema || {};
      const required = new Set(schema.required || []);
      const fields = Object.entries(schema.properties || {}).map(([name, f]) => {
        let type = f.type ?? "string";
        if (Array.isArray(type)) type = type.find((t) => t !== "null") ?? "string";
        return { name, type, says: f.description ?? "", default: f.default ?? null, required: required.has(name), choices: f.enum ?? null };
      });
      const name = route.split("/").slice(2).join("/");
      commands.push({ name, group: (op.tags || ["other"])[0], says: op.summary ?? "", kind: op["x-daegon-kind"] ?? null,
        confirm: Boolean(op["x-daegon-confirm"]), view: op["x-daegon-view"] ?? null, fields,
        at: (at[name] || []).slice().sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.method < b.method ? -1 : a.method > b.method ? 1 : 0)) });
    }
  }
  commands.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { source: { file, hash: basename(file, ".json").slice(0, 12), openapi: doc.openapi ?? null }, commands, errors: [] };
}
