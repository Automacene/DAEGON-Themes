// Stand-alone bridge: the same connection the preview server makes by itself (auto.mjs), on its own port, for an app
// that is not served by the preview server (a Tauri window loading built files, another tool). A web page cannot
// sign in to the gateway itself (no other origin is allowed, and signing needs the key file), so this signs in and
// passes /tree/<path> through on the same paths the mock answers.
//   node AGENT_TOOLS/connect/bridge.mjs [port]      default 8791, on 127.0.0.1 only
// A designer never runs this: `npm run preview` connects by itself.
import { createServer } from "node:http";
import { connect } from "./auto.mjs";
import { makeTreeHandler } from "./tree_handler.mjs";

const PORT = Number(process.argv[2] || 8791);
const connection = await connect();
const handle = makeTreeHandler(connection);
createServer((req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (path === "/tree" || path.startsWith("/tree/")) return handle(req, res, path);
  res.writeHead(404, { "Content-Type": "application/json" }); res.end(JSON.stringify({ error: `no such path ${path}` }));
}).listen(PORT, "127.0.0.1", () => console.log(`bridge on http://127.0.0.1:${PORT}/tree: ${connection.label}`));
