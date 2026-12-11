#!/usr/bin/env python3
"""Skill keeper (The designer, 2026-12-10: "when something happens that wasnt in the skill, add it so nothing is lost", and
"ensure the skills are always well organized in hierarchy and length of code", same for the DAEGON-Themes repo).

Three commands, all read only (it never edits anything; it tells Claude what to do):
  prompt  UserPromptSubmit hook. When the message or the folder is about a watched area, prints a short reminder to add
          anything new to that area's skill in the same turn.
  stop    Stop hook. Looks at the files this session wrote (from the transcript). Stops the turn ONCE, with the list,
          when (a) a watched area changed after its skill was last updated, or (b) a skill or repo this session touched
          breaks the organization rules. The same list never stops a turn twice in one session.
  check   By hand: `skill_keeper.py check <skill folder or repo root>` prints the organization problems.
Settings: skill_keeper.json beside this file. Skill: ~/.claude/skills/skill-keeper. Errors print SK_E<code> and never
block Claude (a broken keeper must not stop work).
"""
import hashlib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SKILLS = Path.home() / ".claude" / "skills"
STATE = Path.home() / ".cache" / "skill_keeper"


def load_cfg():
    return json.loads((HERE / "skill_keeper.json").read_text())


def lines(p):
    try:
        return p.read_text(errors="replace").count("\n") + 1
    except OSError:
        return 0


# ---------- organization checks ----------

def check_skill(folder, cfg):
    """Problems with one skill folder, as plain sentences."""
    lim, out, name = cfg["limits"], [], folder.name
    md = folder / "SKILL.md"
    if not md.is_file():
        return [f"skill {name}: no SKILL.md"]
    text = md.read_text(errors="replace")
    m = re.match(r"---\n(.*?)\n---\n", text, re.S)
    if not m:
        out.append(f"skill {name}: SKILL.md has no frontmatter (--- name / description ---)")
    else:
        front = m.group(1)
        n = re.search(r"^name:\s*(.+)$", front, re.M)
        d = re.search(r"^description:\s*(.+)$", front, re.M)
        if not n or n.group(1).strip() != name:
            out.append(f"skill {name}: frontmatter name must be '{name}' (the folder name)")
        if not d:
            out.append(f"skill {name}: frontmatter has no description")
        elif len(d.group(1)) > lim["skill_description_chars"]:
            out.append(f"skill {name}: description is {len(d.group(1))} characters; limit {lim['skill_description_chars']}")
    n_lines = text.count("\n") + 1
    if n_lines > lim["skill_md_lines"]:
        out.append(f"skill {name}: SKILL.md is {n_lines} lines; limit {lim['skill_md_lines']}. Move detail into reference/ files and link them")
    for link in re.findall(r"\]\(([^)#\s]+)\)", text):
        if "://" not in link and not (folder / link).exists():
            out.append(f"skill {name}: SKILL.md links to {link}, which does not exist")
    if name in cfg["strict_skills"]:
        for p in folder.iterdir():
            if p.name == "SKILL.md" or p.name.startswith("."):
                continue
            if p.is_file() or p.name not in cfg["skill_dirs_allowed"]:
                out.append(f"skill {name}: '{p.name}' sits at the top; put it in one of {', '.join(cfg['skill_dirs_allowed'])}")
    out += long_files(folder, cfg, f"skill {name}", count_code=name not in routed(cfg))   # scripts are run, not read
    for m in cfg.get("master_controls", []):
        if m["skill"] == name:
            out += check_master(m)
    return out


def routed(cfg):
    """Every skill under a master control (the master and the skills it routes)."""
    return {s for m in cfg.get("master_controls", []) for s in [m["skill"], *m.get("routed_skills", [])]}


def check_master(m):
    """A master control's routes are complete: every reference file is linked from its SKILL.md, every routed skill
    exists and is named there, and every route in its routes file points at something that exists."""
    folder, out = SKILLS / m["skill"], []
    text = (folder / "SKILL.md").read_text(errors="replace")
    ref = folder / "reference"
    for f in sorted(ref.glob("*")) if ref.is_dir() else []:
        if f.is_file() and f"reference/{f.name}" not in text:
            out.append(f"master {m['skill']}: reference/{f.name} is not routed from SKILL.md; add a row that names it")
    for s in m.get("routed_skills", []):
        if not (SKILLS / s / "SKILL.md").is_file():
            out.append(f"master {m['skill']}: routed skill {s} does not exist")
        elif s not in text:
            out.append(f"master {m['skill']}: routed skill {s} is not named in SKILL.md")
    try:
        import yaml
        routes = yaml.safe_load(Path(m["routes_file"]).read_text()).get("routes", [])
    except Exception as e:  # noqa: BLE001
        return out + [f"SK_E5 master {m['skill']}: routes file unreadable: {e}"]
    for r in routes:
        for target in r.get("read", []):
            ok = (SKILLS / target[6:] / "SKILL.md").is_file() if target.startswith("skill ") else (ref / target).is_file()
            if not ok:
                out.append(f"master {m['skill']}: route {r.get('id')} reads '{target}', which does not exist")
    return out


def long_files(root, cfg, label, count_code=True):
    out, lim = [], cfg["limits"]
    for p in root.rglob("*"):
        if not p.is_file() or ".git" in p.parts or "node_modules" in p.parts:
            continue
        if count_code and p.suffix in cfg["code_exts"] and (n := lines(p)) > lim["code_file_lines"]:
            out.append(f"{label}: {p.relative_to(root)} is {n} lines of code; limit {lim['code_file_lines']}. Split it into parts, one job each")
        elif p.suffix == ".md" and p.name != "SKILL.md" and (n := lines(p)) > lim["doc_file_lines"]:
            out.append(f"{label}: {p.relative_to(root)} is {n} lines; limit {lim['doc_file_lines']}. Split it by topic")
    return out


def check_repo(repo, cfg):
    root, out = Path(repo["root"]), []
    if not root.is_dir():
        return [f"repo {repo['name']}: {root} is missing"]
    theme_rule = repo.get("theme_dir_name")
    for p in root.iterdir():
        is_theme = p.is_dir() and theme_rule and re.match(theme_rule, p.name)
        if p.is_dir() and not is_theme and p.name not in repo["root_dirs_allowed"]:
            out.append(f"repo {repo['name']}: folder '{p.name}' at the top is not in the agreed layout ({', '.join(repo['root_dirs_allowed'])}, or a theme named daegon_<name>); ask the designer, then add it to skill_keeper.json and the skill")
        elif p.is_file() and p.name not in repo["root_files_allowed"]:
            hint = " (notes go in NOTES/)" if p.suffix == ".md" else ""
            out.append(f"repo {repo['name']}: loose file '{p.name}' at the top{hint}")
        elif is_theme:
            for f in p.rglob("*"):
                if f.is_file() and f.suffix in (".json", ".md", ".css", ".txt") and "../" in f.read_text(errors="replace"):
                    out.append(f"repo {repo['name']}: {f.relative_to(root)} points outside its theme folder ('../'); a theme must be self-contained")
    out += long_files(root, cfg, f"repo {repo['name']}")
    return out


# ---------- the session's writes ----------

def written_paths(transcript):
    """Paths written by Write/Edit/MultiEdit/NotebookEdit in this session, in order."""
    seq = []
    try:
        for raw in open(transcript, encoding="utf-8", errors="replace"):
            try:
                msg = json.loads(raw).get("message", {})
            except ValueError:
                continue
            content = msg.get("content") if isinstance(msg, dict) else None
            if not isinstance(content, list):
                continue
            for c in content:
                if isinstance(c, dict) and c.get("type") == "tool_use" and c.get("name") in ("Write", "Edit", "MultiEdit", "NotebookEdit"):
                    fp = (c.get("input") or {}).get("file_path") or (c.get("input") or {}).get("notebook_path")
                    if fp:
                        seq.append(str(Path(fp).resolve()))
    except OSError:
        pass
    return seq


def stop_findings(cfg, seq):
    out = []
    for k in cfg["keep_current"]:
        skill_file = str(Path(k["skill_file"]).resolve())
        watch = [str(Path(w).resolve()) for w in k["watch"]]
        last_area = max((i for i, p in enumerate(seq) if any(p.startswith(w + "/") for w in watch)), default=-1)
        skill_dir = str(Path(skill_file).parent)   # any file of the skill (its reference files too) counts
        last_skill = max((i for i, p in enumerate(seq) if p == skill_file or p.startswith(skill_dir + "/")), default=-1)
        if last_area > last_skill:
            out.append(f"{k['skill']}: files in {', '.join(k['watch'])} changed after the skill was last updated. If anything new was decided, named, found or learned, add it now where the skill's routes say (its SKILL.md names the file) with a dated log line; if nothing new, say so in one line")
    touched_skills = {Path(p).relative_to(SKILLS).parts[0] for p in seq if p.startswith(str(SKILLS) + "/") and not p.startswith(str(SKILLS / "_backups"))}
    for s in sorted(touched_skills):
        if (SKILLS / s).is_dir():
            out += check_skill(SKILLS / s, cfg)
    for r in cfg["repos"]:
        root = str(Path(r["root"]).resolve())
        if any(p.startswith(root + "/") for p in seq):
            out += check_repo(r, cfg)
    out += mirror_findings(cfg, seq)
    return out


def mirror_findings(cfg, seq):
    """The designer, 2026-12-10: the repo's AGENT_TOOLS keeps copies of the theme skills and hooks; when one side is edited the
    other must follow. Compares each pair in the mirrors file (AGENT_TOOLS/mirrors.yaml; YAML since 2026-12-10, JSON
    still read) that this session touched (either side). A configured file that is missing is reported, never skipped
    in silence: the repo's mirrors.json became mirrors.yaml and a silent skip would have hidden it."""
    mf = cfg.get("mirrors_file")
    if not mf:
        return []
    if not Path(mf).is_file():
        return [f"SK_E3 mirrors file {mf} is missing: fix mirrors_file in {HERE / 'skill_keeper.json'}"]
    try:
        text = Path(mf).read_text()
        if mf.endswith((".yaml", ".yml")):
            import yaml   # PyYAML, with the system's Python
            m = yaml.safe_load(text)
        else:
            m = json.loads(text)
    except Exception as e:  # noqa: BLE001 - any read or parse failure is reported, the hook never crashes
        return [f"SK_E3 {mf} unreadable: {e}"]
    tools, skip, out = Path(mf).resolve().parent, m.get("skip", []), []
    touched = [pair for pair in m.get("pairs", [])
               if any(p.startswith(str(Path(pair["original"]).expanduser().resolve()) + "/")
                      or p.startswith(str((tools / pair["copy"]).resolve()) + "/") for p in seq)]
    sync = tools / "sync_tools.mjs"
    if touched and sync.is_file():
        # The repo's copies are cleaned of personal words as they are written (2026-12-10), so a byte compare would
        # always differ: ask the sync script's own check, which compares the cleaned original with the copy.
        import subprocess
        try:
            r = subprocess.run(["node", str(sync), "--check"], capture_output=True, text=True, timeout=30)
        except (OSError, subprocess.SubprocessError) as e:
            return [f"SK_E4 could not run node {sync} --check: {e}"]
        if r.returncode != 0:
            differ = [l.strip() for l in r.stdout.splitlines() if l.startswith("DIFFERS")]
            out.append(f"AGENT_TOOLS copies are out of step ({'; '.join(differ[:4]) or r.stdout.strip()[:200]}). "
                       f"Run `node {sync}` (original -> repo)")
        return out
    for pair in touched:
        a, b = Path(pair["original"]).expanduser().resolve(), (tools / pair["copy"]).resolve()
        fa = {p.relative_to(a): p for p in a.rglob("*") if p.is_file() and not any(s in str(p) for s in skip)} if a.is_dir() else {}
        fb = {p.relative_to(b): p for p in b.rglob("*") if p.is_file() and not any(s in str(p) for s in skip)} if b.is_dir() else {}
        differ = sorted(str(r) for r in set(fa) ^ set(fb)) + sorted(str(r) for r in set(fa) & set(fb) if fa[r].read_bytes() != fb[r].read_bytes())
        if differ:
            out.append(f"AGENT_TOOLS copy of {pair['original']} is out of step ({', '.join(differ[:4])}). Run "
                       f"`node {tools}/sync_tools.mjs` (original -> repo), or `--from-repo` if the repo copy was the one edited")
    return out


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        cfg = load_cfg()
    except (OSError, ValueError) as e:
        print(f"SK_E1 skill_keeper.json unreadable: {e}", file=sys.stderr)
        return 0
    if cmd == "check":
        target = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else Path.cwd()
        repo = next((r for r in cfg["repos"] if Path(r["root"]).resolve() == target), None)
        probs = check_repo(repo, cfg) if repo else check_skill(target, cfg)
        print("\n".join(probs) if probs else "organized: no problems")
        return 1 if probs else 0
    try:
        data = json.load(sys.stdin)
    except ValueError:
        data = {}
    if cmd == "prompt":
        prompt, cwd = data.get("prompt", "") or "", str(Path(data.get("cwd") or ".").resolve())
        for k in cfg["keep_current"]:
            if k.get("prompt_by"):   # its master control's router prints the line (no two lines for one thing)
                continue
            in_area = any(cwd == str(Path(w).resolve()) or cwd.startswith(str(Path(w).resolve()) + "/") for w in k["watch"])
            if in_area or re.search(r"\b(" + "|".join(k["words"]) + r")\b", prompt, re.I):
                print(f"SKILL KEEPER ({k['skill']}): if this turn decides, names, finds or learns anything {k['skill']} does not hold yet, add it to {k['skill_file']} (right section + a dated Log line) in this same turn, and say so in one line. Keep skills and the repo organized (skill skill-keeper).")
        return 0
    if cmd == "stop":
        if data.get("stop_hook_active"):
            return 0
        found = stop_findings(cfg, written_paths(data.get("transcript_path", "")))
        if not found:
            return 0
        STATE.mkdir(parents=True, exist_ok=True)
        key = STATE / f"{data.get('session_id', 'none')}.seen"
        digest = hashlib.sha1("\n".join(found).encode()).hexdigest()
        seen = key.read_text().split() if key.exists() else []
        if digest in seen:
            return 0
        key.write_text(" ".join(seen + [digest]))
        print(json.dumps({"decision": "block", "reason": "SKILL KEEPER (The designer: nothing lost, everything organized). Before ending the turn:\n- " + "\n- ".join(found)}))
        return 0
    print(f"SK_E2 unknown command '{cmd}' (prompt | stop | check)", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
