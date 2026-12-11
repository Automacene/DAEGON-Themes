# DAEGON Themes pipeline: commands and the theme file format

All scripts live in `<drive>/DAEGON-Themes/AGENT_TOOLS`. Every step reads only; none calls a
workflow or the gateway.

## Run it, in order (from the repo root)

```
node AGENT_TOOLS/survey/survey.mjs                    # plug list: AGENT_TOOLS/survey/output/daegon_plugs.yaml
node AGENT_TOOLS/blueprint/make_blueprint.mjs         # blueprint: AGENT_TOOLS/blueprint/output/daegon_control.blueprint.yaml
node AGENT_TOOLS/check/check.mjs [--theme NAME]       # AGENT_TOOLS/check/output/report.md; exit 1 if anything failed
node AGENT_TOOLS/builder/build_components.mjs daegon_terminal   # the theme's TypeScript -> <theme>/generated/
```
node AGENT_TOOLS/check/score.mjs                      # test only: score against check/answer_keys/*.yaml
Run the build step after any `.ts` change in a theme (Node 22.13+; it prints an ExperimentalWarning, which is fine).
Then look: `preview_start` with `themes-preview` (runs `AGENT_TOOLS/builder/serve.mjs`, raw Node, which sends no-store
so the browser never shows an old copy of a theme file), open `http://127.0.0.1:8787/AGENT_TOOLS/builder/`
(`?theme=daegon_terminal`). Pieces the theme lacks are marked on screen and listed in a corner panel.
Results 2026-12-10: 829 plugs, 0 errors; blueprint v3: 19 top-level screens, 15 lists, 88 item screens, 0 fields
outside a form; Check: placed, known, wired, tree, picks, template PASS; components FAIL (28 of 41 pieces to build,
listed in `check/output/to_build.yaml`); score 31 of 31 against the DAEGON maintainer's original UI.

## The blueprint, v3 (built from the backend's tree of things)

A screen: `label`, `screen` (menu, list, item, view), `path` (its place in the tree), `reads` and `actions`
(entries), `children` (fixed parts), and on a list `item` (the screen one picked item opens), `items_from` (the read
that lists them), `items` (known items, e.g. our workflow files, grouped), `items_only` (shown, nothing to open).
An entry: `read` or `action` (plug id), `at` (tree path), `shows` (readouts), `fills` (inputs the pick fills),
`form` (required inputs behind the button), `more` (optional ones), `picks` (input -> the list it is picked from),
`filters` (a read's leftover inputs), `typed` (params nothing can pick, kept as fields). Made by
`blueprint/things.mjs` (the tree) and `blueprint/screens.mjs` (the four rules); `make_blueprint.mjs` adds our
workflows and the order from `sources/groups.yaml`.

## Error codes

Survey `SV_E1` folder missing, `SV_E2` workflow unreadable, `SV_E3` not a workflow, `SV_E4` spec failed, `SV_E5` no
Control catalog cached, `SV_E6` catalog unreadable, `SV_E7` not a DAEGON app. Blueprint `BP_E1` source missing,
`BP_E2` plug list not from a DAEGON app. Builder `BL_E1` file missing, `BL_E2` not valid YAML, `BL_E3` template missing a
slot, `BL_E4` blueprint names a plug the plug list lacks, `BL_E5` a component's generated JavaScript missing or broken
(run the build step). Component build `BC_E1` no TypeScript found, `BC_E2` a component refused (imports from outside
the theme, network, eval, storage, run-time import), `BC_E3` Node too old.

## The theme file format, v2 (The designer, 2026-12-10: one folder per atomic level, set in stone)

| File or folder | Holds |
|---|---|
| `theme.yaml` | `format` 2, `name`, `title`, `version`, `description`; `atoms` (the path of atoms/main.css); `molecules` and `organisms` (each entry: its `style`, and `script` when it is TypeScript); `templates` and `default_template`; `controls` (move_down, move_up, choose, back; mouse); `key_hints`; `marks` (selected, path_separator, danger, log, reply, field, empty_value, state marks); `provides` (required piece -> where); `danger` (confirm, timeout_ms, armed_label, armed_reply); `navigation` (rule: chain) |
| `atoms/` | the tokens as CSS variables, one file per kind: colors, typography, spacing, sizes, durations, easings, animations (`@keyframes`, no time or curve inside); `main.css` only imports them |
| `molecules/` | clusters of atoms, one file each: `Button.css` + `Button.ts`, `Field.css`, `Caret.css`, `Mark.css`, `Text.css`, `Rule.css`, `Key.css` |
| `organisms/` | built from atoms and molecules, one file each: MenuRow, PathPart, Fact, LogLine, KeyHint, Head, Path, Menu, Facts, LogLines, Says, Fields, Actions, Reply, Keys |
| `templates/<name>/` | `layout.html` (each opening marked `data-slot="<id>"`), `layout.css` (where the regions sit), `slots.yaml` (each slot: id, what it accepts, what it is for) |
| `types/shared.ts` | the TypeScript interfaces `Marks` (the theme's marks) and `Handlers` (onPoint, onChoose) that Button.ts imports |
| `generated/` | JavaScript built from the TypeScript; never edited |
| `mockup/` | the approved mockup, kept as the reference |

The builder loads the atoms, then molecule styles, organism styles and the template style (the order the levels
build on each other), imports each TypeScript component from `generated/`, and cleans the template markup (removes
scripts, iframes, inline handlers and inline styles) before using it.

## The connection (`AGENT_TOOLS/connect/`): automatic, a designer sets nothing up

- `find_daegon.mjs` finds DAEGON on the machine, reading only: the workflows folder (from what the running workflow
  containers mount, else DAEGON's install places), the specs folder (walking up from what the service containers mount
  to a `specs/` folder), the gateway address (`/run/daegon/service.json`, else 127.0.0.1:47820) and DAEGON Control's
  this account's enrolled DAEGON operator (`~/.config/daegon/operator` + `operator-cert.pub`; never a DAEGON Control
  installation key). `node AGENT_TOOLS/connect/find_daegon.mjs` prints each with where it came from; `--json` for tools.
  Overrides, for agents and tests only: DAEGON_WORKFLOWS, DAEGON_SPECS, DAEGON_GATEWAY, `AGENT_TOOLS/local/paths.yaml`.
- `auto.mjs` `connect()`: the real gateway (it answers and a key exists), else the mock (started on 8790 if not
  running), else none. DAEGON_CONNECT=daegon|mock|none forces one.
- `daegon_client.mjs`: GET /challenge, sign the challenge text with `ssh-keygen -Y sign -n daegon-gateway`, POST
  /sign-in, header X-Daegon-Session; reads GET /tree/<path>, actions with ?wait=true. Errors DC_E1-E4.
- `tree_handler.mjs` answers /tree for `builder/serve.mjs` (the preview) and `bridge.mjs` (port 8791, for a built app
  such as a Tauri window). The builder's status line names what it is connected to.

## The builder (`AGENT_TOOLS/builder/`)

`index.html` wires it; `load_theme.js` loads and cleans a theme; `build_components.mjs` checks and builds a theme's
TypeScript; `from_blueprint.js` turns the blueprint and the plug list into screens (labels, descriptions, danger from
the plug list); `draw.js` fills slots using the theme's CSS classes, its TypeScript Button and its marks only; `navigate.js` runs the theme's controls, the danger second press, the chain rule (`checkTree`: no jumps or links, no loops, one home per screen),
fields (typing; left and right move the text cursor while in a field; required fields named when empty).

## Lessons

- A file opened from disk loses its stylesheets in the pane: always use the themes-preview server.
- Pointing must only toggle the highlight; a redraw on pointing swallows the click.
- Keys sent right after a page load can arrive before the page listens; wait for the load in tests.
- The DAEGON Control lock hook reads `=>` and shell variables in a command naming its files as writes; read its
  files with the Read tool or plain paths without variables or `>`.
- Live state (running or not) never goes into the plug list or the blueprint, or the same sources give different files.
- A token edit that seems to do nothing: the browser kept an old copy of the file. The preview server now sends
  no-store (`builder/serve.mjs`); with any other server, fetch each file with `{cache: "reload"}` and reload.
- Renaming a file a hook reads can break the hook in silence: the keeper's mirror check skipped a missing
  mirrors.json without a word. When a file is renamed, grep `~/.claude/hooks` for its name; the keeper now reports a
  missing mirrors file (SK_E3) instead of skipping it.
- `python3 -I` leaves the script's own folder off the import path: scripts that import a sibling module
  (`make_blueprint.py`, `check.py`) put their folder on `sys.path` first.
- Testing the builder by keys: move until `builder.state().sel` equals the target index (the cursor is remembered
  when you come back up, so counting presses from the top goes wrong); blur a field before pressing left to go back.
