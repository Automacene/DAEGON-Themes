// The connection component: chooses, by itself, what the builder's live data comes from, so a designer never sets
// anything up (2026-12-10: "the only thing they should have to worry about is designing"). Raw Node.
// In order, the first that works:
//   1. daegon  the real DAEGON gateway answers (/run/daegon/service.json or 127.0.0.1:47820, GET /challenge, which
//              only hands out a nonce) and this account has an enrolled DAEGON operator (~/.config/daegon/operator +
//              operator-cert.pub, from `daegon keys enrol`): daegon_client.mjs signs in with it, as DAEGON intends.
//   2. mock    the mock gateway (tools/mock_gateway/mock_gateway.py) is started on 127.0.0.1:8790, or used if
//              it already runs: made-up data on the same paths.
//   3. none    no live data; the builder says so and draws sample rows.
// The address and the operator key are found by find_daegon.mjs (the installed gateway, DAEGON's operator files).
// Overrides, only for agents and tests: DAEGON_CONNECT=daegon|mock|none, DAEGON_GATEWAY=<address>, DAEGON_MOCK_PORT, and
// operator_key / gateway in tools/local/paths.yaml (git ignores it).
// connect() answers {kind, label, tree(method, path, body)}; the preview server serves it at /tree/<path>.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeClient } from "./daegon_client.mjs";
import { findDaegon } from "./find_daegon.mjs";

const TOOLS = dirname(dirname(fileURLToPath(import.meta.url)));
const MOCK_PORT = Number(process.env.DAEGON_MOCK_PORT) || 8790;   // the tests give their own mock its own port

const answers = async (url, ms = 1500) => {
  try { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); return r.ok ? r : null; } catch { return null; }
};

async function daegon(found) {
  const address = found.gateway.path, keyFile = found.key.path;
  if (!keyFile || !existsSync(keyFile)) return null;
  if (!(await answers(address + "/challenge"))) return null;
  const client = makeClient({ address, keyFile });
  return { kind: "daegon", label: `DAEGON gateway ${address.replace(/^https?:\/\//, "")}`, tree: client.tree, client };
}

async function mock() {
  const base = `http://127.0.0.1:${MOCK_PORT}`;
  if (!(await answers(base + "/tree"))) {
    const script = join(TOOLS, "mock_gateway", "mock_gateway.py");
    const child = spawn("python3", ["-I", script, String(MOCK_PORT)], { stdio: "ignore", detached: false });
    child.on("error", () => {});
    process.on("exit", () => child.kill());
    for (let i = 0; i < 20 && !(await answers(base + "/tree", 500)); i++) await new Promise((r) => setTimeout(r, 250));
    if (!(await answers(base + "/tree"))) return null;
  }
  const tree = async (method, path, body) => {
    const r = await fetch(`${base}/tree/${path}`, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || String(r.status)), { status: r.status });
    return data;
  };
  return { kind: "mock", label: `mock gateway 127.0.0.1:${MOCK_PORT}`, tree };
}

export async function connect() {
  const want = process.env.DAEGON_CONNECT;
  if (!want || want === "daegon") { const c = await daegon(findDaegon()); if (c) return c; }
  if (!want || want === "mock") { const c = await mock(); if (c) return c; }
  return { kind: "none", label: "not connected", tree: async () => { throw Object.assign(new Error("not connected"), { status: 503 }); } };
}
