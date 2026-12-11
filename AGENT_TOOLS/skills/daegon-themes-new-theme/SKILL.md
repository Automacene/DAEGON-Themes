---
name: daegon-themes-new-theme
description: DAEGON Themes job - start a new theme (a folder daegon_<name> at the top of the repo) or settle a theme's look - mockup first, approved by the designer, then the atomic folders, then Check. Use when the designer asks for a new theme, a new look, a restyle of a whole theme, or a mockup. Routed by the master control (skill daegon-themes).
---

# Start a new theme

The designer, 2026-12-10: "the style needs to be figured out before the user ever starts connecting everything". So the look
comes first, and nothing is wired until he approves it. Full rules: the master's
[mockup](../daegon-themes/reference/mockup.md) and [theme-format](../daegon-themes/reference/theme-format.md).

1. Ask only what the look needs, in plain words: what it is for, its mood, any reference the designer has. Look up a named
   reference before building.
2. Make the folder `daegon_<name>/` (lowercase, underscores) at the top of the repo. Never a `themes/` folder.
3. Mockup first, in `daegon_<name>/mockup/`: a mockup of DAEGON Control's real sections, with real names from
   Survey's plug list, every state shown (selected, hover, danger armed). Tokens as CSS variables, pieces styled only
   from them, no inline style.
4. Show it in the one preview tab (skill `daegon-themes-run`). The designer steers; change only what he names, atoms first.
5. When he approves, build the theme's real files from the mockup, one atomic level per folder: `atoms/` (one file
   per kind of token, `main.css` only imports), `molecules/`, `organisms/`, `templates/<name>/` (layout.html with
   data-slot openings, layout.css, slots.yaml), `types/`, and `theme.yaml` with `provides`. The mockup stays as the
   reference.
6. `npm run check`: build what it lists with skill `daegon-themes-build-pieces`.
6a. Its colours pass WCAG AA before the designer sees the mockup as final (`node tests/run.mjs --suite contrast --theme
   daegon_<name>` names each failing pair and the nearest passing colour; failing contrast fails the theme). Pick
   the palette with the designer from passing values; never loosen the rule.
6b. `npm test` on it: every suite, the browser ones included. Then show the designer the six screens the visual suite draws;
   only after he approves the look, `node tests/run.mjs --suite visual --theme daegon_<name> --approve` makes them
   the approved screenshots (`tests/fixtures/visual/daegon_<name>/`).
6c. A theme from someone else: `npm run scan -- <their folder>` first, before anything of it is opened or run.
7. Nothing inside the theme points outside it. A brand word never goes in a theme: brand slots are filled from the
   app's brand file.
8. Write it down: a dated line in the master's `reference/log.md`.
