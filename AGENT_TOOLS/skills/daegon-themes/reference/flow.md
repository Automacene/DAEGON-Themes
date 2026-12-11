# The flow, required pieces, where Survey reads

## The flow, in order (built and run 2026-12-10; commands and file format in [pipeline.md](pipeline.md))

0. The theme's mockup is approved (section above).
1. Survey reads the app (workflow files, service specs, and DAEGON Control's own command catalog) and writes the
   plug list: 829 plugs (155 actions, 301 inputs, 373 readouts).
2. The blueprint maker builds the whole app from the plug list and `blueprint/sources/groups.yaml`: 5 named groups
   (system, runtime, activity, access, tools), one of them (tools) holding all commands; 75 workflow screens in 11
   workflow groups. `organize.mjs` then keeps a form only where a button acts on its item, adds something or picks
   every field from a list, and moves other typing buttons to all commands.
3. Check holds the blueprint and the theme against the plug list (placed, known, wired, tree, template, components).
4. The chosen theme gives the atoms, molecules and organisms; its template says where regions go.
5. The builder draws DAEGON Control from the blueprint in that theme.

## Required pieces (The designer, 2026-12-10: "certain information in the app needs to be designed a certain way")

Every theme must provide a piece for each kind of information DAEGON shows: 42 pieces (moving around, doing things,
inputs by shape, readouts by shape, DAEGON Control's result views, errors). The list and what needs each:
`check/required_components.yaml`; the breakdown with counts: `NOTES/2026-12-10_Mandatory_Components.md`. A theme
declares what it has in `theme.yaml` "provides"; Check fails it for each missing piece the app needs.
daegon_terminal: all 42 (2026-12-10; it had 13 of 38 that morning). Rules every theme keeps: never colour alone (mark + word); danger marked and
confirmed (41 commands carry the catalog's confirm flag; 8 more danger plugs are workflow name guesses, 49 in all); every action a visible reaction; long text wraps; logs in a fixed
box; navigation stays in its chain; looks from tokens only.

## Where Survey reads from

- Each workflow's `.daegon` file (`<drive>/daegon/home/workflows/added/`): inputs and outputs
  with types (`add_note`: input `text: string`; outputs `said`, `notes: list`, `count: int`, `note`, `found`).
- Each service's spec (`<drive>/daegon_services/specs/<name>.py`): operations, fields, and what
  each returned field means.
- DAEGON Control's own commands: the gateway's OpenAPI 3.1 catalog (the same document Control builds its screens
  from), cached by the `daegon` command at `~/.cache/daegon/commands/<hash>.json` (newest file; reading it runs
  nothing). Gives each command's group, summary, kind (read, check, action), confirm flag (= danger, no guessing),
  result view, and fields. Hidden commands are skipped (91 commands, 80 shown).
- Not read yet: DAEGON's registry (container `directory`).
- Later, plain app code for apps not declared this way; anything found there is marked "unconfirmed".
Survey only reads. It never calls a workflow (calling one runs it).

Built 2026-12-10, now raw Node: `build/survey/` (`survey.mjs` runs it; `read_workflows.mjs`, `read_specs.mjs`
(which asks `python3 -I` to load the Python specs), `read_control_catalog.mjs`, `make_plugs.mjs`, word lists in
`rules.yaml`). The folders are found by themselves (`tools/connect/find_daegon.mjs`). Today: 75 workflows +
70 specs + 80 Control commands give 829 plugs, 0 errors. (The first, Python run gave 545 plugs from workflows and
specs alone.) Deterministic: plugs sorted by id, no time or live state
inside (whether a workflow is running goes in `report.md` only); two runs gave the same file. Lesson: live state
(running or not) must never go into the plug list, or the same sources give different files.
