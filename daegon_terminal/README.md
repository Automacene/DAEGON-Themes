# daegon_terminal

The first theme: DAEGON Control as a centered terminal menu. Nothing crazy.

## the designer's brief (2026-12-10)

- A centered terminal menu for DAEGON Control (Pip-Boy-like in how it works, but white text, no green).
- A darker background, near-black, and simple styling.
- Each line is an arrow then text: the selected line shows `>` and turns bright; the others sit dim.
- You move through it: up and down arrows move, the RIGHT arrow chooses, the LEFT arrow goes back (The designer: no Enter
  or Escape). The mouse works too: pointing selects, clicking chooses, clicking a level in the path goes back to it.
- Buttons are outlines by default and fill in on hover or selection; a click goes to what the button is connected
  to (its plug).
- Intentional white space.
- Navigation stays in the chain you came down: go as deep as the app goes and back up the same way; nothing moves you to a place outside that chain (no jumps, no shortcuts, no links elsewhere).
- This theme designs the layout and the look. The system places the UI: which plug goes where comes from the
  generated YAML (the blueprint), so a theme maker only ever touches design.

## The theme files (format 2: one folder per atomic level, the designer 2026-12-10)

- `theme.yaml`: the manifest, which file is which piece, the controls, the marks, the danger second press,
  navigation, and `provides` (which required pieces this theme has).
- `atoms/`: the tokens, CSS only, one small file per kind: `colors.css` (ground #0b0b0c, text #e9e9e6...),
  `typography.css`, `spacing.css`, `sizes.css` (column 680px...), `durations.css` (fast 90ms...), `easings.css`,
  `animations.css` (the movement types: fade-in, fade-out, rise-in, blink). `main.css` only imports them.
- `molecules/`: built from atoms only, one file each: Text, Caret, Mark, Rule, Key, Required, Default, Limits,
  Toggle, FieldKind, Values, Locked, Scrollbar, PathPart, LogLine, Says, ValueList, Secret.
- `organisms/`: built from smaller components (each says which in theme.yaml, `uses:`): Button (`Button.ts` +
  `Button.css`), Field, FieldLine, More, MenuRow, Menu, Path, Fact, Facts, Head, Keys, KeyHint, Form, Table, Logs and
  the other views.
- `templates/terminal/`: `layout.html` (three fixed columns: the centered column with title, status, path, view,
  reply and keys, a left panel and the right detail panel; brand slots made ready but not placed), `layout.css`
  (places regions only), `slots.yaml` (what each slot accepts).
- `types/shared.ts`: the TypeScript interfaces Button.ts imports (Marks, Handlers).
- `generated/`: the JavaScript built from the TypeScript (`node build/components/build_components.mjs
  daegon_terminal`, or `npm run components`); never edited.
See it drawn with the real app: `npm run preview`, then `http://localhost:8787/build/builder/?theme=daegon_terminal`.
Check it: `npm test` (or `npm run watch` while designing).

`mockup/` holds the look, settled before anything is connected. Its `tokens.css` and `kit.css` are the frozen
reference of mockup v2 (their own older names); the theme's values live in `atoms/`. `mockup/pieces/` is the
components sheet and loads the theme's real files:
- `tokens.css`: every colour, size, spacing and timing as a variable (`--ground: #0b0b0c`, `--column: 680px`...).
- `kit.css`: the head, path, menu rows, facts, outline buttons, log lines, states and key hints, from those variables.
- `menu.js`: sample data, DAEGON Control's real sections (stack, machines, services, workflows, functions,
  containers, logs, registry, secrets, settings) with real service, workflow and function names; counts are samples.
- `mockup.js`: draws the menu from `menu.js` and moves through it; a chosen action writes what it would run on the
  reply line; a danger action (stop, down, remove, tidy) asks for a second press. Nothing is called.
- `index.html`: the page shell, classes only.

Open it through the preview server: `http://localhost:8787/daegon_terminal/mockup/`.

## Status

- 2026-12-10: folder created with this brief.
- 2026-12-10: mockup v1 (charcoal panels and boxes, a notes screen) rejected by the designer: not a terminal, and not DAEGON
  Control. Kept outside the repo in the session scratchpad only.
- 2026-12-10: mockup v2: near-black `#0b0b0c`, white text, one monospaced font, a 680 px centered column with
  "DAEGON CONTROL" and the machine status on top, the path (`daegon / services / notes_core`), the menu, the reply
  line, and the key hints at the foot. Checked in the pane: keys, Escape back (keeps the selection), click, danger
  second press.
- 2026-12-10: The designer approved v2's style ("yes thats the correct style"). Added the loop guard and one shortcut line
  (machines / stack-01 / its services) to show a jump.
- 2026-12-10: keys changed (The designer): right arrow chooses, left arrow goes back, Enter and Escape do nothing; mouse
  back added by clicking a level in the path. Tested in the pane.
- 2026-12-10: real theme files made from the approved mockup (format v1). The builder draws all of DAEGON Control
  with it from the generated blueprint. Check: 13 of the 38 required pieces provided; the missing list is in
  check/output/report.md.
- 2026-12-10: navigation corrected (The designer): no depth limit and no jumps; you only ever move one level down or back up
  your own chain. The shortcut line and the depth cap were removed from the mockup and the builder.
- 2026-12-10: rebuilt in format 2 (The designer): atoms are the tokens in CSS files by kind; molecules, organisms and the
  terminal template each in their own folder; Button is TypeScript. Motion split into durations, easings and
  animation types. No sound (The designer: not needed). Tested in the builder: same look, the danger button drawn by Button.ts.
- 2026-12-10: the 28 pieces Check listed as missing were designed on a pieces sheet (`mockup/pieces/`), approved by
  The designer, and moved into their own files: molecules FieldLine, Required, Default, Limits, Toggle, FieldKind, More,
  Values, Locked; organisms Form, MultiValue, ValueList, Table, Logs, Checks, Status, Done, Settings, Secret,
  Working, Error, Offline. New marks: working, add, more, remove, opens, yes, no. Check: 41 of 41 required pieces.
  The builder draws the form pieces now (pick lines, required stars, defaults, yes/no, list values, more options);
  the value and view pieces wait for live data from the gateway.
- 2026-12-10: three fixed columns (centered 680 px column, left panel, right detail panel showing the item in focus);
  key hints centered; brand slots made ready.
- 2026-12-10: hierarchy audit and the test suite: Button, Field, FieldLine and More became organisms (they hold other
  components); Says, PathPart, LogLine, ValueList and Secret became molecules (atoms only); every rule now sits in the
  component that owns it (the caret's selected state said once in Caret, each row owns its locked look, Field owns its
  input's states, Facts owns its stacked variant); reduced motion moved to durations.css; the number field's width is
  a token. The live app's look is unchanged (13 elements x 16 properties compared before and after); the components
  sheet now loads all 45 component files, so it matches the app. Tests: all pass.
- 2026-12-10 (current state): Check passes 42 of 42 required pieces, all test suites pass, and the theme meets WCAG AA
  (dim text `#797975`, lines `#5e5e5b`).
