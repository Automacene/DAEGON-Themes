# Repo layout and standing repo rules

## Repo layout (The designer, 2026-12-10)

```
DAEGON-Themes/
  README.md
  NOTES/                 every note: ideas, plans, decisions, guides for the next session (ignored by git)
  build/                 the building scripts (The designer, 2026-12-10: a normal project layout, not "made only in AI")
    survey/              Survey: output/daegon_plugs.yaml (the plug list = the checklist), output/report.md
    blueprint/           the blueprint maker; sources/groups.yaml (arrangement), sources/brand.yaml (the app's brand);
                         output/daegon_control.blueprint.yaml
    check/               Check; required_components.yaml (the 42 pieces every theme must provide); output/report.md
                         and output/to_build.yaml; score.mjs and answer_keys/ (test only)
    components/          build_components.mjs: checks and builds a theme's TypeScript into its generated/
    builder/             draws the blueprint in any theme (http://localhost:8787/build/builder/?theme=...); serve.mjs
  tools/                 the other tools
    connect/             the automatic DAEGON connection (finds DAEGON, signs in as the enrolled operator)
    mock_gateway/        made-up data on the gateway's own paths, for building without DAEGON
    scrub.mjs, scrub_repo.mjs  keep personal words out of the public repo
    yaml_io.mjs          reads and writes every YAML file
    local/               this machine's overrides and the personal words to scrub (ignored by git)
  tests/                 the test suite: run.mjs, suites/, lib/ (shared helpers), fixtures/ (made-up backends, recorded
                         gateway answers, approved screenshots), scan_theme.mjs (scan a theme from elsewhere); output/ is
                         ignored by git (see reference/testing.md)
  .github/workflows/     tests.yml: the checks GitHub runs on every pull request and push
  AGENT_TOOLS/           only what an agent uses (Claude, Codex or another); its README.md is the agents' guide
    skills/, hooks/      copies of the master control daegon-themes, its three job skills, atomic-ui, skill-keeper,
                         and the skill_keeper and themes_router hooks
    sync_tools.mjs, mirrors.yaml  keep those copies the same as the originals in ~/.claude
  daegon_terminal/       one self-contained theme (folders below; format: reference/pipeline.md)
  daegon_<next>/         every further theme, each its own folder at the top
  package.json           npm run all (the build and every test), test, test:quick, watch, preview...; dependency yaml,
                         devDependency playwright
  .claude/launch.json    local tool settings, not in git (git ignores `.claude/`): the one "themes-preview" server
                         (node build/builder/serve.mjs 8787); how to use it: skill daegon-themes-run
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
  time (`tools/connect/find_daegon.mjs`), never written into the repo; `tools/local/paths.yaml` (git
  ignores `tools/local/`) is only an override. The words to keep out are in
  `tools/local/scrub.yaml`; `node AGENT_TOOLS/sync_tools.mjs` cleans the skill copies as it writes them, and
  `node tools/scrub_repo.mjs` (exit 1 when anything is left, `--fix` cleans) runs before every commit.
- A new top-level folder only after the designer agrees; then add it to `root_dirs_allowed` in
  `~/.claude/hooks/skill_keeper/skill_keeper.json` and here.
