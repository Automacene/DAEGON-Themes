---
name: daegon-themes-build-pieces
description: DAEGON Themes job - build the components a theme still lacks (molecules, organisms, template slots), from Check's list AGENT_TOOLS/check/output/to_build.yaml or the builder's red "missing" marks, then rebuild and run Check until the list is empty. Use when Check reports components to build, the builder marks one missing, or the designer says "build what's missing". Routed by the master control (skill daegon-themes).
---

# Build the missing components (the build, rebuild, check loop)

The designer, 2026-12-10: when a component does not exist, the system shows it and lists it; that list is sent to the agent,
the agent builds it, the UI is rebuilt and checked again. This is that loop.

1. Get the list: `npm run check`, then read `AGENT_TOOLS/check/output/to_build.yaml`. Each entry has `id` (the
   required component, such as `input.pick` or `slot.detail`), `layer` (atom, molecule, organism, template), `for`
   (what it shows), `needed` (how many screens use it) and `where` (the first five of those screens).
2. For each one, read skill `atomic-ui` and the master's [theme-format](../daegon-themes/reference/theme-format.md):
   - build it at the lowest layer that owns it: a look that is only a value becomes an atom; one element a molecule;
     a group of elements an organism; a region of the screen a template slot;
   - one file per component: its CSS (and its TypeScript when it builds an element), only token variables, no inline
     style;
   - reuse existing components unchanged; breathing room (`--space-breath`) between elements.
3. Declare it: add the id to `provides` in the theme's `theme.yaml`, naming the file that draws it. A template slot
   goes in `templates/<name>/slots.yaml` and `layout.html`.
4. After a `.ts` change: `node AGENT_TOOLS/builder/build_components.mjs <theme>`.
5. `npm run check` again. Repeat from step 1 until it says `0 pieces to build` and every test passes.
6. Show it: skill `daegon-themes-run` (the one preview tab). Zoom in on the new component; check hover and selected
   by computed style.
7. Write it down: a dated line in the master's `reference/log.md`; say in one line what was built.

The components sheet `<theme>/mockup/pieces/index.html` draws every component of the theme on one page; add the new
one there too, so the designer can judge it on its own before it is in the app.
