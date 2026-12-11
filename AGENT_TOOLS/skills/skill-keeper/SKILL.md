---
name: skill-keeper
description: Keeps the designer's skills current and well organized, and keeps the DAEGON-Themes repo organized (The designer, 2026-12-10 - "nothing is lost" and "well organized in hierarchy and length of code"). Anything new that comes up in watched work (a decision, a name, a rule, a gap, a lesson) goes into that work's skill the same turn; every skill keeps a short SKILL.md with detail in sub-folders and no oversized code files; the DAEGON-Themes repo keeps notes in NOTES/ and each theme as its own self-contained daegon_<name> folder at the top of the repo. Use when creating, editing or reorganizing any skill, when working in DAEGON-Themes, when the skill_keeper hook reminds or stops a turn, or when the designer asks to keep skills current, organized, or to add something to a skill.
---

# Skill keeper

Two jobs, both checked by the hook `~/.claude/hooks/skill_keeper/skill_keeper.py` (settings beside it in
`skill_keeper.json`):

1. **Nothing is lost.** In watched work, anything new goes into that work's skill in the same turn.
2. **Everything is organized.** Skills and the DAEGON-Themes repo follow the layout and length rules below.

## Job 1: keep the skill current

Watched work and its skill (from `skill_keeper.json` `keep_current`):

| Work | Skill |
|---|---|
| DAEGON-Themes (the repo, themes, Survey, plugs, sockets, blueprint, builder) | `daegon-themes` |

When the turn decides, names, finds or learns something that skill does not hold:
- write it in the file the skill's routes name (a master control's SKILL.md says which file holds each kind of thing:
  a name in `reference/names.md`, a gap in `reference/gaps.md`...), and add a dated line to its log
  (`reference/log.md`) with the designer's words where he gave them;
- long explanations go in the repo's notes (`NOTES/`); the skill keeps the short version and points to them;
- say in one line what was added ("added to daegon-themes: themes/ holds one folder per theme").
Nothing new this turn: say so in one line when the hook asks.

To watch more work: add an entry to `keep_current` (skill, skill_file, watch folders, words).

## Master controls (The designer, 2026-12-10)

The designer builds his work around one master control skill per area: a director that routes each moment to the one skill
or reference file it needs, and hooks that fire at the right moments and point only there. For DAEGON Themes the
master is `daegon-themes` (its SKILL.md is the routes table; the same routes as data in its `reference/routes.yaml`,
read by the hook `~/.claude/hooks/themes_router/`); it routes `atomic-ui`, `skill-keeper` and the job skills
`daegon-themes-build-pieces`, `daegon-themes-new-theme`, `daegon-themes-run`. Registered in `skill_keeper.json`
`master_controls`. For a master and the skills it routes the keeper:
- checks the routes are complete: every reference file linked from the master's SKILL.md, every routed skill named
  there and existing, every route in `routes.yaml` pointing at something that exists;
- does NOT count script lines: scripts are run, not read, so a long script costs nothing (splitting it to meet a line
  limit is busy work);
- leaves the per-message line to the master's router (`prompt_by` on the `keep_current` entry), so no two lines say
  the same thing.
A new kind of moment gets a row in the master's table AND an entry in its `routes.yaml`.

## Job 2: keep skills organized

| Rule | Limit (in `skill_keeper.json`) |
|---|---|
| `SKILL.md` holds the essentials: what, when, the rules, the procedure. Detail goes in linked files | 500 lines (Anthropic's guidance for skills) |
| Frontmatter `name` equals the folder name; `description` says what it does and when to use it | 1024 characters |
| Only `SKILL.md` at the top of a skill we make; everything else in `reference/`, `scripts/`, `examples/`, `assets/`, `library/` or `templates/` | strict skills: atomic-ui, daegon-themes and its three job skills, skill-keeper |
| Every file `SKILL.md` links to exists | |
| A code file does one job; split it when it grows (not counted for skills under a master control) | 400 lines |
| A reference doc covers one topic | 800 lines |

Hierarchy: `SKILL.md` -> one level of linked files. A linked file does not send the reader on to a third level.
New skills are global (`~/.claude/skills/<name>/`), never inside a project.

## Job 2b: keep the DAEGON-Themes repo organized

- Top level holds only: `README.md`, `LICENSE`, `.gitignore`, the agreed folders `NOTES/` (every note, ignored by
  git), `AGENT_TOOLS/` (every script, plus copies of the theme skills and hooks for any agent), `.claude/` (local
  tool settings, ignored by git), and one folder per theme.
- `AGENT_TOOLS/mirrors.yaml` lists the skills and hooks copied into the repo (daegon-themes and its three job skills,
  atomic-ui, skill-keeper, the skill_keeper and themes_router hooks). After editing one, run
  `node <drive>/DAEGON-Themes/AGENT_TOOLS/sync_tools.mjs` the same turn; the hook stops a turn
  once when a pair differs.
- `daegon_<name>/` at the top: one folder per theme, never inside a `themes/` folder (The designer, 2026-12-10: "each is a
  self-contained theme", "it gets its own dir/folder"; names are `daegon_<name>`, lowercase with underscores, first
  one `daegon_terminal`). Everything a theme needs (its token values, frames, fonts, sounds, preview) sits inside its
  own folder; nothing in it points outside it (`../`).
- A new top-level folder (for example one per program: survey, check, builder, kit) only after the designer agrees; then add
  it to `root_dirs_allowed` in `skill_keeper.json` and to the `daegon-themes` skill.
- Code files follow the same 400-line limit.

## What the hook does

- On every message in watched work (by folder or by words): a one-line reminder of job 1.
- At the end of a turn: reads which files this session wrote. Stops the turn once, listing what to do, when a watched
  folder changed after its skill was last updated, or when a skill or repo this session touched breaks a rule above.
  The same list never stops a turn twice in one session.
- By hand: `python3 -I ~/.claude/hooks/skill_keeper/skill_keeper.py check <skill folder or repo root>`.
- It only reads. A broken keeper prints `SK_E<n>` and never blocks work.
- Limit (found 2026-12-10): it sees only edits made with the editor (Write, Edit), not files changed by a shell
  command. Edit skills with the editor, so the "skill updated after the work" check sees it.
- It also compares each pair in `AGENT_TOOLS/mirrors.yaml` that the session touched, and asks for `sync_tools.mjs`
  when one differs.

When it stops a turn: fix what it lists, or, for a problem that was there before this session (an old skill's long
script), tell the designer what it found and leave the fix to his say.
