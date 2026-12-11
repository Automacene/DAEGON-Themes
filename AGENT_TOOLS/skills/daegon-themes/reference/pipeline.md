# DAEGON Themes pipeline: commands and the theme file format

The scripts live in `build/` (survey, blueprint, check, components, builder), `tools/` and `tests/` of the repo
(`<drive>/DAEGON-Themes`); `AGENT_TOOLS` holds only the skills and hooks. Every build step reads
only; none calls a workflow or the gateway.

## Run it, in order (from the repo root)

```
node build/survey/survey.mjs                    # plug list: build/survey/output/daegon_plugs.yaml
node build/blueprint/make_blueprint.mjs         # blueprint: build/blueprint/output/daegon_control.blueprint.yaml
node build/check/check.mjs [--theme NAME]       # build/check/output/report.md; exit 1 if anything failed
node build/components/build_components.mjs daegon_terminal   # the theme's TypeScript -> <theme>/generated/ (npm run components)
node build/check/score.mjs                      # test only: score against build/check/answer_keys/*.yaml
```
Run the build step after any `.ts` change in a theme (Node 22.13+; it prints an ExperimentalWarning, which is fine).
Then look: `preview_start` with `themes-preview` (runs `build/builder/serve.mjs`, raw Node, which sends no-store
so the browser never shows an old copy of a theme file), open `http://localhost:8787/build/builder/`
(`?theme=daegon_terminal`). Pieces the theme lacks are marked on screen and listed in a corner panel.
Results 2026-12-10: 829 plugs, 0 errors; blueprint v3: 5 named groups; 119 view, 88 item, 18 menu and 15 list
screens, 0 fields outside a form; Check passes all 8 checks (placed, known, wired, tree, picks, template, panels,
components), 42 of 42 required pieces, 0 left to build (`build/check/output/to_build.yaml`); score 31 of 31 against
the DAEGON Control answer key (`build/check/answer_keys/daegon_control_original.yaml`).

## The blueprint, v3 (built from the backend's tree of things)

A screen: `label`, `screen` (menu, list, item, view), `path` (its place in the tree), `reads` and `actions`
(entries), `children` (fixed parts), and on a list `item` (the screen one picked item opens), `items_from` (the read
that lists them), `items` (known items, e.g. our workflow files, grouped), `items_only` (shown, nothing to open).
An entry: `read` or `action` (plug id), `at` (tree path), `shows` (readouts), `fills` (inputs the pick fills),
`form` (required inputs behind the button), `more` (optional ones), `picks` (input -> the list it is picked from),
`filters` (a read's leftover inputs), `typed` (params nothing can pick, kept as fields). Made by
`blueprint/things.mjs` (the tree), `blueprint/screens.mjs` (the five rules) and `blueprint/organize.mjs` (the third
stage: keeps a form only where a button acts on its item, adds something or picks every field from a list, and builds
all commands); `make_blueprint.mjs` adds our workflows and the five named groups and their order from
`sources/groups.yaml`. The `all_commands` group (every command once, all fields, nothing filled in, under tools) also comes from
`organize.mjs`.

## Organized like DAEGON Control's current UI (the designer, 2026-12-10)

"recheck it not really against the DAEGON maintainers old ui, but the daegon controls current ui it uses. that one was organized
way better" (its map: `DAEGON_Control/ui/src/screens/control/`, read only). Then: "dont add those section headers, my
DAEGON maintainer didnt like those, give them actual names". So:
- The first screen is five NAMED groups, each a menu line that lists what it holds (`sources/groups.yaml`, `sections`
  with `name` and `words`): system (machines, networks, stack, images, packages), runtime (services, functions,
  topics), activity (workflows, calls, log), access (secrets, audit), tools (all commands, registry, operations,
  deployments, raw, settings, versions). Never heading rows. `labels:` gives plain words (errors is "log").
- `blueprint/organize.mjs`, rules for any backend: a button that needs no typing runs at once (its optional settings
  are in all commands); a button keeps its form only on its item's own screen, when the item fills part of it, when
  it adds something new (add, deploy, join), or when every field it needs is picked from a list (choosing is not
  typing); anything else that needs typing leaves the screen. All commands (under tools, `all_commands: true`) holds
  every command (not plain GET reads) once, grouped by section, all fields, nothing filled.
- Held by: Check (placed: once in the app, or moved to all commands and then exactly once there; picks: no field typed that a pick
  fills, and nothing is filled by a pick inside all commands, where every field is typed),
  the backends suite (properties `organized` and `commands`, each with break tests), the behaviour and visual walks
  (through runtime / services, tools / all commands / stack / placement set, system / stack / build).
- Real app after it: 9 buttons moved, 35 fields off the screens; Check all pass, score 31 of 31.

## Error codes

Survey `SV_E1` folder missing, `SV_E2` workflow unreadable, `SV_E3` not a workflow, `SV_E4` spec failed, `SV_E5` no
Control catalog cached, `SV_E6` catalog unreadable, `SV_E7` not a DAEGON app. Blueprint `BP_E1` source missing,
`BP_E2` plug list not from a DAEGON app; `SV_E8` Survey found errors, so the last good plug list was kept. Builder
`BL_E1` file missing, `BL_E2` not valid YAML (both `load_theme.js`), `BL_E3` template missing a slot and `BL_E4`
blueprint names a plug the plug list lacks (both thrown in `index.html`), `BL_E5` a component's generated JavaScript
missing or broken (run the build step), `BL_E6` theme format not read (`load_theme.js`), `BL_E7` the gateway refused
(its own words are shown), `BL_E8` the gateway cannot be reached (`live.js`). Component build `BC_E1` no TypeScript found, `BC_E2` a component refused (imports from outside
the theme, network, eval, storage, run-time import), `BC_E3` Node too old. Connection `DC_E1` to `DC_E4` (`tools/connect/daegon_client.mjs`). Tests: `TS_E1` no theme,
`TS_E2` a suite could not load, `TS_E3` a case crashed, `TS_E4` a suite's clean-up failed (`tests/run.mjs`); `BR_E1`
Playwright or its browser missing, `BR_E2` the preview server did not start (`tests/lib/browser.mjs`). Scrub `SC_E1` no
rules file, `SC_E2` git not available (`tools/scrub_repo.mjs`). Mock gateway `MG_E0` no command catalog cached, `MG_E1`
no such path, `MG_E2` no such item, `MG_E3` body not JSON (`tools/mock_gateway/mock_gateway.py`).

## The theme file format, v2 (The designer, 2026-12-10: one folder per atomic level, set in stone)

| File or folder | Holds |
|---|---|
| `theme.yaml` | `format` 2, `name`, `title`, `version`, `description`; `atoms` (the path of atoms/main.css); `molecules` and `organisms` (each entry: its `style`, `script` when it is TypeScript, and `uses:` the smaller components it is built from); `templates` and `default_template`; `controls` (move_down, move_up, choose, back; mouse); `key_hints`; `marks` (selected, path_separator, danger, log, reply, field, empty_value, state marks); `provides` (required piece -> where); `danger` (confirm, timeout_ms, armed_label, armed_reply); `navigation` (rule: chain) |
| `atoms/` | the tokens as CSS variables, one file per kind: colors, typography, spacing, sizes, durations, easings, animations (`@keyframes`, no time or curve inside); `main.css` only imports them |
| `molecules/` | built from atoms only, one file each: Text, Caret, Mark, Rule, Key, Required, Default, Limits, Toggle, FieldKind, Values, Locked, Scrollbar, PathPart, LogLine, Says, ValueList, Secret |
| `organisms/` | built from smaller components (each says which in `uses:`), one file each: Button (`Button.css` + `Button.ts`, uses Mark), Field, FieldLine, More, MenuRow, Menu, Path, Fact, Facts, Head, Keys, KeyHint, Form, Table, Logs and the other views |
| `templates/<name>/` | `layout.html` (each opening marked `data-slot="<id>"`), `layout.css` (where the regions sit), `slots.yaml` (each slot: id, what it accepts, what it is for) |
| `types/shared.ts` | the TypeScript interfaces `Marks` (the theme's marks) and `Handlers` (onPoint, onChoose) that Button.ts imports |
| `generated/` | JavaScript built from the TypeScript; never edited |
| `mockup/` | the approved mockup, kept as the reference |

The builder loads the atoms, then molecule styles, organism styles and the template style (the order the levels
build on each other), imports each TypeScript component from `generated/`, and cleans the template markup (removes
scripts, iframes, inline handlers and inline styles) before using it.

## The connection (`tools/connect/`): automatic, a designer sets nothing up

- `find_daegon.mjs` finds DAEGON on the machine, reading only: the workflows folder (from what the running workflow
  containers mount, else DAEGON's install places), the specs folder (walking up from what the service containers mount
  to a `specs/` folder), the gateway address (`/run/daegon/service.json`, else 127.0.0.1:47820) and DAEGON Control's
  this account's enrolled DAEGON operator (`~/.config/daegon/operator` + `operator-cert.pub`; never a DAEGON Control
  installation key). `node tools/connect/find_daegon.mjs` prints each with where it came from; `--json` for tools.
  Overrides, for agents and tests only: DAEGON_WORKFLOWS, DAEGON_SPECS, DAEGON_GATEWAY, `tools/local/paths.yaml`.
- `auto.mjs` `connect()`: the real gateway (it answers and a key exists), else the mock (started on 8790 if not
  running), else none. DAEGON_CONNECT=daegon|mock|none forces one.
- `daegon_client.mjs`: GET /challenge, sign the challenge text with `ssh-keygen -Y sign -n daegon-gateway`, POST
  /sign-in, header X-Daegon-Session; reads GET /tree/<path>, actions with ?wait=true. Errors DC_E1-E4.
- `tree_handler.mjs` answers /tree for `builder/serve.mjs` (the preview) and `bridge.mjs` (port 8791, for a built app
  such as a Tauri window). The builder's status line names what it is connected to.

## The builder (`build/builder/`)

`index.html` wires it; `load_theme.js` loads and cleans a theme; `from_blueprint.js` turns the blueprint and the plug list into screens (labels, descriptions, danger from
the plug list); `draw.js` fills slots using the theme's CSS classes, its TypeScript Button and its marks only; `navigate.js` runs the theme's controls, the danger second press, the chain rule (`checkTree`: no jumps or links, no loops, one home per screen),
fields (typing; left and right move the text cursor while in a field; required fields named when empty); `live.js`
reads the gateway; `serve.mjs` is the preview server; `missing.css` marks the pieces a theme lacks. (The TypeScript
check and build, `build_components.mjs`, is in `build/components/`.)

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
- Testing the builder by keys: move until `builder.state().sel` equals the target index (the cursor is remembered
  when you come back up, so counting presses from the top goes wrong); blur a field before pressing left to go back.
