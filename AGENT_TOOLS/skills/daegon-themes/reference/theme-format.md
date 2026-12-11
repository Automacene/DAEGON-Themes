# A theme's folders and atoms

## A theme's folders: one per atomic level (The designer, 2026-12-10, set in stone)

The designer: "atoms are the basic building blocks; molecules are clusters of atoms; organisms are complex systems containing
atoms and molecules. If I have buttons in atoms but have to change a colour, it doesn't make sense." Tokens are the
atoms. Nothing sits in a level it does not belong to.
```
daegon_<name>/
  theme.yaml, README.md
  atoms/       the tokens, CSS only, one small file per kind: colors.css, typography.css, spacing.css, sizes.css,
               durations.css, easings.css, animations.css; main.css only imports them (no values in it).
               Every value lives in exactly one file.
  molecules/   clusters of atoms, one piece per file: its CSS (Button.css) and, when it builds an element, its
               TypeScript (Button.ts). Button, Field, Caret, Mark, Text, Rule, Key.
  organisms/   built from atoms and molecules, same one-file-per-piece rule: MenuRow, Path, Menu, Facts, Head, Keys...
  templates/   screen layouts, one folder each: terminal/ (layout.html with data-slot openings, layout.css, slots.yaml)
  types/       the TypeScript shapes the pieces share (shared.ts); not a level, so its own folder
  generated/   JavaScript built from the TypeScript by AGENT_TOOLS/builder/build_components.mjs; never edited
  mockup/      the approved mockup, kept as the reference
```
Rules (The designer, 2026-12-10): tokens are CSS, split by kind; components (molecules and organisms) are TypeScript with their
own small CSS; no big files ("CSS is linear: if I do something, then later do something that negates it, I have to
search thousands of lines for that single piece"); folder names say what they hold (no "kit", "frames", "sockets").
A colour change is one line in `atoms/colors.css`, and every molecule and organism follows.

Motion and sound follow the same pattern (The designer, 2026-12-10: "you predefine the small atom-like animations... a list
of animation types, animation times... everything is atomized and built up like that"). In daegon_terminal: the
times in `atoms/durations.css` (fast 90ms, medium, slow, the stagger step between list rows, blink), the curves in
`atoms/easings.css` (standard, enter, exit, linear, steps), the movement types in `atoms/animations.css` (`@keyframes`
fade-in, fade-out, rise-in, blink, with no time or curve inside; reduced motion sets every duration to 0ms there).
A molecule or organism combines one of each. Sound would follow it too (one `--sound-<event>` atom per event,
components name only the event), but no theme has sound: The designer, 2026-12-10, "we don't need sounds", so none is built.
