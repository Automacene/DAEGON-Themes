# AGENT_TOOLS: everything an AI agent needs to help a designer make a DAEGON theme

For any coding agent (Claude, Codex or another). Read this first, then `skills/daegon-themes/SKILL.md`.

## What DAEGON Themes is

DAEGON Control (the desktop app for DAEGON) can wear any theme from this repo. The designer designs the UI: the look,
the layout and how you move through it. The system puts the app together: it finds every connection in the app,
builds the whole app as one file, checks it, and draws it in the chosen theme. A theme maker never wires anything.

## Who does what

1. Developers build every piece in DAEGON's backend: workflows, services, the gateway's commands.
2. When the backend is done, this system turns it into the plug list and the blueprint.
3. Designers make the design system (a theme) from those. They never touch the backend; developers never touch the
   look.
The scripts run only on a DAEGON app: Survey refuses anything without `.daegon` workflow files or a DAEGON command
catalog (error `SV_E7`), and the blueprint maker refuses a plug list that is not a DAEGON app's (`BP_E2`).

## The pipeline (run from the repo root; every step only reads)

First, once per machine: `npm install` (brings the one package, `yaml`). Nothing else is set up: the tools find DAEGON
by themselves (`connect/find_daegon.mjs`: the folders DAEGON's running containers mount, else DAEGON's own install
folders). `node AGENT_TOOLS/connect/find_daegon.mjs` says what it found and where from. For agents and tests only,
`AGENT_TOOLS/local/paths.yaml` (git ignores `AGENT_TOOLS/local/`) or DAEGON_WORKFLOWS / DAEGON_SPECS override it.
The outputs below are made on each machine (`npm run all`) and are not in git.

```
node AGENT_TOOLS/survey/survey.mjs                    # 1 Survey: the plug list, every button, field and readout in the app
node AGENT_TOOLS/blueprint/make_blueprint.mjs         # 2 the blueprint: the whole app, every screen and its connections
node AGENT_TOOLS/check/check.mjs --theme NAME         # 3 Check: the plug list is the checklist; also the theme's required pieces
node AGENT_TOOLS/check/score.mjs                      #   test only: how close the blueprint comes to a known UI
```
4. Look at it: `npm run preview` (the raw Node server, AGENT_TOOLS/builder/serve.mjs) and open
   `http://127.0.0.1:8787/AGENT_TOOLS/builder/?theme=daegon_terminal`. The builder draws DAEGON Control from the
   blueprint in that theme, with live data that connects by itself (below).
5. Live data, with nothing set up: the preview server picks, in order, the real DAEGON gateway (when it answers and
   this account has an enrolled DAEGON operator from `daegon keys enrol`: it signs in with that, as DAEGON intends), else the mock gateway
   (started by itself on 127.0.0.1:8790, made-up data on the same paths), else none (sample rows). The status line
   says which. A designer only designs.

| Folder | What it does |
|---|---|
| `survey/` | reads the app: workflow files (`*.daegon`), service specs, and DAEGON Control's command catalog (the gateway's OpenAPI document, cached at `~/.cache/daegon/commands/`). Writes `survey/output/daegon_plugs.yaml` and `report.md` |
| `blueprint/` | builds `blueprint/output/daegon_control.blueprint.yaml` from the plug list alone, for any backend: `things.mjs` reads the tree of things the commands declare (services, services/{service}, services/{service}:stop), `screens.mjs` turns it into lists, item screens, buttons and forms (reads are lists or details; actions are buttons on what they act on; a pick fills what it can; forms only behind a button). `sources/groups.yaml` holds only the order |
| `check/` | holds the blueprint and a theme against the plug list: placed, known, wired, navigation tree, picks (nothing typed that a pick fills), template, required pieces (`check/required_components.yaml`). Writes `check/output/report.md` and `check/output/to_build.yaml`: the pieces the theme still has to make, to hand to the agent; it builds them, then rebuild and check again. `score.mjs` + `answer_keys/` are test only |
| `builder/` | draws the app from the blueprint in a theme (browser page, plain JavaScript modules). Marks every piece the theme lacks on screen (`missing.css`, the builder's own) and lists them in a corner panel. `serve.mjs` is the preview server (raw Node, no-store, so edits always show); the builder reads YAML itself with the `yaml` package |
| `skills/` | the agent skills for this work (below) |
| `hooks/` | `skill_keeper` (keeps skills current, routes complete, the repo organized) and `themes_router` (the master control's hooks: points each message and each edited file to what it needs; asks for Check after a change) |
| `connect/` | the connection, automatic: `find_daegon.mjs` finds DAEGON's folders, gateway and key; `auto.mjs` picks the real gateway, the mock or none; `daegon_client.mjs` signs in as this account's enrolled DAEGON operator (`ssh-keygen -Y sign`, the key is never printed); `tree_handler.mjs` answers `/tree/<path>` for the preview server; `bridge.mjs` is the same on its own port for a built app (a Tauri window) |
| `mock_gateway/` | answers like the gateway's tree of things with made-up data (`seed.yaml`), for building and testing without DAEGON |
| `sync_tools.mjs`, `mirrors.yaml` | keep `skills/` and `hooks/` the same as the originals the maintainer's agent uses, cleaned of personal words |
| `scrub_repo.mjs`, `scrub.mjs` | no personal information in the repo: lists (or `--fix` cleans) any file git would commit that holds a word from `local/scrub.yaml` |

## How a theme is made (the rules)

1. **Mockup first.** The look is settled with the designer before anything is connected: a mockup of DAEGON Control
   in `<theme>/mockup/`, shown in a browser, changed only where the designer says.
2. **A theme is one self-contained folder** at the repo's top, named `daegon_<name>`, with one folder per atomic
   level (format 2): `atoms/` (the tokens, CSS only, one file per kind: colors, typography, spacing, sizes,
   durations, easings, animations), `molecules/` (clusters of atoms such as Button: its CSS and TypeScript),
   `organisms/` (built from atoms and molecules), `templates/<name>/` (layout markup with `data-slot` openings, its
   CSS, and what each slot accepts), `types/`, `generated/` (built JavaScript). TypeScript is checked and built by
   `builder/build_components.mjs` (no network, eval, storage or imports from outside the theme). Described in
   `skills/daegon-themes/reference/pipeline.md`.
3. **Atomic method** (`skills/atomic-ui`): atoms are the tokens, molecules clusters of atoms, organisms combine both; every change at the lowest layer that owns it (a colour is one atom, a duration or easing too); no
   inline styles; existing pieces reused.
4. **Required pieces**: a theme must provide a piece for each kind of information DAEGON shows (42 today, from text
   fields and tables to log streams and the danger confirmation). `check/check.mjs` says which are missing.
5. **DAEGON's rules**: a state is never shown by colour alone (a mark and a word); dangerous actions are marked and
   confirmed; every action gets a visible reaction; long text wraps; navigation stays in the chain you came down: go as
   deep as the app goes and back up the same way; nothing moves you outside that chain (no jumps, no links elsewhere).
6. **No personal information in anything made**: no names, home or drive paths, machine names, addresses or emails
   in code, comments, docs, data, mockups or commits. Run `node AGENT_TOOLS/scrub_repo.mjs` before every commit.

## Using the skills

- **The master control:** `skills/daegon-themes/SKILL.md` directs the work. It routes each moment to the one skill
  or reference file it needs (the same routes as data in `skills/daegon-themes/reference/routes.yaml`). Job skills:
  `daegon-themes-build-pieces` (build what Check lists), `daegon-themes-new-theme` (mockup first),
  `daegon-themes-run` (the preview and live data). Read only what the moment needs.
- **Claude Code:** copy or link each folder in `skills/` into `~/.claude/skills/` and each folder in `hooks/` into
  `~/.claude/hooks/`. Register in the Claude settings: `skill_keeper.py prompt` (UserPromptSubmit) and
  `skill_keeper.py stop` (Stop); `themes_router.py prompt` (UserPromptSubmit), `themes_router.py post` (PostToolUse,
  matcher `Write|Edit|MultiEdit`) and `themes_router.py stop` (Stop).
- **Codex and other agents:** read `skills/daegon-themes/SKILL.md` first, then only the files its routes name. The tools need Node 22.13 or newer (`npm install` for the `yaml` package) and a browser; Python 3 only reads
  the backend's service specs and runs the mock gateway.
- The skills were written on the maintainer's machine; folder names in them appear as `<drive>/...`: use your own.

## Keeping the copies current

The maintainer's agent edits the original skills; after any edit run `node AGENT_TOOLS/sync_tools.mjs` (or
`--check` to see differences). The copies are written cleaned of personal words, so `--from-repo` is refused while
cleaning rules exist: edit the originals. The keeper hook stops a turn once when a copy is out of step.
