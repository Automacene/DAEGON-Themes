# AGENT_TOOLS: the skills and hooks for AI coding agents

For any coding agent (Claude, Codex or another) helping a designer with DAEGON Themes. The project itself is described
in the repo's `README.md`; this folder holds only what an agent uses.

## Start here

`skills/daegon-themes/SKILL.md` is the master control. It routes each moment to the one skill or reference file it
needs (the same routes as data in `skills/daegon-themes/reference/routes.yaml`). Read only what the moment needs.

| Skill | For |
|---|---|
| `daegon-themes` | the master control: routes, hooks, the rules that hold every turn, where new decisions are written |
| `daegon-themes-build-pieces` | building the components Check lists (the build, rebuild, check loop) |
| `daegon-themes-new-theme` | a new theme: mockup first, then the atomic folders |
| `daegon-themes-run` | showing the work: the one preview, live data, what may be run against DAEGON |
| `atomic-ui` | building any UI component the atomic way |
| `skill-keeper` | keeping the skills current and the repo organized |

Before calling any work done: `npm test` passes (`skills/daegon-themes/reference/testing.md`).

## Hooks (Claude Code)

Copy or link each folder in `skills/` into `~/.claude/skills/` and each folder in `hooks/` into `~/.claude/hooks/`,
then register in the Claude settings:

| Event | Command | What it does |
|---|---|---|
| UserPromptSubmit | `themes_router.py prompt` | names the master control and the routes the message calls |
| PostToolUse (`Write\|Edit\|MultiEdit`) | `themes_router.py post` | the route for the edited file; the quick tests after every edit, failures shown with file, line and fix |
| Stop | `themes_router.py stop` | stops once if theme or build files changed after the tests last ran |
| UserPromptSubmit, Stop | `skill_keeper.py prompt`, `skill_keeper.py stop` | keeps the skills current, their routes complete, the repo organized |

Other agents: read `skills/daegon-themes/SKILL.md` as instructions, then only the files its routes name, and run
`npm run test:quick` after each change.

## Keeping the copies current

The originals are edited on the maintainer's machine; after any edit, `npm run sync` (`--check` shows differences).
The copies are written cleaned of personal words, so `--from-repo` is refused while cleaning rules exist. The skills
were written on the maintainer's machine: folder names in them appear as `<drive>/...`; use your own.
