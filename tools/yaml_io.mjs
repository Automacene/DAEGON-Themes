// Read and write YAML the same way in every DAEGON Themes tool (the DAEGON maintainer's call, 2026-12-10: YAML, not JSON).
// Raw Node: the only package is `yaml` (npm, no dependencies of its own).
//   read(path)              the data in a .yaml file; throws YamlError naming the file and line when it is not YAML
//   dump(data)              block-style YAML text, keys in the order given; the same data always gives the same text
//   write(path, data, note) writes dump(data) under a '# note' header
// The gateway's command catalog stays JSON: it is the DAEGON maintainer's OpenAPI document, read as it is.
import { readFileSync, writeFileSync } from "node:fs";
import YAML from "yaml";

export class YamlError extends Error {}

export function read(path) {
  let text;
  try { text = readFileSync(path, "utf8"); } catch (e) { throw new YamlError(`${path}: ${e.code === "ENOENT" ? "missing" : e.message}`); }
  // logLevel error: a warning (an unknown tag) is judged by the security suite, not printed
  try { return YAML.parse(text, { version: "1.1", logLevel: "error" }); } catch (e) { throw new YamlError(`${path}: not YAML: ${e.message}`); }
}

export function dump(data) {
  return YAML.stringify(data, { version: "1.1", lineWidth: 120, minContentWidth: 0, indentSeq: false, aliasDuplicateObjects: false });
}

export function write(path, data, note) {
  const head = note ? note.split("\n").map((l) => `# ${l}\n`).join("") : "";
  writeFileSync(path, head + dump(data));
}
