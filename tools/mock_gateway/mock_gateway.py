#!/usr/bin/env python3
"""Mock gateway: answers like the DAEGON gateway's tree of things, with made-up data, so the builder shows real-looking
lists, states and picks, and actions change something, without the real DAEGON running (The designer, 2026-12-10).

  python3 -I tools/mock_gateway/mock_gateway.py [port]      default 8790, on 127.0.0.1 only
  then open the builder with ?gateway=http://127.0.0.1:8790

Which paths exist comes from the same command catalog Survey reads (~/.cache/daegon/commands/<hash>.json, newest),
so the mock has exactly the real gateway's paths: GET /tree/services, GET /tree/services/notes_core,
POST /tree/services/notes_core:stop. Nothing here is DAEGON-specific except the starting data:
  seed.yaml        machines, networks, secrets and the rest (made up)
  services         one per real spec file (daegon_services/specs/*.py), shaped like `daegon status --json`
  workflows        one per real workflow file (*.daegon)
  any other word   three made-up items, so a new backend's paths answer too
Actions change the mock's state while it runs: stop sets a service to exited, restart to listening, remove deletes the
item, add creates one, set changes fields. Nothing is saved; a restart of the mock starts from the seed again.
Errors answer as JSON {"error": ...}: MG_E1 no such path (404), MG_E2 no such item (404), MG_E3 body not JSON (400).
No sign-in and no real command is ever run: it serves 127.0.0.1 only.
"""
import json
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import yaml

HERE = Path(__file__).resolve().parent
CACHE = Path.home() / ".cache" / "daegon" / "commands"


def local_paths():
    """This machine's spec and workflow folders, found by connect/find_daegon.mjs (what DAEGON's running containers
    mount, DAEGON's install folders; DAEGON_SPECS / DAEGON_WORKFLOWS or tools/local/paths.yaml override it).
    Missing ones give no services or workflows, not an error."""
    import json, subprocess
    try:
        r = subprocess.run(["node", str(HERE.parent / "connect" / "find_daegon.mjs"), "--json"],
                           capture_output=True, text=True, timeout=30)
        found = json.loads(r.stdout) if r.returncode == 0 else {}
    except (OSError, ValueError, subprocess.SubprocessError):
        found = {}
    return Path(found.get("specs") or "/nonexistent"), Path(found.get("workflows") or "/nonexistent")


SPECS, WORKFLOWS = local_paths()
KEYS = ("service", "name", "id", "pick", "file", "version", "container")   # the field that names an item, first one found


def singular(w):
    return w[:-1] if w.endswith("s") and not w.endswith("ss") else w


def load_routes():
    """Every (method, tree path, command, kind) the real gateway has, from the newest cached catalog."""
    files = sorted(CACHE.glob("*.json"), key=lambda p: p.stat().st_mtime)
    if not files:
        sys.exit(f"MG_E0 no command catalog in {CACHE}: run any daegon read command once to cache it")
    doc = json.loads(files[-1].read_text())
    routes = []
    for item in doc.get("paths", {}).values():
        for method, op in item.items():
            if isinstance(op, dict) and op.get("x-daegon-tree"):
                routes.append({"method": method.upper(), "path": op["x-daegon-tree"], "command": op.get("x-daegon-command"),
                               "kind": op.get("x-daegon-kind")})
    return routes


def pattern(path):
    """services/{service}:stop -> a regex with one group per param; {x*} takes the rest of the path, * any one word."""
    path, _, verb = path.partition(":")
    parts = []
    for seg in path.split("/"):
        if seg.startswith("{") and seg.endswith("*}"):
            parts.append(r"(.+)")
        elif seg.startswith("{"):
            parts.append(r"([^/]+)")
        elif seg == "*":
            parts.append(r"[^/]+")
        else:
            parts.append(re.escape(seg))
    return re.compile("^" + "/".join(parts) + (re.escape(":" + verb) if verb else "") + "$")


def seed():
    data = yaml.safe_load((HERE / "seed.yaml").read_text())
    states = ["listening"] * 8 + ["starting", "exited"]
    names = sorted(p.stem for p in SPECS.glob("*.py")) if SPECS.is_dir() else []
    core = data.pop("core_services", [])
    data["services"] = [{
        "service": n, "container": n, "host": "xxxxxxxxxxxx", "layer": "ours", "core": core, "state": state,
        "lastSeenSeconds": (i * 7) % 60, "startedAt": "2026-12-10T09:41:00Z", "topics": [f"{n}.request", f"{n}.reply"],
        "schemas": [f"{n}_request"], "skills": [], "inflight": [], "parked": 0, "machine": "xxxxxxxxxxxxxxxx", "machineName": "machine-a",
        "machineMismatch": False, "machineReported": "xxxxxxxxxxxxxxxx", "machineObserved": None,
    } for i, (n, core, state) in enumerate([(c, True, "listening") for c in core] + [(n, False, states[i % len(states)]) for i, n in enumerate(names) if n not in core])]
    wfs = sorted(p.stem for p in WORKFLOWS.glob("*.daegon")) if WORKFLOWS.is_dir() else []
    data["workflows"] = [{"name": n, "file": f"workflows/added/{n}.daegon", "added": True} for n in wfs]
    return data


class Mock:
    def __init__(self):
        self.routes = [dict(r, rx=pattern(r["path"])) for r in load_routes()]
        self.data = seed()
        self.reads = self.data.pop("reads", {})
        self.details = self.data.pop("details", {})
        self.log_lines = self.data.pop("log_lines", ["listening"])
        for word in {r["path"].split("/")[0].split(":")[0] for r in self.routes}:
            if word not in self.data and word not in self.reads and word not in self.details:
                self.data[word] = [{"name": f"{singular(word)}-{i}", "state": "ok"} for i in (1, 2, 3)]

    def route(self, method, path):
        """The route this request is, preferring fixed words over params (machines/self over machines/{id})."""
        hits = [(r, m) for r in self.routes if r["method"] == method and (m := r["rx"].match(path))]
        hits.sort(key=lambda h: (h[0]["path"].count("{") + h[0]["path"].count("*"), -len(h[0]["path"])))
        return hits[0] if hits else (None, None)

    @staticmethod
    def key_of(rec):
        return next((rec[k] for k in KEYS if isinstance(rec, dict) and k in rec), None)

    def find(self, word, value):
        """The item whose naming key, or its id, is `value` (machines/<id> finds by id though a machine is named by name)."""
        items = self.data.get(word)
        if isinstance(items, list):
            return next((r for r in items if isinstance(r, dict) and value in {str(r.get(k)) for k in KEYS}), None)
        return None

    def read_fixed(self, key):
        """A path the seed answers as written (`reads`); a string value says "answer as that other path"."""
        v = self.reads[key]
        return (self.read_fixed(v) if v in self.reads else self.data[v]) if isinstance(v, str) else v

    def read(self, route, values, path):
        word = path.split("/")[0]
        segs = route["path"].split("/")
        fixed = "/".join(segs)
        if fixed in self.reads:
            return 200, self.read_fixed(fixed)
        if len(segs) == 1:
            return 200, self.data.get(word, [])
        if segs[1].startswith("{") and values:
            item = self.find(word, values[0])
            if len(segs) == 2 and word in self.details:
                return 200, dict(self.details[word], **{k: values[0] for k in ("image",) if k in self.details[word]})
            if len(segs) == 3 and segs[2] == "calls":
                return 200, []   # the calls of one workflow: none have run
            if word in ONE_AS_LIST and (len(segs) == 2 or segs[2] == "status"):
                # the real gateway answers services/<name> and services/<name>/status with a LIST holding the record,
                # and [] when there is no such service (not an error): the builder reads it with oneRecord
                return 200, [item] if item else []
            if item is None:
                return 404, {"error": f"MG_E2 no {singular(word)} {values[0]}"}
            if len(segs) == 2:
                return 200, item
            what = segs[2]
            if what == "logs":
                return 200, [{"event": "log", "id": 100 + i, "ts": f"2026-12-10T09:4{i}:0{i}.000Z", "level": "INFO", "service": values[0],
                              "message": line, "correlationId": None} for i, line in enumerate(self.log_lines)]
            if what == "settings":
                return 200, {}
            if what == "errors":
                return 200, [e for e in self.data.get("errors", []) if e.get("source") == values[0]]
            return 200, item
        # a fixed part: machines/self/network, registry/services, functions/available ...
        return 200, {"of": "/".join(segs), "state": "ok", "items": self.data.get(segs[-1], [])}

    def act(self, route, values, path, body):
        word = path.split("/")[0]
        verb = route["path"].partition(":")[2] or {"POST": "add", "PUT": "set", "PATCH": "change", "DELETE": "remove"}[route["method"]]
        items = self.data.get(word)
        item = self.find(word, values[0]) if values else None
        result = f"{verb} done"
        if verb == "stop" and item:
            item["state"], result = "exited", f"{values[0]} stopped"
        elif verb == "restart" and item:
            item["state"], result = "listening", f"{values[0]} restarted"
        elif verb == "remove" and item and isinstance(items, list):
            items.remove(item)
            result = f"{values[0]} removed"
        elif verb == "add" and isinstance(items, list) and not values:
            name = next((v for v in body.values() if isinstance(v, str) and v), f"{singular(word)}-{len(items) + 1}")
            items.append({"name": name, "state": "new", **{k: v for k, v in body.items() if not isinstance(v, (dict, list))}})
            result = f"{singular(word)} {name} added"
        elif verb == "set" and item:
            item.update({k: v for k, v in body.items() if not isinstance(v, (dict, list))})
            result = f"{values[0]} changed"
        elif values and item is None and route["path"].count("{") and word in self.data and isinstance(items, list) \
                and route["path"].split("/")[1].startswith("{") and "[]" not in route["path"]:
            return 404, {"error": f"MG_E2 no {singular(word)} {values[0]}"}
        return 200, {"ok": True, "command": f"daegon {str(route['command']).replace('.', ' ')}", "path": path,
                     "fields": body, "result": result}


ONE_AS_LIST = {"services"}   # words whose item reads answer [record] (or [] with no such item) on the real gateway
MOCK = None


class Handler(BaseHTTPRequestHandler):
    def send(self, code, data):
        body = json.dumps(data, ensure_ascii=False, default=str).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def handle_any(self):
        path = self.path.split("?", 1)[0]
        if path in ("/", "/tree", "/tree/"):
            return self.send(200, {"mock": True, "kinds": sorted(MOCK.data)})
        if not path.startswith("/tree/"):
            return self.send(404, {"error": f"MG_E1 no such path {path}"})
        tree_path = path[len("/tree/"):]
        body = {}
        if self.command != "GET":
            raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))
            try:
                body = json.loads(raw) if raw.strip() else {}
            except ValueError:
                return self.send(400, {"error": "MG_E3 body is not JSON"})
        route, m = MOCK.route(self.command, tree_path)
        if not route:
            return self.send(404, {"error": f"MG_E1 no such path {self.command} /tree/{tree_path}"})
        values = list(m.groups())
        code, data = MOCK.read(route, values, tree_path) if self.command == "GET" else MOCK.act(route, values, tree_path, body)
        self.send(code, data)

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = handle_any

    def log_message(self, fmt, *args):
        sys.stdout.write("%s %s\n" % (self.command, fmt % args))
        sys.stdout.flush()


def main():
    global MOCK
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
    MOCK = Mock()
    n = sum(len(v) if isinstance(v, list) else 1 for v in MOCK.data.values())
    with ThreadingHTTPServer(("127.0.0.1", port), Handler) as httpd:
        print(f"mock gateway on http://127.0.0.1:{port}/tree : {len(MOCK.routes)} paths from the catalog, {n} made-up items", flush=True)
        httpd.serve_forever()


if __name__ == "__main__":
    main()
