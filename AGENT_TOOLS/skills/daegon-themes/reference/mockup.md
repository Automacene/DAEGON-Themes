# Mockup first

## Mockup first (The designer, 2026-12-10: "the style needs to be figured out before the user ever starts connecting everything")

Every new theme starts with a mockup, and its look is settled with the designer BEFORE any template gets slots, any blueprint
is made or anything is wired:
1. The mockup is a mockup of DAEGON Control (The designer, 2026-12-10: "this needs to be a daegon control mockup"): its real
   sections (stack, machines, services, workflows, functions, containers, logs, registry, secrets, settings) and the
   way you move through them, not a made-up sample screen.
2. Write `<theme>/mockup/`: `tokens.css` (every value as a CSS variable), `kit.css` (every piece, styled only from
   those variables), `index.html` (the shell, classes only, no inline style), `menu.js` (the sample data: real
   section, service, workflow and function names, sample counts), `mockup.js` (draws and navigates; a chosen action
   only says what it would run).
3. Use real names from Survey's plug list and the DAEGON map; never read private data (the real notes, secrets).
4. Show every state the theme has (selected and not, hover, danger armed), either in the screens or on a state sheet.
5. Show it: `preview_start` with `themes-preview`, then
   `http://localhost:8787/<theme>/mockup/index.html` (always `localhost`, never `127.0.0.1`). A file opened straight from disk renders without its
   stylesheets (the pane shows it as a flat snapshot); always use the server.
6. Check before showing: no raw colours, px or ms in `kit.css`; no `style=` in `index.html`; zoom in on titles,
   buttons and states; confirm hover and click by computed style, since a screenshot can catch a fade halfway; test
   every key and a real click. Pointing must only move the highlight (toggle classes): a full redraw on pointing
   replaces the element under the mouse and the click is lost.
7. The designer steers; change only what he names, in the atoms first. The theme's real files (atoms/, molecules/,
   organisms/, templates/) are made from the approved mockup; the mockup's own flat files stay as the reference.
