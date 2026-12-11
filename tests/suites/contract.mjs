// The mock gateway answers the same shapes as the real gateway. The real gateway's answers were recorded once, scrubbed,
// in tests/fixtures/gateway/real/ (tests/fixtures/gateway/record.mjs); this suite starts the mock itself on a free port
// (tests/fixtures/gateway/ask_mock.mjs, stopped again after), asks it for the same paths and compares:
//   - list where the gateway answers a list, record where it answers a record
//   - the same keys with the same types at the first two levels (a null on either side matches any type)
//   - the builder's helpers (nameOf, stateOf, oneRecord, factsOf in build/builder/live.js) read both answers alike
// It needs no DAEGON. A bug of 2026-12-10 started this: the real gateway answers services/<name> with a LIST holding the
// record ([] when there is none) and the mock answered a record. Then the suite proves itself: known drifts are planted
// in a scratch copy of the mock, and the matching case must fail on each.
import { noMock } from "../lib/daegon_data.mjs";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
export const name = "contract";
export const slow = true;
export const once = true;   // it tests the build and the mock, not a theme: run it for the first theme only

const live = (repo) => import(pathToFileURL(join(repo, "build/builder/live.js")).href);

const kind = (v) => v === null ? "null" : Array.isArray(v) ? "list" : typeof v === "object" ? "record" : typeof v;
const wild = (a, b) => a === "null" || b === "null";

// every difference between the real shape and the mock's, in plain words; levels: how deep keys are compared
export function differences(real, mock, level = 0, where = "") {
  const out = [];
  const rk = kind(real), mk = kind(mock);
  if (level === 0 && rk !== mk) return [`the gateway answers a ${rk} and the mock answers a ${mk}`];
  if (rk === "list" && mk === "list") {
    if (real.length && !mock.length) return [`the gateway answers items${where ? ` in '${where}'` : ""} and the mock answers an empty list`];
    if (!real.length || level >= 3) return out;
    return differences(real[0], mock[0], level + 1, `${where}[0]`);
  }
  if (rk === "record" && mk === "record") {
    const label = where ? `${where}.` : "";
    for (const k of Object.keys(real)) {
      if (!(k in mock)) { out.push(`the mock has no key '${label}${k}'`); continue; }
      const a = kind(real[k]), b = kind(mock[k]);
      if (!wild(a, b) && a !== b) out.push(`'${label}${k}' is a ${a} on the gateway and a ${b} in the mock`);
      else if (level < 2 && (a === "record" || a === "list") && a === b) out.push(...differences(real[k], mock[k], level + 1, `${label}${k}`));
    }
    for (const k of Object.keys(mock)) if (!(k in real)) out.push(`the mock has an extra key '${label}${k}'`);
  }
  return out;
}

// what the builder's helpers make of one answer: names of list items, the record of an item read, its state and facts
function helpers(L, body, isItemRead) {
  const items = Array.isArray(body) ? body : [];
  return {
    names: isItemRead ? [] : items.filter((x) => x && typeof x === "object").map(L.nameOf),
    record: L.oneRecord(body),
    one: (() => { const r = L.oneRecord(body); return r && typeof r === "object" ? { state: L.stateOf(r), facts: L.factsOf(r).length } : null; })(),
  };
}

function askMock(repo, mockDir, paths) {
  const tmp = mkdtempSync(join(tmpdir(), "contract-"));
  try {
    const list = join(tmp, "paths.json");
    writeFileSync(list, JSON.stringify(paths));
    const r = spawnSync("node", [join(repo, "tests/fixtures/gateway/ask_mock.mjs"), mockDir, list], { encoding: "utf8", maxBuffer: 1 << 28, timeout: 90000 });
    if (r.status !== 0) throw new Error((r.stderr || r.stdout || "the mock did not answer").trim().slice(0, 400));
    return JSON.parse(r.stdout);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

function fixtures(repo) {
  const dir = join(repo, "tests/fixtures/gateway/real");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => ({ file: `tests/fixtures/gateway/real/${f}`, ...JSON.parse(readFileSync(join(dir, f), "utf8")) }));
}

// the check of one path against the mock's answer
function checkOne(fx, answer, L) {
  const fail = (says, fix) => ({ file: "tools/mock_gateway/mock_gateway.py", line: 1, says, fix });
  if (!answer || answer.status !== 200) return fail(`the mock answers ${answer ? answer.status : "nothing"} for ${fx.path} and the gateway answers 200`, "make the mock answer this path: add its data to tools/mock_gateway/seed.yaml or its route to read() in mock_gateway.py");
  const diffs = differences(fx.body, answer.body);
  const rk = kind(fx.body), mk = kind(answer.body);
  const itemRead = /^[a-z_]+\/[^/]+$/.test(fx.path) || /^services\/[^/]+\/status$/.test(fx.path);
  if (diffs.length) {
    const first = diffs[0];
    const fix = rk !== mk && rk === "list" ? "change read() in mock_gateway.py to answer a list holding the record ([record], or [] when there is none), the way the gateway does"
      : rk !== mk ? "change read() in mock_gateway.py to answer a single record for this path, as the gateway does"
      : /no key|extra key/.test(first) ? "change the item's keys in tools/mock_gateway/seed.yaml (or where mock_gateway.py builds it) to exactly the gateway's keys"
      : "change that value in tools/mock_gateway/seed.yaml (or mock_gateway.py) to the type the gateway gives";
    return fail(`${first} for ${fx.path}${diffs.length > 1 ? ` (and ${diffs.length - 1} more: ${diffs.slice(1, 4).join("; ")})` : ""}`, fix);
  }
  // the builder's helpers read both alike
  const a = helpers(L, fx.body, itemRead), b = helpers(L, answer.body, itemRead);
  const unnamed = (h) => h.names.filter((n) => n === "?").length;
  if (unnamed(a) === 0 && unnamed(b)) return { file: "tools/mock_gateway/seed.yaml", line: 1, says: `the builder cannot name ${unnamed(b)} of the mock's items for ${fx.path} (nameOf gives "?") though it names the gateway's`, fix: "give the mock's items the naming key the gateway's have (service, name, id, pick, file, version or container)" };
  if (unnamed(a)) return { file: "build/builder/live.js", line: keysLine(), says: `nameOf gives "?" for ${unnamed(a)} real record(s) of ${fx.path}`, fix: "add the key that names these records to KEYS in build/builder/live.js" };
  if (itemRead && (a.record === null) !== (b.record === null)) return fail(`oneRecord finds ${a.record === null ? "no record" : "a record"} in the gateway's answer for ${fx.path} and ${b.record === null ? "none" : "one"} in the mock's`, "make the mock answer the same list-or-record shape, empty when there is no item");
  if (a.one && b.one && ((a.one.state === null) !== (b.one.state === null) || (a.one.facts > 0) !== (b.one.facts > 0))) return fail(`the builder reads state ${a.one.state} and ${a.one.facts} facts from the gateway's ${fx.path} but state ${b.one.state} and ${b.one.facts} from the mock's`, "give the mock's record a 'state' string and plain-valued fields like the gateway's");
  return null;
}

// known drifts, planted in a scratch copy of the mock: [what, file, change, path the case must fail on]
export const PLANTS = [
  ["an item read answering a record instead of a list", "mock_gateway.py", (s) => s.replace("return 200, [item] if item else []", "return 200, item or []"), "services/error_logging"],
  ["a missing item answering a record or an error instead of []", "mock_gateway.py", (s) => s.replace("return 200, [item] if item else []", "return 200, [item] if item else [{}]"), "services/no_such_service_x"],
  ["a key dropped from a service record", "mock_gateway.py", (s) => s.replace('"core": core, ', ""), "services"],
  ["a key dropped from the seed's machines", "seed.yaml", (s) => s.replace("  hostname: machine-a\n", "", 1), "machines"],
  ["a key added that the gateway does not have", "seed.yaml", (s) => s.replace("  hostname: machine-a\n", "  hostname: machine-a\n  extra_thing: 1\n", 1), "machines"],
  ["a string where the gateway has a number", "mock_gateway.py", (s) => s.replace('"parked": 0', '"parked": "0"'), "services"],
  ["a number turned into a string one level down", "seed.yaml", (s) => s.replace("    cpus: 16\n", "    cpus: '16'\n", 1), "machines"],
  ["a list answered as a record", "mock_gateway.py", (s) => s.replace("            return 200, self.data.get(word, [])", "            return 200, {'items': self.data.get(word, [])}"), "machines"],
  ["a record answered as a list", "mock_gateway.py", (s) => s.replace("            return 200, self.read_fixed(fixed)", "            return 200, [self.read_fixed(fixed)]"), "versions"],
  ["a list read answering nothing where the gateway lists items", "seed.yaml", (s) => s.replace("\nsecrets:\n", "\nsecrets: []\nold_secrets:\n"), "secrets"],
  ["a list's items with no naming key", "seed.yaml", (s) => s.replace("- name: home\n", "- label: home\n"), "networks"],
  ["a path the mock no longer knows", "seed.yaml", (s) => s.replace("\n  registry/ops:", "\n  registry/opz:"), "registry/ops"],
];

export function cases(t) {
  const why = noMock();
  if (why) return [{ id: "contract", about: `the mock gateway against the real one (skipped: ${why})`, skip: true, check: () => null }];
  const repo = t.repo;
  const fx = fixtures(repo);
  const out = [];
  if (!fx.length) return [{ id: "contract.fixtures", about: "the recorded gateway answers exist", check: () => ({ file: "tests/fixtures/gateway/record.mjs", line: 1, says: "no recorded gateway answers in tests/fixtures/gateway/real/", fix: "run: node tests/fixtures/gateway/record.mjs (the real gateway must be running)" }) }];
  const paths = fx.map((f) => f.path);
  // an answer recorded as an empty list has no item to compare keys with: only its kind (a list) is compared. Said out
  // loud, once, so nobody thinks those paths were compared as deeply as the others.
  const empties = fx.filter((f) => Array.isArray(f.body) && !f.body.length).map((f) => f.path);
  if (empties.length) out.push({ id: "contract.empty_lists", about: `${empties.length} recorded answers are empty lists (${empties.join(", ")}): only their kind is compared, not their items' keys (skipped: the gateway had no item to record)`, skip: true, check: () => null });
  const cache = new Map();
  const answers = (dir) => { if (!cache.has(dir)) { try { cache.set(dir, askMock(repo, dir, paths)); } catch (e) { cache.set(dir, e); } } return cache.get(dir); };
  const mockDir = join(repo, "tools/mock_gateway");
  const Lm = loaded;
  for (const f of fx) out.push({ id: `contract.${f.path}`, about: `the mock answers ${f.path} in the gateway's shape`, check: () => {
    const a = answers(mockDir);
    if (a instanceof Error) return { file: "tools/mock_gateway/mock_gateway.py", line: 1, says: `the mock could not be started or asked: ${a.message}`, fix: "run: python3 -I tools/mock_gateway/mock_gateway.py 8795 and read what it prints" };
    return checkOne(f, a[f.path], Lm);
  } });
  // the suite proves itself: each planted drift must make its case fail
  for (const [what, file, change, path] of PLANTS) out.push({ id: `contract.plant.${what}`, about: `the contract catches ${what}`, check: () => {
    const dir = mkdtempSync(join(tmpdir(), "contract-plant-"));
    try {
      mkdirSyncCopy(repo, dir);
      const p = join(dir, "tools/mock_gateway", file);
      const before = readFileSync(p, "utf8"), after = change(before);
      if (after === before) return { file: `tools/mock_gateway/${file}`, line: 1, says: `could not plant '${what}': the text it changes is gone`, fix: "update this plant in tests/suites/contract.mjs to the mock's current text" };
      writeFileSync(p, after);
      const a = askMock(repo, join(dir, "tools/mock_gateway"), paths);
      const f = fx.find((x) => x.path === path);
      const caught = checkOne(f, a[path], Lm);
      return caught ? null : { file: "tests/suites/contract.mjs", line: 1, says: `the contract did NOT catch ${what} (on ${path})`, fix: "tighten the comparison in tests/suites/contract.mjs until it catches it" };
    } catch (e) { return { file: "tests/suites/contract.mjs", line: 1, says: `the plant '${what}' could not run: ${e.message}`, fix: "fix the plant" }; }
    finally { rmSync(dir, { recursive: true, force: true }); }
  } });
  return out;
}

// the line of KEYS in build/builder/live.js (where the fix goes), found when needed so it never goes stale
function keysLine() {
  try { return readFileSync(fileURLToPath(new URL("../../build/builder/live.js", import.meta.url)), "utf8").split("\n").findIndex((l) => /^const KEYS\b/.test(l)) + 1 || 1; } catch { return 1; }
}

function mkdirSyncCopy(repo, dir) {
  cpSync(join(repo, "tools/mock_gateway"), join(dir, "tools/mock_gateway"), { recursive: true, filter: (p) => !p.includes("__pycache__") });
  symlinkSync(join(repo, "tools/connect"), join(dir, "tools/connect"));
}

const loaded = await live(fileURLToPath(new URL("../../", import.meta.url)));
