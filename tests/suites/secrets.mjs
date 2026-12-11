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
// connection code: a console line that names any of these prints a secret
const PRINTS = /console\.(log|error|warn|info|debug)\([^)]*\b(session|keyFile|key|certificate|cert|signature|token|nonce)\b/i;

function published(repo) {
  try { return execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").filter(Boolean); }
  catch { return []; }
}
function walk(dir, repo, out = []) {
  if (!existsSync(dir)) return out;
  for (const n of readdirSync(dir)) { const f = join(dir, n), s = statSync(f); if (s.isDirectory()) walk(f, repo, out); else if (s.size < 4e6) out.push(relative(repo, f)); }
  return out;
}

export function cases(t) {
  const repo = t.repo;
  const outputs = ["build/survey/output", "build/blueprint/output", "build/check/output", "tests/output", "tests/fixtures"].flatMap((d) => walk(join(repo, d), repo));
  const files = [...new Set([...published(repo), ...outputs])].filter((f) => !/\.(png|woff2?|gif|jpe?g|webp)$/.test(f) && !f.startsWith("node_modules/"));
  const out = files.map((f) => ({ id: `secrets.file.${f}`, about: `${f} holds no key, signature or session`, check: () => {
    let text; try { text = readFileSync(join(repo, f), "utf8"); } catch { return null; }
    if (f === "tests/suites/secrets.mjs") return null;   // this file names the patterns
    for (const [what, re] of MATERIAL) { const m = re.exec(text); if (m) {
      const line = text.slice(0, m.index).split("\n").length;
      return { file: f, line, says: `${f} holds ${what}`, fix: "remove it now; if it was ever committed or pushed, treat that key as exposed and enrol a new one" };
    } }
    return null;
  } }));
  for (const f of walk(join(repo, "tools", "connect"), repo).filter((x) => /\.(mjs|js)$/.test(x)))
    out.push({ id: `secrets.prints.${f}`, about: `${f} never prints a key, signature or session`, check: () => {
      const lines = readFileSync(join(repo, f), "utf8").split("\n");
      const i = lines.findIndex((l) => PRINTS.test(l) && !/^\s*\/\//.test(l));
      return i < 0 ? null : { file: f, line: i + 1, says: `${f}:${i + 1} prints a value named like a secret: ${lines[i].trim().slice(0, 100)}`, fix: "print what happened (signed in, refused and why), never the value" };
    } });
  return out;
}
