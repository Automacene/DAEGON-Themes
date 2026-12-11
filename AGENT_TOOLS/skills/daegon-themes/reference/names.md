# The names

## The names (proposed by Claude 2026-12-10; the designer picks, alternatives in the notes doc)

| Name | What it is |
|---|---|
| **Survey** | The script that reads a DAEGON app and writes its plug list |
| **Plug** | One connection between UI and DAEGON. Three kinds: **action** (you press it: runs a workflow), **input** (you type or pick it: feeds a workflow input), **readout** (it shows you something: a workflow output) |
| **Plug list** | Every plug of one app, as YAML entries. Each has a stable `id` built from what it connects to (`workflow.add_note.run`), never from where it sits |
| **Shape** | What a plug carries and a slot accepts: trigger, text, number, yes/no, list, item, state, choice, address |
| **Slot** | A named opening in a template that accepts one shape (`view` accepts a menu or an item). Was "socket" |
| **Template** | A screen layout with slots and no data (`templates/<name>/`). Was "frame" |
| **Atoms** | The tokens: every colour, size, spacing step, duration, easing, animation type as named CSS values, one file per kind. Was "tokens.json" |
| **Molecules, organisms** | The reusable UI pieces: molecules are built from atoms only (Mark, Key, Says); organisms are built from smaller components (Button, which uses Mark; Menu). Was "kit" |
| **Theme** | One folder `daegon_<name>`: its atoms, molecules, organisms, templates and theme.yaml. Components are TypeScript checked before building (no network, eval, storage or imports from outside the theme) |
| **Theme library** | The public repo of themes (this repo) |
| **Blueprint** | The NixOS-style YAML of the whole app: every screen as a tree, and what each connects (its action, inputs, readouts, by plug id). Generated; names no theme or template |
| **Check** | Uses the plug list as the checklist: every plug placed once (or once in all commands when it moved there), known, wired to the right screen; navigation a tree; the theme's template and its required pieces present |
| **Builder** | Reads the blueprint, takes the chosen theme's pieces, draws the screen |

Rule behind plug and slot: a plug only goes into a slot of the same shape.
