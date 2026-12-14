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
  atoms/fonts/ the font files typography.css loads with @font-face: woff2 only, each with its license beside it as
               <Name>-OFL.md (or -LICENSE.md); never a font from the internet. A shared theme ships its font so every
               machine draws the same letters (tests: atoms.font.*, security). daegon_terminal: Departure Mono
               (the designer's pick, 2026-12-10).
  molecules/   clusters of atoms ONLY, one piece per file (its CSS, and its TypeScript when it builds an element):
               Text, Caret, Mark, Rule, Key, Required, Default, Limits, Toggle, FieldKind, Values, Locked,
               Scrollbar, PathPart, LogLine, Says, ValueList, Secret
  organisms/   built from smaller components (molecules or organisms), same one-file-per-piece rule: Button (holds
               Mark), Field (Caret, Required, FieldLine), FieldLine, More, MenuRow, Menu, Path, Facts, Fact, Head,
               Keys, KeyHint, Form, Table...
  templates/   screen layouts, one folder each: terminal/ (layout.html with data-slot openings, layout.css, slots.yaml)
  types/       the TypeScript shapes the pieces share (shared.ts); not a level, so its own folder
  generated/   JavaScript built from the TypeScript by build/components/build_components.mjs; never edited
  mockup/      the approved mockup, kept as the reference
```
Rules (The designer, 2026-12-10): tokens are CSS, split by kind; components (molecules and organisms) are TypeScript with their
own small CSS; no big files ("CSS is linear: if I do something, then later do something that negates it, I have to
search thousands of lines for that single piece"); folder names say what they hold (no "kit", "frames", "sockets").
A colour change is one line in `atoms/colors.css`, and every molecule and organism follows.

What a component is built from is declared in theme.yaml, `uses: [Caret, Mark]` (2026-12-10), read from the real
markup (the components sheet and the builder), and the tests hold the CSS to it (reference/testing.md, suite levels):
- a molecule uses nothing; a component holding another component is an organism (that moved Button, Field, FieldLine,
  More up, and Says, PathPart, LogLine, ValueList, Secret down, on 2026-12-10);
- a class belongs to the one component whose rule is about it alone; another component may touch it only when it is
  built from it (Actions may place `.btn`); never sideways, never upward (a molecule never styles a row);
- a state shared by many (the caret showing on a selected line) is said once, in the component that shows it
  (`Caret.css`: `.is-selected .caret`), not repeated in every parent;
- a component's look for a narrow place is a variant class it owns (`Facts.css`: `.facts-stacked`), chosen by the
  builder; the template never reshapes a component, it only places it.

Motion and sound follow the same pattern (The designer, 2026-12-10: "you predefine the small atom-like animations... a list
of animation types, animation times... everything is atomized and built up like that"). In daegon_terminal: the
times in `atoms/durations.css` (fast 90ms, medium, slow, the stagger step between list rows, blink), the curves in
`atoms/easings.css` (standard, enter, exit, linear, steps), the movement types in `atoms/animations.css` (`@keyframes`
fade-in, fade-out, rise-in, blink, with no time or curve inside; reduced motion sets every duration to 0ms, in
durations.css since 2026-12-10, so every duration value lives in one file).
A molecule or organism combines one of each. Sound would follow it too (one `--sound-<event>` atom per event,
components name only the event), but no theme has sound: The designer, 2026-12-10, "we don't need sounds", so none is built.
