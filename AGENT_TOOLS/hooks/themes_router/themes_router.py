#!/usr/bin/env python3
"""DAEGON Themes router: the master control's hooks (The designer, 2026-12-10: one master control skill directs everything;
hooks fire at the right moments and point to only what that moment needs).

Reads the routes from the master control skill (~/.claude/skills/daegon-themes/reference/routes.yaml), so the skill's
table and these hooks can never disagree. Three commands, all read only on the designer's files (state goes in
~/.cache/themes_router/):
  prompt  UserPromptSubmit. In the repo, or when the message uses the work's words: one line naming the master and the
          routes this message calls (by its words), with what to read for each.
  post    PostToolUse on Write|Edit|MultiEdit. A file of the repo was edited: the route its path calls, with what to
          read and what to run after, once per route per session; and after every edit to a theme, the build or the
          tests, the quick tests (tests/run.mjs --quick, under a second): any failure goes straight to the agent with
          its file, line and fix, and "pass again" once it is fixed.
  stop    Stop. Theme or tool files changed after Check last ran in this session: stops the turn once, asking for
          `npm run check`. The same finding never stops a turn twice.
Errors print TR_E<code> to stderr and never block (a broken router must not stop work).
"""
import json
import re
import sys
from pathlib import Path

ROUTES = Path.home() / ".claude" / "skills" / "daegon-themes" / "reference" / "routes.yaml"
STATE = Path.home() / ".cache" / "themes_router"
MASTER_WORDS = r"daegon.?themes?|themes?|theming|blueprint|plug ?list|survey|builder|mock.?ups?|atoms?|molecules?|organisms?"


def load():
    import yaml   # PyYAML, with the system's Python
    return yaml.safe_load(ROUTES.read_text())


def where(route):
    out = []
    for r in route.get("read", []):
        out.append(r if r.startswith("skill ") else f"reference/{r}")
    return ", ".join(out)


def state(session):
    STATE.mkdir(parents=True, exist_ok=True)
    f = STATE / f"{session or 'none'}.json"
    try:
        return f, json.loads(f.read_text())
    except (OSError, ValueError):
        return f, {}


def in_repo(path, repo):
    return path == repo or path.startswith(repo + "/")


def prompt(cfg, data):
    text, cwd = data.get("prompt") or "", str(Path(data.get("cwd") or ".").resolve())
    repo = str(Path(cfg["repo"]).resolve())
    if not (in_repo(cwd, repo) or re.search(r"\b(" + MASTER_WORDS + r")\b", text, re.I)):
        return
    hits = [r for r in cfg["routes"] if r.get("words") and re.search(r"\b(" + "|".join(r["words"]) + r")\b", text, re.I)]
    line = "MASTER CONTROL (daegon-themes): skill daegon-themes routes this work; read only what the moment needs."
    if hits:
        line += " This message: " + "; ".join(f"{r['id']} -> {where(r)}" for r in hits[:4]) + "."
    line += " Anything new goes in the file its route names + a dated line in reference/log.md, this turn."
    print(line)


def post(cfg, data):
    fp = (data.get("tool_input") or {}).get("file_path") or ""
    repo = str(Path(cfg["repo"]).resolve())
    full = str(Path(fp).resolve()) if fp else ""
    if not in_repo(full, repo):
        return
    rel = full[len(repo) + 1:]
    route = next((r for r in cfg["routes"] if any(re.search(p, rel) for p in r.get("paths", []))), None)
    f, st = state(data.get("session_id"))
    parts = []
    if route and route["id"] not in set(st.get("routes", [])):   # the route's reading, once per session
        st["routes"] = sorted(set(st.get("routes", [])) | {route["id"]})
        msg = f"MASTER CONTROL route {route['id']} ({rel}): read {where(route)}."
        if route.get("then"):
            msg += f" When done: {route['then']}."
        parts.append(msg)
    # the quick tests after every edit to a theme or the build, so a broken rule is seen the moment it is written
    if re.match(r"^(daegon_[a-z0-9_]+|build|tests)/", rel):
        tests = quick_tests(repo, rel)
        if tests is not None:
            failed, problems = tests
            if failed:
                place = lambda p: "" if str(p.get('says', '')).startswith(str(p.get('file'))) else f"{p.get('file')}:{p.get('line')} "
                lines = [f"- {place(p)}{p.get('says')}. Fix: {p.get('fix')}" for p in problems[:5]]
                parts.append(f"TESTS: {failed} failing after this edit (npm run test:quick):\n" + "\n".join(lines))
            elif st.get("tests_failed"):
                parts.append("TESTS: all quick tests pass again.")
            st["tests_failed"] = failed
    f.write_text(json.dumps(st))
    if parts:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PostToolUse", "additionalContext": "\n".join(parts)}}))


def quick_tests(repo, rel):
    """(failed, problems) from `node tests/run.mjs --quick --json` (one theme when the edit is in one), else None."""
    import subprocess
    cmd = ["node", str(Path(repo) / "tests" / "run.mjs"), "--quick", "--json"]
    m = re.match(r"^(daegon_[a-z0-9_]+)/", rel)
    if m:
        cmd += ["--theme", m.group(1)]
    try:
        r = subprocess.run(cmd, cwd=repo, capture_output=True, text=True, timeout=20)
        out = json.loads(r.stdout.strip().splitlines()[-1])
        return out.get("failed", 0), out.get("problems", [])
    except Exception as e:  # noqa: BLE001 - the router never blocks work
        print(f"TR_E4 quick tests could not run: {e}", file=sys.stderr)
        return None


def events(transcript):
    """(kind, value) in order: ('write', path) for Write/Edit/MultiEdit, ('bash', command) for Bash."""
    seq = []
    try:
        for raw in open(transcript, encoding="utf-8", errors="replace"):
            try:
                msg = json.loads(raw).get("message", {})
            except ValueError:
                continue
            content = msg.get("content") if isinstance(msg, dict) else None
            for c in content if isinstance(content, list) else []:
                if not (isinstance(c, dict) and c.get("type") == "tool_use"):
                    continue
                inp = c.get("input") or {}
                if c.get("name") in ("Write", "Edit", "MultiEdit") and inp.get("file_path"):
                    seq.append(("write", str(Path(inp["file_path"]).resolve())))
                elif c.get("name") == "Bash" and inp.get("command"):
                    seq.append(("bash", inp["command"]))
    except OSError:
        pass
    return seq


def stop(cfg, data):
    if data.get("stop_hook_active"):
        return
    repo, rule = str(Path(cfg["repo"]).resolve()), cfg.get("check_after", {})
    seq = events(data.get("transcript_path", ""))
    last_edit = max((i for i, (k, v) in enumerate(seq) if k == "write" and in_repo(v, repo)
                     and any(re.search(p, v[len(repo) + 1:]) for p in rule.get("paths", []))), default=-1)
    last_check = max((i for i, (k, v) in enumerate(seq) if k == "bash"
                      and any(re.search(p, v) for p in rule.get("ran", []))), default=-1)
    if last_edit < 0 or last_check > last_edit:
        return
    f, st = state(data.get("session_id"))
    if st.get("stopped_at") == last_edit:
        return
    st["stopped_at"] = last_edit
    f.write_text(json.dumps(st))
    print(json.dumps({"decision": "block", "reason": "MASTER CONTROL (daegon-themes): theme or tool files changed after "
                      "Check last ran. Run `npm run check` (or `npm run all`) from the repo and report its result before ending the turn."}))


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        cfg = load()
        data = json.load(sys.stdin)
    except Exception as e:  # noqa: BLE001 - the router never blocks work
        print(f"TR_E1 could not start: {e}", file=sys.stderr)
        return 0
    fn = {"prompt": prompt, "post": post, "stop": stop}.get(cmd)
    if not fn:
        print(f"TR_E2 unknown command '{cmd}' (prompt | post | stop)", file=sys.stderr)
        return 0
    try:
        fn(cfg, data)
    except Exception as e:  # noqa: BLE001
        print(f"TR_E3 {cmd} failed: {e}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
