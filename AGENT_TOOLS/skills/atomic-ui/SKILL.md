---
name: atomic-ui
description: The designer's atomic methodology for building any UI in code - tokens, atoms, molecules, organisms, templates, pages - with the rules that make it work - every change made at the lowest layer that owns it so it spreads up to everything built on it (a colour change is a token change), no inline styling anywhere components are used (screens only assemble existing components), existing components reused unchanged, a missing look becomes a token, variant or new component at the lowest layer. Use EVERY time you create, edit, restyle or fix a UI component, button, card, panel, window, screen, page, layout, theme, colour, spacing, font, motion or sound in code (React, TSX, HTML/CSS, Svelte, Vue, any framework), in DAEGON Control, the DAEGON desktop, DAEGON-Themes, moto_pace or any other project - including "make the button orange", "fix the spacing", "add a panel", "build this screen". Not for wireframing or reviewing (ui-design-iterate, ui-ux-review); those hand their result to this skill when it becomes code.
---

# Atomic UI: how every UI is built in code

The designer's method, taken from Brad Frost's atomic design and built for real in DAEGON Control's restyle
(`DAEGON_Control/ui/src/design/`). It applies to every project, not only DAEGON. For DAEGON's actual tokens,
components and look, read [reference/daegon-system.md](reference/daegon-system.md) before building anything for DAEGON.

## Why: themes (the point of all of it)

The goal is DAEGON Themes (`<drive>/DAEGON-Themes`, notes in its `NOTES/` folder; the full
system and its vocabulary are in the skill `daegon-themes`): a public theme library. The app reads it, the user
picks a theme, and every screen takes that look. The design system exists so that a NEW THEME IS EASY TO MAKE.
Three separate layers make that work (the Grafana and Discourse approach), in the daegon-themes names:
1. **The kit** (atoms to frames, the method below): how things look and behave, built only from **tokens**. A
   **frame** is this skill's template, with named **sockets**, each accepting one **shape**.
2. **The blueprint** (NixOS-style YAML): which **plug** (a button that runs a workflow, a field that feeds an input,
   a readout that shows an output) goes in which socket. **Survey** finds the plugs. It changes content, never the UI.
3. **The theme**: token values only (colours, type, spacing, motion, shapes, sounds). Swapping it restyles
   everything, with no kit piece edited.

Every rule below serves that. A raw value, an inline style or a one-off look is a piece a theme cannot reach, so
the chosen theme would not apply there. Build so that swapping the theme file is enough. The theme file format,
and whether the blueprint also controls layout, are the designer's decisions: ask, do not decide.

The DAEGON Control look described in `reference/daegon-system.md` is NOT the look DAEGON Themes will use (The designer,
2026-12-10: a new, simpler UI). Use that file for how the method was applied there, not for colours or style.

## The six layers

The designer's definition (2026-12-10, set in stone): atoms are the basic building blocks, the TOKENS; molecules are clusters
of atoms; organisms are complex systems of atoms and molecules. A button is a molecule (colour + typography + spacing),
never an atom: then a colour change is one token, and every button follows.

| # | Layer | Holds | May use |
|---|---|---|---|
| 1 | Atoms | the tokens: every colour, font, size, spacing step, duration, easing, animation type, shape, sound, as named values. CSS only, one small file per kind (colors.css, typography.css, spacing.css, sizes.css, durations.css, easings.css, animations.css...; main.css only imports them) | nothing |
| 2 | Molecules | clusters of atoms, each one recognisable element: button, field, label, mark, rule, icon, text style | atoms |
| 3 | Organisms | complex pieces of atoms and molecules, up to whole regions: menu row, list, header, side panel, window | molecules, atoms |
| 4 | Templates | screen layouts: where the regions go, with named slots and no real data | organisms and below |
| 5 | Pages | real screens: a template filled with real data and wired to the app | templates and organisms |

Form (The designer, 2026-12-10): tokens are CSS; molecules and organisms are TypeScript, one piece per file, each with its own
small CSS beside it; no big files, because CSS is linear and a later rule can silently undo an earlier one. Folders
are named by level (`atoms/`, `molecules/`, `organisms/`, `templates/`), never mixed. When a project has an older
token scheme (DAEGON Control's `ref` and `sys` tiers in `tokens/index.ts`), keep it as it is there; new work uses this.

Motion and sound are atomized the same way (The designer, 2026-12-10: "everything is atomized and built up like that").
Animation is split into its smallest parts, each a predefined list in its own atom file: the times
(`durations.css`: fast, medium, slow, the stagger step between list rows), the curves (`easings.css`: standard,
enter, exit, linear, steps), and the movement types (`animations.css`: `@keyframes` fade-in, rise-in, blink... with
no time or curve inside). A molecule or organism picks one of each (`animation: rise-in var(--duration-medium)
var(--ease-enter)`), so a time, a curve or a movement changes in one place. Sound, when a project has it, is the
same: one `--sound-<event>` atom per interface event (move, choose, back...); components name the event, never a
file. Reduced motion is one switch at the atom level (every duration to 0ms). Add a kind only when something uses it.

**Breathing room** (The designer, 2026-12-10, standing rule): every element always has space between it and the next one, so
nothing is bunched against text or selectable rows (buttons right under a menu were). It is one spacing atom
(`--space-breath`), applied once by the container that stacks things (the template's view area uses it as the gap
between everything it holds), so a new organism gets it without adding its own margins. Pieces do not carry their
own outer bottom margins (that doubles the gap); only inner spacing is theirs. Check it by measuring the gap between
neighbours in the browser, not by eye.

## The rules (these are the point; never relax them)

1. **A change is made at the lowest layer that owns it, so it spreads up.** (The designer, 2026-12-10.) Changes propagate
   upward: everything built on a layer inherits what changes in it.
   - A colour, size, spacing, timing, shape or sound change is a **token** change. Change the token and every
     component that uses it follows. Never recolour one button, card or screen.
   - How one kind of piece looks or behaves (every button's hover, every card's strip) is an **atom or molecule**
     change.
   - Where regions sit on a screen is a **template** change. What data fills them is a **page** change.
   - Never patch a higher layer to hide a fault in a lower one. Find the owner and fix it there.
2. **No inline styling where components are used.** (The designer, 2026-12-10.) UI code takes from the components that
   exist; it is reusable. A page, template, organism or molecule never writes `style=`, a raw colour, a px value
   or a timing. It places components and passes them props and variants. A look is defined once, inside the one
   component that owns it, from tokens. If a page needs a look that no component gives, that look is a new
   variant or a new component at the lowest layer, shown in the gallery first, then used.
3. **Use existing components unchanged.** Search the layers bottom up before building. No look-alikes, no copies
   with one tweak, no extra frames or wrappers around a component to restyle it. Need a variation: add a prop or
   variant to the component itself, so every use can have it.
4. **Each layer uses only the layers below it.** An atom never imports a molecule; an organism never imports a page.
   Pages assemble templates and organisms.
5. **No raw values above tokens.** No hex, rgb, px or ms literals in atoms or above. A missing value is a missing
   token: add it to `sys` (or `space`, `size`, `motion`...) with a comment saying what it is for and who decided it.
6. **A new component is shown in every state before any page uses it**: default, pointed at, focused, chosen,
   locked, trouble, empty, loading (the ones that apply). Put it in the project's gallery or storybook.
7. **Restyle, never remove.** A restyled screen keeps every function the old one had. Check it (a parity list).
8. **the designer's decisions in the code are marked "(The designer, date)". Keep them.** Do not redesign them. Mark new ones the
   same way when he makes them.

## The procedure (follow it every time)

1. **Name the change and its owner layer.** Before touching code, write one line: "This is a <colour / one kind
   of piece / region placement / data> change, so it belongs in <tokens / atoms / molecules / organisms /
   templates / pages>, file <path>." If unsure, go lower.
2. **Search bottom up.** Tokens, atoms, molecules, organisms, templates. Open each candidate and its gallery view.
   In DAEGON use the catalog in `reference/daegon-system.md`.
3. **Found it: use it as it is.** Missing a value: add the token. Missing a variation: add a variant to the
   existing component. Missing a component: build it at the lowest layer that can own it, from layers below only,
   styled only from tokens, and show it in the gallery in every state.
4. **Assemble.** A page picks a template, fills its slots with organisms, wires real data. No styling in it.
5. **Sound and motion through tokens.** Every interaction calls the project's sound function with an event name
   (DAEGON: `play("<event>")` from `design/sfx.ts`); components never name sound files. Every transition uses the
   `motion` token.
6. **Check before saying it is done**:
   - run the layer checker on the UI source folder (reads only):
     `python3 -I ~/.claude/skills/atomic-ui/scripts/check_layers.py <ui src folder> --quiet-notes`
     (add `--files <the files you changed>` to check only your change). Your change must add no ERROR and no new
     WARN. It reports: imports that go up a layer, inline styles (ERROR in pages, WARN in components), raw colours,
     px and ms above tokens, pages reaching down past organisms.
   - look at it: the gallery view or a screenshot, every state, and say what the designer is about to see.
7. **Report in one line which layer the change went into and what else inherits it** ("Changed `sys.action`; every
   main button, the Choices mark and the cut-corner cards follow").

## Deciding the layer: quick tests

- Could it be split into smaller visible pieces? No: atom. Yes, and it is one recognisable thing: molecule.
- Is it a whole region someone would name (the header, the side panel, a window)? Organism.
- Does it hold real data or call the app? Page. Only pages do.
- Does it only say where regions go? Template.
- Is it a number, colour, duration, font or sound? Token.

## When existing code breaks these rules

Do not copy the pattern into new work, and do not rewrite old code unasked. In a repo that is not ours (DAEGON
Control outside its editable UI folders) change nothing; copy or describe the design into DAEGON Themes instead.

## Working with the designer on UI

- He is the designer and judges by eye and ear. Build one small step, show it, say what he is about to see,
  then change only what he named.
- Offer real options side by side in the gallery rather than describing them.
- Never rely on colour alone: The designer is colour blind. Every state also has a mark and words; trouble also moves
  (DAEGON: the glitch).

## Sibling skills

- `ui-design-iterate`, `ui-studio`, `ui-recreate-wireframe`: design and wireframe first. When their result becomes
  code, this skill governs the code.
- `ui-ux-review`: grades a finished UI. Its token check (no raw values) is rule 5 here.
- `daegon-ui-workflow`: DAEGON's brief-and-check loop for HTML pages. Built on an older kit (`ui_kit_core`); where
  it disagrees with `reference/daegon-system.md` (it asks for transitions of at least 500 ms, the restyle uses
  300 ms), ask the designer which one applies.
