// Answer /tree/<path> requests from a connection (auto.mjs), for the preview server and the stand-alone bridge.
// GET /tree           which connection is in use: {connected, kind, label}
// <METHOD> /tree/<p>  passed to the connection: a read answers its document, an action its outcome with `result`
// A failure answers {"error": ...} with its status. Requests come only from this machine (the servers bind 127.0.0.1).
export function makeTreeHandler(connection) {
  return async function handle(req, res, path) {
    const send = (code, data) => {
      res.writeHead(code, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE", "Access-Control-Allow-Headers": "Content-Type" });
      res.end(code === 204 ? undefined : JSON.stringify(data));
    };
    if (req.method === "OPTIONS") return send(204);
    if (path === "/tree" || path === "/tree/")
      return send(200, { connected: connection.kind !== "none", kind: connection.kind, label: connection.label, mock: connection.kind === "mock" });
    let body = null;
    if (req.method !== "GET") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      try { body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}; } catch { return send(400, { error: "body is not JSON" }); }
    }
    try {
      const data = await connection.tree(req.method, decodeURIComponent(path.slice("/tree/".length)), body);
      // an action's outcome as the gateway gave it: a word, or a record or list the builder shows in its detail panel
      send(200, req.method === "GET" ? data : { ...data, result: data.result ?? "done" });
    } catch (e) {
      send(e.status || 502, { error: e.message });
    }
  };
}
