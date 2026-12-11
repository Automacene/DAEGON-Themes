// No key material anywhere it could leak: every file git would publish, everything the build and the tests write
// (build/*/output/, tests/output/, tests/fixtures/), and the connection code itself. The builder signs in to the real
// DAEGON gateway as this account's operator (tools/connect/daegon_client.mjs); its key, certificate, signatures and
// session must never be printed, logged, saved or committed.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
export const name = "secrets";
export const once = true;   // about the repo, not a theme

// [what, pattern]: material that is never in a file
export const MATERIAL = [
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["an OpenSSH private key", /-----BEGIN OPENSSH PRIVATE KEY-----/],
  ["an SSH signature", /-----BEGIN SSH SIGNATURE-----/],
  ["an SSH certificate", /\bssh-(ed25519|rsa)-cert-v01@openssh\.com AAAA[0-9A-Za-z+/]{40,}/],
  ["an SSH public key blob", /\bssh-(ed25519|rsa) AAAA[0-9A-Za-z+/]{60,}/],
  ["a DAEGON session value", /X-Daegon-Session["']?\s*[:=]\s*["']?[0-9A-Za-z_\-.]{16,}/i],
  ["a session token", /"(session|token|sessionId)"\s*:\s*"[0-9A-Za-z_\-.]{24,}"/],
  ["a GitHub token", /\bgh[pousr]_[0-9A-Za-z]{30,}/],
];
// connection code: a console call that prints any of these names prints a secret
const SECRET_NAMES = /\b(session|sessionId|sessionToken|keyFile|privateKey|key|certificate|cert|signature|token|nonce|secret|password)\b/i;
// what may be printed of a secret: a count, its length, whether it exists, or the value after redact()/mask()
const HARMLESS = /\b(?:redact|mask|scrub|hide)\s*\([^()]*(?:\([^()]*\)[^()]*)*\)|\b[\w$.]+\s*\.\s*(?:length|size|count)\b|\btypeof\s+[\w$.]+|\bBoolean\s*\([^()]*\)|!!\s*[\w$.]+/g;
// every console.log/error/warn/info/debug call in the text: [{ line, text }] (the whole call, however many lines or brackets)
function consoleCalls(text) {
  const masked = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " ")).replace(/^(\s*)\/\/.*$/gm, (_, w) => w);
  const out = [];
  for (const m of masked.matchAll(/console\s*\.\s*(?:log|error|warn|info|debug|trace|dir|table)\s*\(/g)) {
    let depth = 1, q = null, i = m.index + m[0].length;
    for (; i < masked.length && depth; i++) {
      const ch = masked[i];
      if (q) { if (ch === "\\") i++; else if (ch === q) q = null; continue; }
      if (ch === '"' || ch === "'" || ch === "`") q = ch; else if (ch === "(") depth++; else if (ch === ")") depth--;
    }
    out.push({ line: masked.slice(0, m.index).split("\n").length, text: masked.slice(m.index, i) });
  }
  return out;
}
// the calls that print a secret: the names it may print are looked for in the arguments, not in the words of a message
// (a quoted string prints only its own words), and a count, a length or a redacted value is fine
export function printsSecret(text) {
  const hits = [];
  for (const c of consoleCalls(text)) {
    const code = c.text.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""')   // quoted words
      .replace(/`((?:[^`\\]|\\.)*)`/g, (_, body) => [...body.matchAll(/\$\{([^}]*)\}/g)].map((x) => `(${x[1]})`).join(" ")) // a template: only what is put into it
      .replace(HARMLESS, "0");
    const m = code.match(SECRET_NAMES);
    if (m) hits.push({ line: c.line, name: m[1], text: c.text.replace(/\s+/g, " ").trim() });
  }
  return hits;
}

function published(repo) {   // null when git cannot say (not a git checkout, no git): never an empty list that passes everything
  try { return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean); }
  catch { return null; }
}
function walk(dir, repo, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) { const f = join(dir, n), s = statSync(f); if (s.isDirectory()) walk(f, repo, out); else if (s.size < 4e6) out.push(relative(repo, f)); }
  return out;
}

export function cases(t) {
  const repo = t.repo;
  const outputs = ["build/survey/output", "build/blueprint/output", "build/check/output", "tests/output", "tests/fixtures"].flatMap((d) => walk(join(repo, d), repo));
  const pub = published(repo);
  const files = [...new Set([...(pub || []), ...outputs])].filter((f) => !/\.(png|woff2?|gif|jpe?g|webp)$/.test(f) && !f.startsWith("node_modules/"));
  const out = files.map((f) => ({ id: `secrets.file.${f}`, about: `${f} holds no key, signature or session`, check: () => {
    let text; try { text = readFileSync(join(repo, f), "utf8"); } catch { return null; }
    if (f === "tests/suites/secrets.mjs") return null;   // this file names the patterns
    for (const [what, re] of MATERIAL) { const m = re.exec(text); if (m) {
      const line = text.slice(0, m.index).split("\n").length;
      return { file: f, line, says: `${f} holds ${what}`, fix: "remove it now; if it was ever committed or pushed, treat that key as exposed and enrol a new one" };
    } }
    return null;
  } }));
  // git could not list what it would publish (no git, or not a checkout): the files git would publish are then NOT
  // scanned, so say so as a skip with its reason; the build and test outputs above are still scanned
  if (!pub) out.push({ id: "secrets.published", about: "no key in the files git would publish (skipped: git cannot list them here, so only the build and test outputs were scanned)", skip: true, check: () => null });
  // the rule that finds a print proves itself on known text: these must be caught, these must pass
  const MUST = ['console.log("x", JSON.stringify(a), session)', "console.error(session)", "console.log(`signed in ${token}`)", 'console.warn("k", { key })', "console.log(\n  a,\n  keyFile\n)", "console.info(JSON.stringify({ cert }))", 'console.debug("sig:" + signature)'];
  const MAY = ["console.log(redact(session))", 'console.log("sessions open:", session.length)', 'console.log("signed in")', "console.log(`${sessions.size} sessions`)", 'console.log("the key was refused")', "// console.log(session)", "console.log(typeof token)", "console.log(mask(a(b), token))"];
  for (const x of MUST) out.push({ id: `secrets.prints.catches.${x}`, about: `the print rule catches ${x.replace(/\s+/g, " ")}`, check: () =>
    printsSecret(x).length ? null : { file: "tests/suites/secrets.mjs", line: 1, says: `the print rule did NOT catch: ${x.replace(/\s+/g, " ")}`, fix: "tighten printsSecret() in tests/suites/secrets.mjs" } });
  for (const x of MAY) out.push({ id: `secrets.prints.allows.${x}`, about: `the print rule allows ${x.replace(/\s+/g, " ")}`, check: () =>
    printsSecret(x).length ? { file: "tests/suites/secrets.mjs", line: 1, says: `the print rule flags harmless text: ${x.replace(/\s+/g, " ")}`, fix: "loosen printsSecret() in tests/suites/secrets.mjs: it must not fire on this" } : null });
  for (const f of walk(join(repo, "tools", "connect"), repo).filter((x) => /\.(mjs|js)$/.test(x)))
    out.push({ id: `secrets.prints.${f}`, about: `${f} never prints a key, signature or session`, check: () => {
      const hit = printsSecret(readFileSync(join(repo, f), "utf8"))[0];
      return !hit ? null : { file: f, line: hit.line, says: `${f}:${hit.line} prints a value named like a secret (${hit.name}): ${hit.text.slice(0, 100)}`, fix: "print what happened (signed in, refused and why), never the value" };
    } });
  return out;
}
