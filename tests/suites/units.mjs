// Unit tests for the builder's data helpers (build/builder/live.js), the functions that turn what the gateway answers
// into rows, names, states and paths. Each case is a known input and its exact expected output. The first two cases
// are the bugs found on 2026-12-10 against the real gateway: a container with no heartbeat comes as service: null
// (its name must fall back to its container), and a read of one item answers a list holding it (services/<name>
// answers [record], an empty list when there is no record).
import { factsOf, fillPath, fillPathBy, nameOf, oneRecord, stateOf, typedValue } from "../../build/builder/live.js";
export const name = "units";

const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const CASES = [
  ["a container with no heartbeat is named by its container", () => nameOf({ service: null, container: "moto_door" }) === "moto_door"],
  ["a one-item list is read as that item", () => eq(oneRecord([{ service: "a" }]), { service: "a" })],
  ["an empty list means no record", () => oneRecord([]) === null],
  ["a single record stays as it is", () => eq(oneRecord({ service: "a" }), { service: "a" })],
  ["a record is named by its service first", () => nameOf({ service: "notes_core", name: "x" }) === "notes_core"],
  ["a record with no naming field is '?'", () => nameOf({ state: "x" }) === "?"],
  ["a plain value names itself", () => nameOf("stack-01") === "stack-01"],
  ["listening is fine", () => stateOf({ state: "listening" }) === "fine"],
  ["starting is waiting", () => stateOf({ state: "starting" }) === "waiting"],
  ["restarting is trouble", () => stateOf({ state: "restarting, no heartbeat" }) === "trouble"],
  ["no state is no mark", () => stateOf({ service: "a" }) === null],
  ["a path is filled in order", () => fillPath("machines/{machine}/services/{service}", ["m1", "s1"]) === "machines/m1/services/s1"],
  ["a filled value is made safe for a path", () => fillPath("files/{file}", ["a b/c"]) === "files/a%20b%2Fc"],
  ["facts keep plain values and count lists", () => eq(factsOf({ a: 1, b: "", c: [1, 2], d: { x: 1 } }), [["a", "1"], ["b", "-"], ["c", "2 items"]])],
  ["facts of a list are none", () => eq(factsOf([1, 2]), [])],
  // found by the audit of 2026-12-10: a name typed in a form never reached the command's path, and every value was sent as text
  ["a path part is filled by the name typed for it", () => fillPathBy("secrets/{name}", { name: "api_key" }, []) === "secrets/api_key"],
  ["a typed name fills its part, the picked item the rest", () => fillPathBy("networks/{network}/members/{member}", { member: "m1" }, ["net1"]) === "networks/net1/members/m1"],
  ["several names fill one part, joined by commas", () => fillPathBy("services/{names[]}:deploy", { names: ["a", "b"] }, []) === "services/a%2Cb:deploy"],
  ["an empty typed name falls back to the picked item", () => fillPathBy("services/{service}:stop", { service: "" }, ["notes_core"]) === "services/notes_core:stop"],
  ["yes and no are sent as true and false", () => typedValue("yes", "bool") === true && typedValue("no", "boolean") === false],
  ["a whole number is sent as a number", () => typedValue("5", "integer") === 5 && typedValue("5", "int") === 5],
  ["a decimal is sent as a number", () => typedValue("2.5", "float") === 2.5],
  ["a list typed a, b is sent as a list", () => eq(typedValue("a, b", "list"), ["a", "b"]) && eq(typedValue("", "array"), [])],
  ["a record typed k=v is sent as a record", () => eq(typedValue("k=v, x=1", "object"), { k: "v", x: "1" })],
  ["text that is not its type is sent as typed", () => typedValue("five", "integer") === "five"],
];

export function cases() {
  return CASES.map(([what, ok]) => ({ id: `units.${what}`, about: what, check: () => {
    let r; try { r = ok(); } catch (e) { return { file: "build/builder/live.js", line: 1, says: `${what}: crashed (${e.message})`, fix: "fix the helper in live.js" }; }
    return r ? null : { file: "build/builder/live.js", line: 1, says: `${what}: wrong result`, fix: "fix the helper in live.js" };
  } }));
}
