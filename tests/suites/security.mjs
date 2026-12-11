// A theme comes from a stranger, through a pull request, and runs inside the user's desktop window and browser. It may
// harm or track a user in none of these ways. Raw Node, no packages. Every check is one case per file (or per key), so
// a failure names its file and line.
//   file        the file itself: allowed kind, not hidden, not a link, not an executable, not too big, really what its name says
//   text        any text file: no hidden direction or zero-width characters, no obfuscation (huge lines, blobs, escapes)
//   css         no address outside the theme, no script in a style, only plain images and woff2 as data
//   svg         no script, no handler, no foreignObject, no address outside the file
//   html        no frame, plug-in, form or redirect; links and sources stay inside the theme; no script or handler
//   code        components, types and generated code: no network, evaluation, storage, navigation, injection or imports
//                 from outside the theme
//   yaml        theme.yaml has only known keys; no yaml file holds an address
//   readme      links go to https:, to text inside the theme, and to nothing else
//   size        the whole theme stays small
// Comments are scanned too (a stranger can hide real code behind comment-looking text); only a line that starts with
// // is skipped in code, because nothing after // on that line can run.
// scan_theme.mjs passes opts.root, the folder as it really is (symlinks and all); the runner passes nothing and the
// theme's own folder is used.
import { lstatSync, openSync, closeSync, readSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join, posix } from "node:path";
export const name = "security";

// ---- the rules' tables -------------------------------------------------------------------------------------------
const KNOWN_KEYS = ["format", "name", "title", "version", "description", "made", "atoms", "molecules", "organisms", "templates",
  "default_template", "controls", "key_hints", "marks", "provides", "danger", "navigation"];
const EXT = new Set(["css", "ts", "js", "html", "yaml", "md", "svg", "png", "jpg", "jpeg", "gif", "webp", "woff2", "json"]);
const BINARY = new Set(["png", "jpg", "jpeg", "gif", "webp", "woff2"]);
const MAGIC = { png: [0x89, 0x50, 0x4e, 0x47], jpg: [0xff, 0xd8, 0xff], jpeg: [0xff, 0xd8, 0xff], gif: [0x47, 0x49, 0x46, 0x38], woff2: [0x77, 0x4f, 0x46, 0x32] };
const WHERE_TS = /^(molecules|organisms|types|mockup)\//, WHERE_JS = /^(generated|mockup)\//;
const CODE_DIRS = /^(molecules|organisms|types|generated|mockup)\//;
const MAX_FILE = 512 * 1024, MAX_THEME = 5 * 1024 * 1024, MAX_LINE = 1000, MAX_BLOB = 200, MAX_ENTRIES = 5000;
const README_TEXT = new Set(["md", "txt", "yaml", "json", "css", "ts"]);
const README_IMG = new Set(["png", "jpg", "jpeg", "gif", "webp"]);
const DOWNLOAD = new Set(["exe", "msi", "dmg", "pkg", "deb", "rpm", "zip", "tar", "gz", "tgz", "7z", "rar", "sh", "bat", "cmd", "ps1", "jar", "apk", "bin", "iso", "appimage", "scr", "js", "mjs", "vbs", "wasm", "dll", "so", "com", "lnk", "xz", "bz2"]);
// the only data: addresses allowed, and what their bytes must start with
const DATA_OK = { "image/png": MAGIC.png, "image/jpeg": MAGIC.jpeg, "image/gif": MAGIC.gif, "image/webp": "webp", "font/woff2": MAGIC.woff2, "application/font-woff2": MAGIC.woff2 };
const DATA_URI_OK = /data:(?:image\/(?:png|jpeg|gif|webp)|font\/woff2|application\/font-woff2);base64,[A-Za-z0-9+/]*={0,2}/gi;

// ---- small helpers -----------------------------------------------------------------------------------------------
const lineAt = (text, i) => { let n = 1; for (let k = 0; k < i && k < text.length; k++) if (text.charCodeAt(k) === 10) n++; return n; };
// show a snippet safely: printable ASCII as it is, anything else as \uXXXX (never echo a hidden character)
const show = (s, n = 60) => { const c = String(s).replace(/\s+/g, " ").trim(); return (c.length > n ? c.slice(0, n) + "..." : c).replace(/[^\x20-\x7e]/g, (ch) => "\\u" + ch.codePointAt(0).toString(16).padStart(4, "0")); };
const blank = (s) => s.replace(/[^\n]/g, " ");
const decodeEntities = (s) => s.replace(/&#x([0-9a-f]+);?/gi, (_, h) => cp(parseInt(h, 16))).replace(/&#(\d+);?/g, (_, d) => cp(+d))
  .replace(/&(colon|tab|newline|amp|lt|gt|quot|apos|sol|lpar|rpar);?/gi, (_, n) => ({ colon: ":", tab: " ", newline: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", sol: "/", lpar: "(", rpar: ")" })[n.toLowerCase()]);
const cp = (n) => { try { return n === 10 || n === 13 || n === 12 ? " " : String.fromCodePoint(n); } catch { return " "; } };
const decodeCss = (s) => s.replace(/\\([0-9a-fA-F]{1,6})[ \t\n\r\f]?|\\([^\n])/g, (_, h, c) => h ? cp(parseInt(h, 16)) : c);
// the text with every line that starts with // removed (code only)
const maskLineComments = (s) => s.split("\n").map((l) => /^\s*\/\//.test(l) ? blank(l) : l).join("\n");
const maskDataUris = (s) => s.replace(DATA_URI_OK, "data:IMG");

// an address that stays inside the theme: relative, no scheme, no leading slash, no climbing out of the folder
function isLocal(target, fromFile) {
  let t = String(target).trim();
  if (t === "" || t.startsWith("#")) return true;
  try { t = decodeURIComponent(t); } catch { /* keep as written */ }
  t = t.replace(/[\u0000-\u001f\u007f]/g, "");
  if (/^[a-z][a-z0-9+.-]*:/i.test(t) || /^[\\/]/.test(t) || t.includes("\\")) return false;
  return !posix.normalize(posix.join(posix.dirname(fromFile), t.split(/[?#]/)[0])).startsWith("..");
}

// "javascript:" however it is spelt: entities, spaces, tabs and newlines inside the word
function findScheme(text, schemes) {
  const d = decodeEntities(text), chars = [], at = [];
  let line = 1;
  for (const ch of d) { if (ch === "\n") line++; if (/[\s\u0000-\u001f\u007f\u00ad\u200b-\u200d\u2060\ufeff]/.test(ch)) continue; chars.push(ch); at.push(line); }
  const sq = chars.join(""), out = [];
  for (const m of sq.matchAll(new RegExp(`(?:${schemes.join("|")}):`, "gi"))) out.push({ line: at[m.index], what: m[0] });
  return out;
}

function dataProblem(uri) {   // uri starts at "data:"
  const m = uri.match(/^data:([^;,]*)((?:;[^;,]*)*),/i);
  if (!m) return "has a data: address that is not complete";
  const mime = m[1].toLowerCase();
  if (!(mime in DATA_OK)) return `has a data: address of kind '${show(mime, 30) || "none"}' (only png, jpeg, gif, webp images and woff2 fonts are allowed as data)`;
  if (!/;base64$/i.test(m[2])) return "has a data: image that is not base64";
  const b64 = uri.slice(m[0].length).match(/^[A-Za-z0-9+/]*/)[0].slice(0, 24);
  let bytes; try { bytes = Buffer.from(b64.slice(0, b64.length - (b64.length % 4)), "base64"); } catch { bytes = Buffer.alloc(0); }
  const want = DATA_OK[mime];
  const ok = want === "webp" ? bytes.slice(0, 4).toString("latin1") === "RIFF" && bytes.length >= 8 || (bytes.length >= 4 && bytes.slice(0, 4).toString("latin1") === "RIFF")
    : want.every((b, i) => bytes[i] === b);
  return ok ? null : `has a data: ${mime} whose bytes are not really that kind of file`;
}

// ---- css ---------------------------------------------------------------------------------------------------------
// opts.svg: skip the // rule and the xmlns namespaces; opts.html: text inside a page (no // rule)
function cssFindings(text, rel, opts = {}) {
  const out = [], add = (i, says, fix) => out.push({ line: lineAt(d, i), says, fix });
  let d = decodeCss(text);
  if (opts.svg) d = d.replace(/xmlns(?::\w+)?\s*=\s*("[^"]*"|'[^']*')/g, (m) => blank(m));
  const GO = "a theme loads nothing from outside its own folder: copy the file into the theme and use a relative path";
  for (const m of d.matchAll(/(?<![\w-])(?:https?|ftp|wss?|file):/gi)) add(m.index, `${rel} names an address outside the theme ('${show(d.slice(m.index, m.index + 50))}')`, GO);
  if (!opts.svg && !opts.html) for (const m of d.matchAll(/\/\//g)) add(m.index, `${rel} has a '//' address ('${show(d.slice(Math.max(0, m.index - 6), m.index + 40))}')`, GO);
  for (const m of d.matchAll(/@import\s*(?:url\(\s*)?(["']?)([^"')\s;]*)\1/gi))
    if (!isLocal(m[2], rel)) add(m.index, `${rel} imports a file from outside the theme ('${show(m[2])}')`, "import only files inside the theme, with a relative path");
  for (const m of d.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi)) {
    const target = (m[1] ?? m[2] ?? m[3] ?? "").trim();
    if (/^data:/i.test(target)) continue;   // judged below
    if (!isLocal(target, rel)) add(m.index, `${rel} has url() pointing outside the theme ('${show(target)}')`, "point url() at a file inside the theme, with a relative path");
  }
  for (const m of d.matchAll(/image-set\(([^)]*)\)/gi)) for (const s of m[1].matchAll(/["']([^"']*)["']/g))
    if (!/^data:/i.test(s[1]) && !isLocal(s[1], rel)) add(m.index, `${rel} has image-set() pointing outside the theme ('${show(s[1])}')`, "use files inside the theme");
  for (const b of d.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
    const src = b[1].match(/src\s*:([^;]*)/i);
    if (src) for (const u of src[1].matchAll(/url\(\s*["']?([^"')]*)/gi))
      if (!/^data:/i.test(u[1].trim()) && !isLocal(u[1], rel)) add(b.index, `${rel} loads a font from the internet or outside the theme ('${show(u[1])}')`, "ship the font as a woff2 file inside the theme and point src at it with a relative path");
  }
  for (const m of d.matchAll(/(?:javascript|vbscript|livescript):/gi)) add(m.index, `${rel} has a ${m[0]} address`, "remove it: a style never runs script");
  for (const m of d.matchAll(/expression\s*\(/gi)) add(m.index, `${rel} uses expression(), which runs script in old engines`, "remove it");
  for (const m of d.matchAll(/(?<!scroll-)(?<![a-z0-9])behavior\s*:/gi)) add(m.index, `${rel} uses behavior:, which attaches script to an element`, "remove it");
  for (const m of d.matchAll(/-moz-binding/gi)) add(m.index, `${rel} uses -moz-binding, which attaches script to an element`, "remove it");
  for (const m of d.matchAll(/\bdata:(?=[^\s"'()]*[;,])/gi)) {
    const bad = dataProblem(d.slice(m.index, m.index + 400));
    if (bad) add(m.index, `${rel} ${bad}`, "inline only a real png, jpeg, gif or webp image or a woff2 font as base64, or ship it as a file");
  }
  return out;
}

// ---- html --------------------------------------------------------------------------------------------------------
const URL_ATTRS = new Set(["href", "src", "srcset", "poster", "data", "action", "formaction", "background", "ping", "xlink:href", "cite", "manifest", "longdesc", "usemap", "codebase", "icon"]);
const BAD_TAGS = ["iframe", "object", "embed", "form", "base", "frame", "frameset", "applet", "portal"];
function parseTags(text) {
  const tags = [];
  for (const m of text.matchAll(/<([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g)) {
    const attrs = [];
    for (const a of m[2].matchAll(/([^\s=\/"'<>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) attrs.push({ name: a[1].toLowerCase(), value: a[2] ?? a[3] ?? a[4] ?? "", index: m.index });
    tags.push({ tag: m[1].toLowerCase(), attrs, index: m.index, end: m.index + m[0].length });
  }
  return tags;
}
function htmlFindings(text, rel) {
  const out = [], add = (i, says, fix) => out.push({ line: lineAt(text, i), says, fix });
  const inMockup = rel.startsWith("mockup/");
  for (const t of parseTags(text)) {
    if (BAD_TAGS.includes(t.tag)) add(t.index, `${rel} has a <${t.tag}> element`, `remove it: a theme has no frames, plug-ins, forms or base address`);
    if (t.tag === "script") {
      const src = t.attrs.find((a) => a.name === "src");
      if (!inMockup) add(t.index, `${rel} has a <script> element`, "a template places components; it never runs code");
      else if (!src) add(t.index, `${rel} has an inline <script>`, "put the script in a .js file inside the theme and load it with a relative src");
    }
    if (t.tag === "meta") {
      const he = t.attrs.find((a) => a.name === "http-equiv");
      if (he && !/^(content-type|content-security-policy|x-ua-compatible)$/i.test(he.value.trim())) add(t.index, `${rel} has <meta http-equiv="${show(he.value, 20)}">, which can redirect or set a cookie`, "remove it");
    }
    if (t.tag === "link") {
      const href = t.attrs.find((a) => a.name === "href");
      if (href && !isLocal(decodeEntities(href.value), rel)) add(t.index, `${rel} has a <link> to something outside the theme ('${show(href.value)}')`, "link only stylesheets that are inside the theme, with a relative path");
    }
    for (const a of t.attrs) {
      if (/^on[a-z]+$/.test(a.name)) add(t.index, `${rel} has the handler ${a.name}= on <${t.tag}>`, "a theme has no inline handlers: handlers live in the app");
      if (a.name === "srcdoc") add(t.index, `${rel} has a srcdoc attribute, which embeds a whole page`, "remove it");
      if (URL_ATTRS.has(a.name) && !(t.tag === "link" && a.name === "href")) {
        const parts = a.name === "srcset" ? a.value.split(",").map((s) => s.trim().split(/\s+/)[0]) : [a.value];
        for (const p of parts) {
          const v = decodeEntities(p).replace(/[\u0000-\u0020\u007f]/g, "");
          if (/^data:/i.test(v)) { const bad = dataProblem(v.slice(0, 400)); if (bad) add(t.index, `${rel} <${t.tag} ${a.name}> ${bad}`, "inline only plain images as base64"); }
          else if (!isLocal(v, rel)) add(t.index, `${rel} <${t.tag}> ${a.name} points outside the theme ('${show(p)}')`, "point it at a file inside the theme, with a relative path");
        }
      }
    }
  }
  for (const s of findScheme(text, ["javascript", "vbscript", "livescript"])) out.push({ line: s.line, says: `${rel} has '${s.what}' in an attribute or text`, fix: "remove it: a theme has no script addresses" });
  for (const b of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) for (const f of cssFindings(b[1], rel, { html: true })) out.push({ ...f, line: f.line + lineAt(text, b.index + b[0].indexOf(">") + 1) - 1 });
  for (const a of text.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) for (const f of cssFindings(a[1] ?? a[2], rel, { html: true })) out.push({ ...f, line: f.line + lineAt(text, a.index) - 1 });
  return out;
}

// ---- svg ---------------------------------------------------------------------------------------------------------
function svgFindings(text, rel) {
  const out = [], add = (i, says, fix) => out.push({ line: lineAt(text, i), says, fix });
  const d = decodeEntities(text);
  for (const m of d.matchAll(/<\s*script\b/gi)) add(m.index, `${rel} has a <script>`, "remove it: an image never runs code");
  for (const m of d.matchAll(/<\s*foreignObject\b/gi)) add(m.index, `${rel} has a <foreignObject>, which embeds a web page`, "remove it");
  for (const m of d.matchAll(/[\s"'\/]on[a-z]+\s*=/gi)) add(m.index, `${rel} has an event handler ('${show(m[0])}')`, "remove it");
  for (const m of d.matchAll(/<!(?:DOCTYPE|ENTITY)|<\?xml-stylesheet/gi)) add(m.index, `${rel} has '${m[0]}', which can load something from outside`, "remove it");
  for (const m of d.matchAll(/(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)) {
    const v = (m[1] ?? m[2]).trim().replace(/[\u0000-\u0020\u007f]/g, "");
    if (v.startsWith("#")) continue;
    if (/^data:/i.test(v) && !dataProblem(v.slice(0, 400))) continue;
    add(m.index, `${rel} has an href that goes outside the file ('${show(v)}')`, "an svg may point only at its own parts (#id)");
  }
  for (const s of findScheme(text, ["javascript", "vbscript", "livescript"])) out.push({ line: s.line, says: `${rel} has '${s.what}'`, fix: "remove it" });
  for (const f of cssFindings(text, rel, { svg: true })) if (!/javascript|vbscript/.test(f.says)) out.push(f);
  return out;
}

// ---- code (ts and js) --------------------------------------------------------------------------------------------
const NET = "makes a network call or opens a connection", EVAL = "evaluates text as code", STORE = "reads or writes browser storage",
  NAV = "navigates or opens a window", FRAME = "reaches another window", INJ = "writes markup from a string";
const CODE_RULES = [
  [/\bfetch\b/, NET], [/\bXMLHttpRequest\b/, NET], [/\bWebSocket\b/, NET], [/\bEventSource\b/, NET], [/\bsendBeacon\b/, NET],
  [/\bimport\s*\(/, "does a dynamic import(), which loads code at run time"], [/\brequire\s*\(/, "calls require()"],
  [/\bimportScripts\b|\bnew\s+(?:Shared)?Worker\b|\bWorker\s*\(|\bserviceWorker\b/, "starts a worker"], [/\bnew\s+Image\b/, "makes an Image, which sends a request"],
  [/\bRTCPeerConnection\b|\bWebTransport\b/, NET],
  [/\beval\b/, EVAL], [/\bFunction\b/, EVAL], [/\bexecScript\b/, EVAL], [/\bset(?:Timeout|Interval)\s*\(\s*(?:["'`]|String\b)/, "gives setTimeout or setInterval a string, which is evaluated"],
  [/\.constructor\s*[(\[]|\[\s*["'`]constructor["'`]\s*\]/, "reaches the Function constructor"],
  [/\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b|\bcookieStore\b|\bopenDatabase\b|\bcaches\s*\./, STORE], [/\bdocument\s*\.\s*cookie\b/, STORE],
  [/\bwindow\s*\.\s*open\b|(?<![\w$.])open\s*\(/, NAV],
  [/\b(?:window\s*\.\s*|document\s*\.\s*|self\s*\.\s*|globalThis\s*\.\s*)?location\b\s*(?:=(?!=)|\.\s*(?:href|assign|replace|reload|hash|search|pathname|origin)\b)/, NAV],
  [/\bhistory\s*\.\s*(?:push|replace)State\b/, NAV],
  [/\bpostMessage\b|\bBroadcastChannel\b|\bMessageChannel\b|\bMessagePort\b/, "sends messages between windows"],
  [/(?<![\w$.])(?:top|parent)\s*\./, FRAME], [/\b(?:window|self|globalThis)\s*\.\s*(?:top|parent|frames|opener)\b/, FRAME], [/\bopener\b/, FRAME],
  [/\bcontentWindow\b|\bcontentDocument\b|\bframeElement\b/, FRAME],
  [/\b(?:innerHTML|outerHTML|insertAdjacentHTML|srcdoc|createContextualFragment)\b/, INJ], [/\bdocument\s*\.\s*write(?:ln)?\b|\bexecCommand\b/, INJ],
  [/createElement(?:NS)?\s*\(\s*["'`]\s*(?:script|iframe|object|embed|form|link|base|meta|frame|style)\b/i, "creates an element a theme may not have"],
  [/\.\s*(?:src|href|action|formAction|srcdoc)\s*=(?!=)|setAttribute\s*\(\s*["'`](?:src|href|srcdoc|action|formaction|data|on\w+)\b/i, "sets an address or handler from code"],
  [/\batob\b|\bbtoa\b|\bfromCharCode\b|\bfromCodePoint\b/, "decodes or builds text from numbers, a way to hide code"],
  [/\b(?:window|globalThis|self|document|top|parent)\s*\[|\bReflect\s*\.\s*(?:get|apply|construct)\b/, "reaches a global by a computed name, a way to hide a call"],
  [/__TAURI|@tauri-apps|\binvoke\s*\(|\bwebkit\s*\.\s*messageHandlers|\bchrome\s*\.\s*webview/, "reaches the desktop shell's native bridge"],
  [/navigator\s*\.\s*(?:clipboard|geolocation|mediaDevices|permissions|credentials|usb|serial|bluetooth|hid)\b|\bgetUserMedia\b|\bNotification\b/, "asks for a device or permission"],
  [/javascript\s*:/i, "has a javascript: address"],
];
function codeFindings(text, rel) {
  const out = [], m = maskLineComments(text), add = (i, says, fix) => out.push({ line: lineAt(text, i), says, fix });
  const FIX = "a theme draws; it does not talk to the network, the page or the system. Remove it (reword a comment that merely mentions it)";
  for (const [re, what] of CODE_RULES) for (const x of m.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))) add(x.index, `${rel} ${what} ('${show(x[0])}')`, FIX);
  const specs = [...m.matchAll(/\bfrom\s*["'`]([^"'`]+)["'`]/g), ...m.matchAll(/\bimport\s*["'`]([^"'`]+)["'`]/g), ...m.matchAll(/\bimport\s*\(\s*["'`]([^"'`]+)["'`]/g)];
  for (const x of specs) if (!/^\.{1,2}\//.test(x[1]) || !isLocal(x[1], rel)) add(x.index, `${rel} imports '${show(x[1])}', which is outside the theme folder`, "import only files inside the theme, with a relative path");
  return out;
}

// ---- text, obfuscation, hidden characters ------------------------------------------------------------------------
const BIDI = /[\u202a-\u202e\u2066-\u2069]/, HIDDEN = /[\u200b-\u200d\u2060\ufeff\u180e\u00ad]/;
function textFindings(text, rel, ext) {
  const out = [], lines = text.split("\n");
  lines.forEach((raw, i) => {
    const line = i + 1, l = i === 0 ? raw.replace(/^\ufeff/, "") : raw;
    if (BIDI.test(l)) out.push({ line, says: `${rel}:${line} has a hidden text-direction character (U+${l.match(BIDI)[0].codePointAt(0).toString(16).toUpperCase()}), which makes code read differently from how it runs`, fix: "delete the character; no legitimate theme needs it" });
    if (HIDDEN.test(l)) out.push({ line, says: `${rel}:${line} has an invisible character (U+${l.match(HIDDEN)[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0")})`, fix: "delete the character" });
    const c = maskDataUris(l);
    if (c.length > MAX_LINE) out.push({ line, says: `${rel}:${line} is ${c.length} characters long on one line (the limit is ${MAX_LINE}), which is how minified or hidden code looks`, fix: "put readable source in the theme, one statement or rule per line" });
    for (const b of c.matchAll(/[A-Za-z0-9+/]{200,}={0,2}|\b[0-9a-fA-F]{200,}\b/g)) if (new Set(b[0]).size >= 8) { out.push({ line, says: `${rel}:${line} has a ${b[0].length}-character base64 or hex blob`, fix: "ship binary data as a real image or woff2 file in the theme, not as text" }); break; }
    const esc = (c.match(/\\x[0-9a-fA-F]{2}|\\u[0-9a-fA-F]{4}|\\u\{[0-9a-fA-F]+\}/g) || []).length + (ext === "html" || ext === "svg" ? (c.match(/&#x?[0-9a-fA-F]+;/g) || []).length : 0) + (ext === "css" ? (c.match(/\\[0-9a-fA-F]{2,6}/g) || []).length : 0);
    if (esc >= 8) out.push({ line, says: `${rel}:${line} is made mostly of ${esc} character escapes, a way to hide what the text says`, fix: "write the text out plainly" });
  });
  return out;
}

// ---- readme ------------------------------------------------------------------------------------------------------
function targetProblem(raw, isImage, rel, linkText) {
  const v = decodeEntities(String(raw).trim().replace(/^<|>$/g, "")).replace(/[\u0000-\u0020\u007f]/g, "");
  if (v === "" || v.startsWith("#")) return null;
  const scheme = v.match(/^([a-z][a-z0-9+.-]*):/i);
  if (v.startsWith("//") || v.startsWith("\\\\")) return "a link with no scheme that goes to another host";
  if (scheme) {
    if (scheme[1].toLowerCase() !== "https") return `a ${scheme[1]}: link (only https: is allowed)`;
    let u; try { u = new URL(v); } catch { return "an https link that is not a valid address"; }
    if (isImage) return "an image loaded from the internet (it tells the host who read the README)";
    if (u.username || u.password) return "an address with a user name or password in it";
    if (/^\d+(\.\d+){0,3}$/.test(u.hostname) || u.hostname.startsWith("[")) return "an address that is a raw number, not a name";
    if (/(^|\.)xn--/.test(u.hostname) || /[^\x00-\x7f]/.test(v.split("/")[2] || "")) return "an address with a look-alike (non-ASCII) host name";
    const ext = extname(u.pathname).slice(1).toLowerCase();
    if (DOWNLOAD.has(ext)) return `a link to a .${ext} download, which is not plain text`;
    if (linkText && /^(?:https?:\/\/|www\.)/i.test(linkText.trim())) { let th; try { th = new URL(linkText.trim().startsWith("www.") ? "https://" + linkText.trim() : linkText.trim()).hostname; } catch { th = null; } if (th && th.replace(/^www\./, "") !== u.hostname.replace(/^www\./, "")) return `a link whose text shows ${th} but goes to ${u.hostname}`; }
    return null;
  }
  if (!isLocal(v, rel)) return "a link that points outside the theme folder";
  const ext = extname(v.split(/[?#]/)[0]).slice(1).toLowerCase();
  if (ext && !(isImage ? README_IMG : README_TEXT).has(ext)) return `a link to a .${ext} file, which is not plain text`;
  return null;
}
function readmeFindings(text, rel) {
  const out = [], add = (i, says) => out.push({ line: lineAt(text, i), says: `${rel} has ${says}`, fix: "keep README links to https: addresses or plain-text files inside the theme, and put images inside the theme" });
  let t = text.replace(/^[ \t]{0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]{0,3}\1[`~]*[ \t]*$|(?![\s\S]))/gm, blank).replace(/(`+)(?!`)[\s\S]*?(?<!`)\1(?!`)/g, blank);
  t = t.replace(/<!--[\s\S]*?-->/g, blank);
  for (const m of t.matchAll(/(!?)\[((?:[^\[\]]|\[[^\]]*\])*)\]\(\s*(<[^>]*>|[^\s)]*(?:\([^)]*\)[^\s)]*)*)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)) { const p = targetProblem(m[3], !!m[1], rel, m[2]); if (p) add(m.index, `${p} ('${show(m[3])}')`); }
  for (const m of t.matchAll(/^ {0,3}\[[^\]]+\]:\s*(<[^>]*>|\S+)/gm)) { const p = targetProblem(m[1], false, rel, ""); if (p) add(m.index, `${p} ('${show(m[1])}')`); }
  for (const m of t.matchAll(/<([a-zA-Z][a-zA-Z0-9+.-]*:[^\s<>]*|[^@\s<>]+@[^\s<>]+)>/g)) { const p = targetProblem(m[1].includes("@") && !m[1].includes(":") ? "mailto:" + m[1] : m[1], false, rel, ""); if (p) add(m.index, `${p} ('${show(m[1])}')`); }
  for (const m of t.matchAll(/\b[a-zA-Z][a-zA-Z0-9+.-]*:\/\/[^\s<>)"'\]]+|\b(?:javascript|vbscript|data):[^\s<>)"']+/g)) { const p = targetProblem(m[0], false, rel, ""); if (p) add(m.index, `${p} ('${show(m[0])}')`); }
  for (const tag of parseTags(t)) {
    if (["script", "iframe", "object", "embed", "form", "style", "link", "meta", "base", "svg", "input", "button", "frame", "applet"].includes(tag.tag)) add(tag.index, `a <${tag.tag}> element`);
    for (const a of tag.attrs) {
      if (/^on[a-z]+$/.test(a.name)) add(tag.index, `the handler ${a.name}= on <${tag.tag}>`);
      if (URL_ATTRS.has(a.name)) { const p = targetProblem(a.value, tag.tag === "img" || tag.tag === "source", rel, ""); if (p) add(tag.index, `${p} ('${show(a.value)}')`); }
    }
  }
  for (const s of findScheme(t, ["javascript", "vbscript"])) out.push({ line: s.line, says: `${rel} has '${s.what}'`, fix: "remove it" });
  return out;
}

// ---- yaml --------------------------------------------------------------------------------------------------------
const URL_IN_VALUE = /(?:\b[a-z][a-z0-9+.-]*:)?\/\/[^\s'"]+|\b(?:https?|ftp|wss?|file|javascript|vbscript|mailto|tel):(?=\S)|\bdata:[\w\/+.-]*[;,]|\bwww\.[\w-]+\.\w/i;
function leaves(v, path, out) {
  if (typeof v === "string") out.push([path, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => leaves(x, `${path}[${i}]`, out));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { out.push([`${path}.${k}`, k]); leaves(x, `${path}.${k}`, out); }
}
function yamlFindings(text, rel) {
  const out = [];
  text.split("\n").forEach((l, i) => { const m = l.match(URL_IN_VALUE); if (m) out.push({ line: i + 1, says: `${rel}:${i + 1} holds an address ('${show(l.slice(m.index, m.index + 50))}')`, fix: "a theme file names no addresses; remove it (describe the thing in words)" });
    if (/(^|[\s:\[,-])!!?[\w<]/.test(l.replace(/(["']).*?\1/g, "")) && !/^\s*#/.test(l)) out.push({ line: i + 1, says: `${rel}:${i + 1} uses a YAML tag ('${show(l.trim(), 40)}'), which can build objects`, fix: "write plain values" }); });
  return out;
}

// ---- the file walk -----------------------------------------------------------------------------------------------
function walk(root) {
  const out = [];
  const go = (dir, rel, depth) => {
    let names; try { names = readdirSync(dir); } catch { return; }
    for (const n of names.sort()) {
      if (out.length > MAX_ENTRIES) return;
      const abs = join(dir, n), r = rel ? `${rel}/${n}` : n;
      let st; try { st = lstatSync(abs); } catch { continue; }
      const e = { rel: r, abs, st, ext: extname(n).slice(1).toLowerCase(), dir: st.isDirectory(), link: st.isSymbolicLink() };
      out.push(e);
      if (e.dir && depth < 20) go(abs, r, depth + 1);
    }
  };
  go(root, "", 0);
  return out;
}
function head(abs, n = 16) { const fd = openSync(abs, "r"); try { const b = Buffer.alloc(n); const k = readSync(fd, b, 0, n, 0); return b.subarray(0, k); } finally { closeSync(fd); } }

// ---- the cases ---------------------------------------------------------------------------------------------------
export function cases(t, opts = {}) {
  const root = opts.root || t.root, out = [];
  const fail = (file, line, says, fix) => ({ file, line, says, fix });
  const entries = walk(root);
  const regular = entries.filter((e) => e.st.isFile());
  const cache = new Map();
  // the text of a file, or null when it cannot be scanned (too big, a NUL byte, unreadable): a file that cannot be
  // scanned FAILS its content cases (noText), it never passes them unseen
  const why = new Map();
  const read = (e) => { if (!cache.has(e.rel)) { let s = null; try {
    if (e.st.size > 2 * MAX_FILE) why.set(e.rel, `is ${(e.st.size / 1024).toFixed(0)} KB, over the ${MAX_FILE * 2 / 1024} KB the content scan reads, so its text was not checked`);
    else { const b = readFileSync(e.abs); if (b.includes(0)) why.set(e.rel, "holds a NUL byte, so its text cannot be checked (a text file never has one)"); else s = b.toString("utf8"); }
  } catch { why.set(e.rel, "could not be read"); } cache.set(e.rel, s); } return cache.get(e.rel); };
  const noText = (e) => fail(`${t.name}/${e.rel}`, 1, `${e.rel} ${why.get(e.rel) || "could not be scanned"}`, "shrink it or remove it; a theme file the scan cannot read is not accepted");
  // a drive that marks every file executable (a Windows-format disk) tells nothing; only a mixed theme can be judged
  const execBitMeaningful = !(regular.length >= 4 && regular.every((e) => e.st.mode & 0o111));
  const first = (list, rel) => {
    if (!list.length) return null;
    const f = list.slice().sort((a, b) => a.line - b.line)[0];
    const says = f.says.startsWith(`${rel}:`) ? f.says : f.says.startsWith(rel) ? `${rel}:${f.line}${f.says.slice(rel.length)}` : `${rel}:${f.line} ${f.says}`;
    return fail(`${t.name}/${rel}`, f.line, `${says}${list.length > 1 ? ` (and ${list.length - 1} more finding${list.length > 2 ? "s" : ""} in this file)` : ""}`, f.fix);
  };

  // the files
  if (entries.length > MAX_ENTRIES) out.push({ id: "security.too_many_files", about: `${t.name} has fewer than ${MAX_ENTRIES} files and folders`, check: () => fail(t.name, 1, `${t.name} has more than ${MAX_ENTRIES} files and folders`, "a theme is a few hundred files; remove the rest") });
  for (const e of entries) {
    out.push({ id: `security.file.${e.rel}`, about: `${e.rel} is a plain, allowed, honest file`, check: () => {
      const bad = (says, fix) => fail(`${t.name}/${e.rel}`, 1, `${e.rel} ${says}`, fix);
      const base = basename(e.rel);
      if (/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\u200b-\u200d\u2060\ufeff\\]/.test(e.rel)) return bad("has a hidden or control character in its name", "rename it with plain letters");
      if (e.link) return bad("is a symbolic link, which can point anywhere on the machine", "replace it with a real copy of the file, or remove it");
      if (base.startsWith(".")) return bad(`is a hidden ${e.dir ? "folder" : "file"}`, "remove it; a theme has no hidden files or folders");
      if (e.dir) return null;
      if (!e.st.isFile()) return bad("is not a plain file (a device, pipe or socket)", "remove it");
      if (!EXT.has(e.ext)) return bad(`is ${e.ext ? `a .${e.ext} file` : "a file with no extension"}; allowed kinds are ${[...EXT].join(", ")}`, "remove it, or turn it into one of the allowed kinds");
      if (e.ext === "ts" && !WHERE_TS.test(e.rel)) return bad("is TypeScript outside molecules/, organisms/, types/ and mockup/", "move it to its component folder or remove it");
      if (e.ext === "js" && !WHERE_JS.test(e.rel)) return bad("is JavaScript outside generated/ and mockup/", "a theme's JavaScript is built into generated/ from the TypeScript; remove this one");
      if (e.st.size > MAX_FILE) return bad(`is ${(e.st.size / 1024).toFixed(0)} KB, over the ${MAX_FILE / 1024} KB limit for one file`, "shrink it or split it");
      if (execBitMeaningful && e.st.mode & 0o111) return bad("is marked executable", "run chmod -x on it; a theme file is never run");
      let h; try { h = head(e.abs, 8192); } catch { return bad("cannot be read", "check the file"); }
      if (h.length >= 2 && h[0] === 0x23 && h[1] === 0x21) return bad("starts with #!, so it is a script the system could run", "remove the first line");
      const sig = h.toString("latin1");
      if (sig.startsWith("\x7fELF") || sig.startsWith("MZ") || sig.startsWith("\u0000asm") || sig.startsWith("PK\x03\x04") || sig.startsWith("\x1f\x8b") || /^(?:\xfe\xed\xfa[\xce\xcf]|[\xce\xcf]\xfa\xed\xfe|\xca\xfe\xba\xbe)/.test(sig)) return bad("has the header of a program or an archive", "remove it");
      if (MAGIC[e.ext] && !MAGIC[e.ext].every((b, i) => h[i] === b)) return bad(`is named .${e.ext} but its bytes are not a ${e.ext}`, "replace it with a real image or font, or remove it");
      if (e.ext === "webp" && !(sig.startsWith("RIFF") && sig.slice(8, 12) === "WEBP")) return bad("is named .webp but its bytes are not a webp", "replace it with a real image, or remove it");
      if (!BINARY.has(e.ext) && h.includes(0)) return bad(`is named .${e.ext} but holds binary data`, "remove it");
      return null;
    } });
  }
  out.push({ id: "security.size.theme", about: `${t.name} is under ${MAX_THEME / 1024 / 1024} MB in all`, check: () => {
    const total = regular.reduce((s, e) => s + e.st.size, 0);
    return total > MAX_THEME ? fail(t.name, 1, `${t.name} is ${(total / 1024 / 1024).toFixed(1)} MB in all, over the ${MAX_THEME / 1024 / 1024} MB limit`, "remove or shrink the largest files") : null;
  } });

  // the text of each file
  for (const e of regular) {
    if (!EXT.has(e.ext)) continue;
    const rel = e.rel, F = (name) => `security.${name}.${rel}`;
    if (!BINARY.has(e.ext)) out.push({ id: F("text"), about: `${rel} has no hidden characters and no obfuscation`, check: () => { const s = read(e); return s === null ? noText(e) : first(textFindings(s, rel, e.ext), rel); } });
    if (e.ext === "css") out.push({ id: F("css"), about: `${rel} has no outside address and no dangerous style`, check: () => { const s = read(e); return s === null ? noText(e) : first(cssFindings(s, rel), rel); } });
    if (e.ext === "svg") out.push({ id: F("svg"), about: `${rel} is a safe image`, check: () => { const s = read(e); return s === null ? noText(e) : first(svgFindings(s, rel), rel); } });
    if (e.ext === "html") out.push({ id: F("html"), about: `${rel} has no frame, plug-in, form, redirect or script address`, check: () => { const s = read(e); return s === null ? noText(e) : first(htmlFindings(s, rel), rel); } });
    if ((e.ext === "ts" || e.ext === "js") && CODE_DIRS.test(rel)) out.push({ id: F("code"), about: `${rel} makes no network call and runs no text`, check: () => { const s = read(e); return s === null ? noText(e) : first(codeFindings(s, rel), rel); } });
    if (e.ext === "yaml") out.push({ id: F("yaml"), about: `${rel} holds no address`, check: () => {
      const s = read(e); if (s === null) return noText(e);
      const found = yamlFindings(s, rel);
      if (rel === "theme.yaml") { const l = []; leaves(t.manifest, "", l); for (const [p, v] of l) { const m = v.match(URL_IN_VALUE); if (m && !found.length) found.push({ line: 1, says: `theme.yaml${p} holds an address ('${show(v, 50)}')`, fix: "a theme file names no addresses; remove it" }); } }
      return first(found, rel);
    } });
    if (e.ext === "md") out.push({ id: F("readme"), about: `${rel} links only to https: and to plain text`, check: () => { const s = read(e); return s === null ? noText(e) : first(readmeFindings(s, rel), rel); } });
  }

  // theme.yaml's keys
  for (const k of Object.keys(t.manifest || {})) out.push({ id: `security.manifest.key.${k}`, about: `theme.yaml's '${k}' is a known key`, check: () =>
    KNOWN_KEYS.includes(k) ? null : fail(`${t.name}/theme.yaml`, 1, `theme.yaml has the unknown key '${show(k, 40)}'`, `use only ${KNOWN_KEYS.join(", ")}; if the format really grew, add the key to KNOWN_KEYS in tests/suites/security.mjs in the same change`) });
  return out;
}
