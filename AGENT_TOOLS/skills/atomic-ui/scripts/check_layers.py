#!/usr/bin/env python3
"""Check a UI codebase against the atomic layer rules (skill atomic-ui).

Reads only. Three checks:
  1. Imports go DOWN the layers: tokens 0, atoms 1, molecules 2, organisms 3, templates 4, pages 5.
     An import of a higher layer is an ERROR. An import of the same layer is a NOTE (allowed when the
     piece is a building block of its neighbour, but worth a look). A page importing below organisms is a WARN.
  2. No inline styling where components are USED (molecules and up): style= in a page is an ERROR, in
     molecules, organisms and templates a WARN. A look belongs to one component, built from tokens.
  3. No raw values above tokens: hex colours, rgb()/hsl(), px or ms written in a string. Each is a WARN
     (it may be a token that is missing). Comments are ignored.

Usage:
  python3 -I check_layers.py <ui src folder> [--pages screens] [--quiet-notes] [--files a.tsx b.tsx]
  The folder is the one that holds the layer folders (for DAEGON Control: ui/src, where design/ and screens/ are).
Exit code 1 when there is any ERROR, else 0.
"""
import argparse
import os
import re
import sys

LAYERS = {"tokens": 0, "atoms": 1, "molecules": 2, "organisms": 3, "templates": 4}
NAMES = {0: "tokens", 1: "atoms", 2: "molecules", 3: "organisms", 4: "templates", 5: "pages"}
ALIASES = ["@/", "~/"]  # import prefixes that mean "the root folder" (tsconfig paths); add more with --alias
INLINE_RE = re.compile(r"""\bstyle\s*=\s*[{"']""")
EXTS = (".ts", ".tsx", ".js", ".jsx", ".mjs", ".vue", ".svelte", ".css")
IMPORT_RE = re.compile(r"""(?:import\s[^'"]*?from\s*|import\s*\(\s*|require\s*\(\s*|import\s+)['"]([^'"]+)['"]""")
RAW_RES = [
    ("hex colour", re.compile(r"""['"`][^'"`\n]*#[0-9a-fA-F]{3,8}\b""")),
    ("rgb/hsl colour", re.compile(r"""\b(?:rgba?|hsla?)\(""")),
    ("px in a string", re.compile(r"""['"`][^'"`\n]*\b\d+(?:\.\d+)?px\b""")),
    ("ms in a string", re.compile(r"""['"`][^'"`\n]*\b\d+m?s\b(?![a-z])""")),
]


def layer_of(path, pages_dir):
    parts = path.replace("\\", "/").split("/")
    found = None
    for p in parts:
        if p in LAYERS:
            found = LAYERS[p]
        elif p == pages_dir or p == "pages":
            found = 5
    return found


def strip_comments(text):
    text = re.sub(r"/\*.*?\*/", lambda m: "\n" * m.group(0).count("\n"), text, flags=re.S)
    return re.sub(r"(^|[^:\"'`])//[^\n]*", r"\1", text)


def check_file(path, root, pages_dir, out):
    src_layer = layer_of(os.path.relpath(path, root), pages_dir)
    if src_layer is None:
        return
    try:
        text = open(path, encoding="utf-8", errors="replace").read()
    except OSError:
        return
    clean = strip_comments(text)
    rel = os.path.relpath(path, root)
    for n, line in enumerate(clean.splitlines(), 1):
        for m in IMPORT_RE.finditer(line):
            target = m.group(1)
            alias = next((x for x in ALIASES if target.startswith(x)), None)
            if alias:
                resolved = os.path.normpath(os.path.join(root, target[len(alias):]))
            elif target.startswith("."):
                resolved = os.path.normpath(os.path.join(os.path.dirname(path), target))
            else:
                continue
            t_layer = layer_of(os.path.relpath(resolved, root), pages_dir)
            if t_layer is None:
                continue
            if t_layer > src_layer:
                out.append(("ERROR", rel, n, f"{NAMES[src_layer]} imports {NAMES[t_layer]} ({target}): a layer may use only the layers below it"))
            elif t_layer == src_layer and src_layer not in (0, 5):
                out.append(("NOTE", rel, n, f"{NAMES[src_layer]} imports another {NAMES[t_layer][:-1]} ({target}): fine if it is a part of this one, else move it down"))
            elif src_layer == 5 and t_layer in (1, 2):
                out.append(("WARN", rel, n, f"page imports {NAMES[t_layer]} ({target}): pages assemble templates and organisms only"))
        if src_layer >= 2 and INLINE_RE.search(line):
            # the designer, 2026-12-10: no inline styling in UI code; it takes from the components that exist.
            # A look is owned by one component (from tokens); code that USES components never styles them.
            kind = "ERROR" if src_layer == 5 else "WARN"
            out.append((kind, rel, n, f"inline style in {NAMES[src_layer]}: use an existing component or a variant of it; a new look is a new component or variant at the lowest layer"))
        if src_layer >= 1:
            for label, rx in RAW_RES:
                if rx.search(line):
                    out.append(("WARN", rel, n, f"raw {label} above tokens: use a token, or add the missing token first"))
                    break


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("root")
    ap.add_argument("--pages", default="screens", help="folder name that holds the pages (default screens; 'pages' always counts)")
    ap.add_argument("--quiet-notes", action="store_true")
    ap.add_argument("--files", nargs="*", help="check only these files (still classified by their path under root)")
    ap.add_argument("--alias", action="append", default=[], help="another import prefix that points at the root folder, e.g. '#/'")
    a = ap.parse_args()
    ALIASES.extend(a.alias)
    root = os.path.abspath(a.root)
    if not os.path.isdir(root):
        print(f"E_ROOT: not a folder: {root}")
        return 2
    paths = []
    if a.files:
        paths = [os.path.abspath(f) for f in a.files]
    else:
        for d, dirs, files in os.walk(root):
            dirs[:] = [x for x in dirs if x not in ("node_modules", ".next", "out", "dist", "build", ".git")]
            paths += [os.path.join(d, f) for f in files if f.endswith(EXTS)]
    out = []
    for p in sorted(paths):
        check_file(p, root, a.pages, out)
    shown = [o for o in out if not (a.quiet_notes and o[0] == "NOTE")]
    for kind, rel, n, msg in shown:
        print(f"{kind:5} {rel}:{n}  {msg}")
    counts = {k: sum(1 for o in out if o[0] == k) for k in ("ERROR", "WARN", "NOTE")}
    print(f"\n{len(paths)} files. {counts['ERROR']} errors (upward imports, inline styles in pages), {counts['WARN']} warnings (inline styles in components, raw values, pages reaching low), {counts['NOTE']} notes (same-layer imports).")
    return 1 if counts["ERROR"] else 0


if __name__ == "__main__":
    sys.exit(main())
