// A small CSS reader for the theme tests: enough of CSS to know, for every rule, its selector, its declarations and
// the line it starts on, and which at-rule it sits in (@media, @keyframes). Raw Node, no packages.
//   read(text) -> { rules: [{ selector, decls: [[prop, value, line]], line, at }], imports: [url], keyframes: [name] }
// Comments are removed first (their line breaks kept, so line numbers stay true).

export function stripComments(text) {
  return text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
}

// a rule's body split at its ';' but not at one inside brackets or quotes: url(data:image/png;base64,...) stays whole
function splitDecls(body) {
  const parts = [];
  let depth = 0, quote = null, from = 0;
  for (let k = 0; k < body.length; k++) {
    const c = body[k];
    if (quote) { if (c === "\\") k++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === "(") depth++;
    else if (c === ")") depth = Math.max(0, depth - 1);
    else if (c === ";" && !depth) { parts.push(body.slice(from, k)); from = k + 1; }
  }
  parts.push(body.slice(from));
  return parts;
}

const lineAt = (text, i) => text.slice(0, i).split("\n").length;

export function read(text) {
  const src = stripComments(text);
  const rules = [], imports = [], keyframes = [];
  for (const m of src.matchAll(/@import\s+url\(["']?([^"')]+)["']?\)\s*;/g)) imports.push(m[1]);
  // walk the blocks: a stack of open at-rules, so a rule knows where it sits
  let i = 0, start = 0;
  const stack = [];
  while (i < src.length) {
    const ch = src[i];
    if (ch === "{") {
      // the selector is what follows the last statement before the brace (an @import line ends with ';')
      const segment = src.slice(start, i);
      const cut = segment.lastIndexOf(";") + 1;
      const head = segment.slice(cut).trim();
      const headStart = start + cut + segment.slice(cut).search(/\S/);
      // @font-face, @page and @property hold declarations like a rule; other at-rules (@media, @keyframes) hold rules
      if (head.startsWith("@") && !/^@(font-face|page|property)\b/.test(head)) {
        const kf = head.match(/^@keyframes\s+([\w-]+)/);
        if (kf) keyframes.push(kf[1]);
        stack.push({ at: head, keyframes: !!kf });
        i++; start = i; continue;
      }
      const end = src.indexOf("}", i);
      const body = src.slice(i + 1, end);
      const decls = [];
      let offset = i + 1;
      for (const part of splitDecls(body)) {
        const c = part.indexOf(":");
        if (c > 0 && part.trim()) {
          const lead = part.search(/\S/);
          decls.push([part.slice(0, c).trim(), part.slice(c + 1).trim(), lineAt(src, offset + Math.max(lead, 0))]);
        }
        offset += part.length + 1;
      }
      const top = stack[stack.length - 1];
      rules.push({ selector: head, decls, line: lineAt(src, headStart), at: top ? top.at : null, inKeyframes: !!(top && top.keyframes) });
      i = end + 1; start = i; continue;
    }
    if (ch === "}") { stack.pop(); i++; start = i; continue; }
    i++;
  }
  return { rules, imports, keyframes };
}

// the classes in a selector, each with whether it starts its compound (the "base" of that part)
export function classesIn(selector) {
  const out = [];
  for (const part of selector.split(",")) {
    const trimmed = part.trim();
    for (const m of trimmed.matchAll(/\.([a-zA-Z][\w-]*)/g)) out.push({ name: m[1], base: m.index === 0, part: trimmed });
  }
  return out;
}

// the class a selector part is about: the first class of its last compound (".row.is-selected .caret" -> caret)
export function subjectOf(part) {
  const compounds = part.trim().split(/\s*[\s>+~]\s*/).filter(Boolean);
  const last = compounds[compounds.length - 1] || "";
  const m = last.match(/\.([a-zA-Z][\w-]*)/);
  return m ? m[1] : null;
}
