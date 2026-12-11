# Repo layout and standing repo rules

## Repo layout (The designer, 2026-12-10)

```
DAEGON-Themes/
  README.md
  NOTES/                 every note: ideas, plans, decisions, guides for the next session
  AGENT_TOOLS/           everything an agent needs (Claude, Codex or another); its README.md is the guide in git
    survey/              Survey: output/daegon_plugs.yaml (the plug list = the checklist), output/report.md
    blueprint/           the blueprint maker; sources/groups.yaml (arrangement); output/daegon_control.blueprint.yaml
    check/               Check; required_components.yaml (the 42 pieces every theme must provide); output/report.md
                         and output/to_build.yaml
    builder/             draws the blueprint in any theme (http://localhost:8787/AGENT_TOOLS/builder/?theme=...)
    connect/             the automatic DAEGON connection (finds DAEGON, signs in as the enrolled operator)
    mock_gateway/        made-up data on the gateway's own paths, for building without DAEGON
    local/               this machine's overrides and the personal words to scrub (ignored by git)
    skills/, hooks/      copies of the master control daegon-themes, its three job skills, atomic-ui, skill-keeper,
                         and the skill_keeper and themes_router hooks
    sync_tools.mjs, mirrors.yaml  keep those copies the same as the originals in ~/.claude
  daegon_terminal/       one self-contained theme (folders below; format: reference/pipeline.md)
  daegon_<next>/         every further theme, each its own folder at the top
  package.json           the raw Node tools' scripts (npm run all, check, score, preview); one package: yaml
  .claude/launch.json    tool settings: the one "themes-preview" server (node AGENT_TOOLS/builder/serve.mjs 8787);
                         how to use it: skill daegon-themes-run
```
- Every theme is its own folder at the TOP of the repo, never inside a `themes/` folder (The designer, 2026-12-10: "it gets
  its own dir/folder"). Named `daegon_<name>`, lowercase with underscores. The keeper checks both.
- Nothing inside a theme folder points outside it.
- Git ignores `NOTES/` (notes stay local) and every AI agent's own folder (`.claude/`, `.codex/`, `.cursor/` and
  others) (The designer, 2026-12-10). So anything an agent needs from the repo goes in `AGENT_TOOLS/`, not in NOTES.
- When a skill or hook in `AGENT_TOOLS/mirrors.yaml` is edited, run `node AGENT_TOOLS/sync_tools.mjs` in the
  same turn (The designer, 2026-12-10: "when you edit a skill, edit those as well so it's always updated"); the keeper hook
  stops a turn once if a copy is out of step.
- No personal information in anything made (The designer, 2026-12-10, standing rule): no the designer, no DAEGON maintainer, no the reviewer, no home
  or drive paths, machine names, home addresses, emails or account names in code, comments, .gitignore, docs, data,
  mockups or commits. Write "the designer", "the DAEGON maintainer", "the reviewer". Machine paths are found at run
  time (`AGENT_TOOLS/connect/find_daegon.mjs`), never written into the repo; `AGENT_TOOLS/local/paths.yaml` (git
  ignores `AGENT_TOOLS/local/`) is only an override. The words to keep out are in
  `AGENT_TOOLS/local/scrub.yaml`; `node AGENT_TOOLS/sync_tools.mjs` cleans the skill copies as it writes them, and
  `node AGENT_TOOLS/scrub_repo.mjs` (exit 1 when anything is left, `--fix` cleans) runs before every commit.
- A new top-level folder only after the designer agrees; then add it to `root_dirs_allowed` in
  `~/.claude/hooks/skill_keeper/skill_keeper.json` and here.
