// Keep personal words out of the public repo. The rules live in AGENT_TOOLS/local/scrub.yaml, which git ignores, so
// the words themselves are never committed. Raw Node.
//   load()            the rules (an empty list when there is no local file: nothing is changed)
//   scrub(text, rules) text with every rule applied in order; a replacement that starts a sentence is capitalised
//   isText(path)       whether a file is text the rules apply to (by its extension)
import { existsSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as yamlIo from "./yaml_io.mjs";

const TOOLS = dirname(fileURLToPath(import.meta.url));
export const RULES_FILE = join(TOOLS, "local", "scrub.yaml");
const TEXT = new Set([".md", ".py", ".mjs", ".js", ".ts", ".json", ".yaml", ".yml", ".css", ".html", ".txt", ".sh", ""]);

export function load() {
  if (!existsSync(RULES_FILE)) return [];
  return (yamlIo.read(RULES_FILE).rules || []).map((r) => ({ re: new RegExp(r.find, "g" + (r.flags || "")), to: r.replace ?? "" }));
}

export function scrub(text, rules) {
  let out = text;
  for (const { re, to } of rules) {
    out = out.replace(re, (m, ...args) => {
      const at = args[args.length - 2], src = args[args.length - 1];
      const before = src.slice(Math.max(0, at - 3), at);
      const startsSentence = at === 0 || /(^|[.!?:]\s|\n\s*|\n- |\(|"|^- )$/.test(before) || /\n\s*$/.test(src.slice(0, at).slice(-8));
      return startsSentence && /^[A-Z]/.test(m) && to ? to[0].toUpperCase() + to.slice(1) : to;
    });
  }
  return out;
}

export const isText = (path) => TEXT.has(extname(path).toLowerCase());
