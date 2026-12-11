// The DAEGON connection: how a built app talks to the real gateway, the way DAEGON intends a person or program to
// (read from DAEGON Control's own code, 2026-12-10: crates/keys/src/lib.rs operator_files, operator_credentials,
// Challenge::message, check_sign_in; crates/gateway/src/access.rs; controller/src/session.rs sign_in).
//   1. Address: /run/daegon/service.json {listen} written by the installed gateway, else 127.0.0.1:47820. Plain HTTP
//      with JSON, on loopback only.
//   2. Credentials: this account's DAEGON operator, as DAEGON's own operator_credentials finds them: the certificate
//      DAEGON_OPERATOR_CERT, else ~/.config/daegon/operator-cert.pub (made by the admin with `daegon keys enrol`), and
//      its key DAEGON_OPERATOR_KEY, else ~/.config/daegon/operator (made by `daegon keys operator-new`, owner-only).
//      DAEGON_OPERATOR_DIR moves both, as in DAEGON. Nothing else is used: no DAEGON Control installation key, no key
//      on the stick. With no enrolled operator the connection says so (DC_E1) and the builder falls back to the mock.
//   3. Sign in: GET /challenge -> {machine, nonce, issued}; sign "daegon gateway sign-in\nmachine <m>\nnonce <n>\n
//      issued <i>\n" with OpenSSH's own `ssh-keygen -Y sign -n daegon-gateway` (which keeps all of OpenSSH's checks
//      on the key file); POST /sign-in {nonce, certificate, signature} -> {session, operator}.
//   4. Calls: every request carries the header X-Daegon-Session. A read is GET /tree/<path> and answers its document;
//      an action is POST|PUT|PATCH|DELETE /tree/<path>?wait=true and answers {id, ok, result, error}. A failure is
//      {"error": reason} (or problem+json with `detail`). An ended session is signed in again once.
// The private key is read only by ssh-keygen; nothing here prints, logs, copies or moves it.
// Errors: DC_E1 no enrolled operator, DC_E2 the gateway does not answer, DC_E3 sign-in refused, DC_E4 the call failed.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// this account's operator files, where DAEGON keeps them (crates/keys operator_files)
export function operatorFiles() {
  const folder = process.env.DAEGON_OPERATOR_DIR || join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "daegon");
  return { key: process.env.DAEGON_OPERATOR_KEY || join(folder, "operator"),
    certificate: process.env.DAEGON_OPERATOR_CERT || join(folder, "operator-cert.pub") };
}
// the operator key, when this account has an enrolled operator (key and certificate both there); else null
export function findKey() {
  const f = operatorFiles();
  return existsSync(f.key) && existsSync(f.certificate) ? f.key : null;
}
export const DEFAULT_KEY = operatorFiles().key;

const SERVICE_JSON = "/run/daegon/service.json";
export function gatewayAddress() {
  try {
    const listen = JSON.parse(readFileSync(SERVICE_JSON, "utf8")).listen;
    if (listen) return "http://" + listen.replace(/^https?:\/\//, "");
  } catch { /* not installed as a service here: the usual address */ }
  return "http://127.0.0.1:47820";
}

export const challengeText = (c) => `daegon gateway sign-in\nmachine ${c.machine}\nnonce ${c.nonce}\nissued ${c.issued}\n`;

// an OpenSSH signature (PEM) over the text, by the key file, in the gateway's sign-in namespace
export function sign(text, keyFile) {
  const r = spawnSync("ssh-keygen", ["-Y", "sign", "-q", "-f", keyFile, "-n", "daegon-gateway"], { input: text, encoding: "utf8" });
  if (r.status !== 0 || !r.stdout.includes("BEGIN SSH SIGNATURE")) throw new Error(`DC_E3 could not sign with the operator key: ${(r.stderr || "").trim().split("\n")[0]}`);
  return r.stdout;
}

export function makeClient({ address = gatewayAddress(), keyFile = findKey() || DEFAULT_KEY, certificateFile = operatorFiles().certificate } = {}) {
  let session = null, operator = null;

  async function http(method, path, body, withSession = true) {
    let r;
    try {
      r = await fetch(address + path, { method, headers: { ...(body ? { "Content-Type": "application/json" } : {}),
        ...(withSession && session ? { "X-Daegon-Session": session } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch (e) { throw new Error(`DC_E2 the gateway at ${address} does not answer (${e.cause?.code || e.message})`); }
    const text = await r.text();
    let data; try { data = text ? JSON.parse(text) : {}; } catch { data = { detail: text }; }
    return { status: r.status, data };
  }

  async function signIn() {
    if (!existsSync(keyFile) || !existsSync(certificateFile))
      throw new Error("DC_E1 this account has no enrolled DAEGON operator: `daegon keys operator-new`, then the admin runs `daegon keys enrol`");
    const ch = await http("GET", "/challenge", null, false);
    if (ch.status !== 200) throw new Error(`DC_E3 no challenge: ${ch.data.error || ch.data.detail || ch.status}`);
    const certificate = readFileSync(certificateFile, "utf8").trim();
    const signed = await http("POST", "/sign-in", { nonce: ch.data.nonce, certificate, signature: sign(challengeText(ch.data), keyFile) }, false);
    if (signed.status !== 200 || !signed.data.session) throw new Error(`DC_E3 sign-in refused: ${signed.data.error || signed.data.detail || signed.status}`);
    session = signed.data.session; operator = signed.data.operator;
    return operator;
  }

  // one tree call; signs in first, and once more when the gateway says the session ended
  async function tree(method, path, body) {
    if (!session) await signIn();
    const url = "/tree/" + path.replace(/^\/+/, "") + (method === "GET" ? "" : (path.includes("?") ? "&" : "?") + "wait=true");
    let r = await http(method, url, method === "GET" ? null : body || {});
    if (r.status === 401) { session = null; await signIn(); r = await http(method, url, method === "GET" ? null : body || {}); }
    if (r.status >= 400) throw Object.assign(new Error(`DC_E4 ${r.data.error || r.data.detail || r.data.title || r.status}`), { status: r.status, problem: r.data });
    if (method !== "GET" && r.data && r.data.ok === false) throw Object.assign(new Error(`DC_E4 ${r.data.error || "it failed"}`), { status: 422, problem: r.data });
    return r.data;
  }

  return { address, signIn, tree, get operator() { return operator; }, get signedIn() { return Boolean(session); } };
}
