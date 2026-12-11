---
name: daegon-themes
description: Master control for DAEGON Themes (the theme library that lets any DAEGON app wear any theme; repo <drive>/DAEGON-Themes). Read this first for any work there or on its words (theme, atoms, molecules, organisms, template, slot, plug list, Survey, blueprint, Check, builder, mockup). It routes each moment to the one skill or reference file it needs, says which hooks fire when, and where every new decision is written.
---

# DAEGON Themes: master control

This file directs the work. It holds only the routes, the hooks and the rules that hold on every turn. Read what the
moment needs and nothing else; the routes say what that is. The same routes are data in
[reference/routes.yaml](reference/routes.yaml), which the `themes_router` hook reads, so this table and the hook can
never disagree. Scripts are run, not read: a long script costs nothing (The designer, 2026-12-10).

Repo: `<drive>/DAEGON-Themes`. The guide that ships with it for any agent:
`AGENT_TOOLS/README.md`. Local notes (not in git): `NOTES/`.

## Routes: what to read for each moment

| Moment | Read |
|---|---|
| Building or changing any theme piece (atoms, molecules, organisms, templates) | skill `atomic-ui`, then [reference/theme-format.md](reference/theme-format.md) |
| Check listed pieces to build (`to_build.yaml`), or a piece shows as missing | skill `daegon-themes-build-pieces` |
| Starting a new theme, or settling a theme's look | skill `daegon-themes-new-theme`, [reference/mockup.md](reference/mockup.md) |
| Showing it: the preview, live data, the gateway, the mock | skill `daegon-themes-run` |
| Testing: running the suite, a failing test, adding a test (failure first) | [reference/testing.md](reference/testing.md) |
| Survey, the blueprint, Check, the score: running them, their rules, error codes | [reference/pipeline.md](reference/pipeline.md), [reference/flow.md](reference/flow.md) |
| The builder: drawing, panels, fields, keys | [reference/pipeline.md](reference/pipeline.md) (builder), [reference/navigation.md](reference/navigation.md), [reference/principles.md](reference/principles.md) |
| Why themes exist, who designs what, panels, white label, personal themes | [reference/principles.md](reference/principles.md) |
| Controls and moving between screens | [reference/navigation.md](reference/navigation.md) |
| Where things go in the repo, a new folder, personal information, committing | [reference/repo.md](reference/repo.md) |
| What a word means (plug, slot, shape, blueprint...) | [reference/names.md](reference/names.md) |
| Known gaps, decisions still open | [reference/gaps.md](reference/gaps.md) |
| What was decided before, and why | [reference/log.md](reference/log.md) |
| Editing a skill or hook of this work | skill `skill-keeper`; then `node AGENT_TOOLS/sync_tools.mjs` |

## Hooks: what fires when

| When | Hook | What it does |
|---|---|---|
| Each message in this work | `themes_router` | names this master and the routes the message needs |
| A file of this work is edited | `themes_router` | names the route for that kind of file, once per session; runs the quick tests and shows any failure (file, line, fix) |
| End of a turn | `themes_router` | stops once if theme or tool files changed and Check was not run after |
| End of a turn | `skill_keeper` | stops once if the work changed but no file of this skill did; checks routes, mirrors, repo layout |
| Every reply and .md | `concrete_words` | real names and content, never pointers to unseen things |
| Every message | `josh_style` | how the designer works |

## Rules that hold on every turn

1. Change only what the designer names; his design calls are final. Show it in the one preview tab before saying it is done.
   `npm test` passes before any work is called done (reference/testing.md).
2. No personal information in anything made; `node tools/scrub_repo.mjs` before any commit ([repo](reference/repo.md)).
3. Every look comes from the atoms; no inline styles; a missing look is made at the lowest layer (`atomic-ui`).
4. The system builds the app from the backend; never hand-place a screen. A miss is fixed in the rules.
5. Never work around a security check (the gate, a key check, a lock): stop and tell the designer.
6. Commit, push, delete, a new top-level folder, or a real action on DAEGON: ask the designer first.

## Writing down what is new (The designer: "so nothing is lost")

Anything decided, named, found or learned goes in the SAME turn into the reference file its route names (a name in
`names.md`, a gap in `gaps.md`, a layout rule in `principles.md`...), plus one dated line at the end of
[reference/log.md](reference/log.md). A new kind of moment gets a row above AND an entry in `reference/routes.yaml`.
Say in one line what was added.
