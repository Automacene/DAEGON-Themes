# The test suite (`tests/`)

The designer, 2026-12-10: "a full suite of tests to test the entire process from building to designing ... need a way to
know when styles were done inline rather than as single components or tokens ... a full test suite that runs with
the build process on everything", and "you need to actually create the fail of it so that tests are for sure set up
correctly ... find the error and start refining the tests around that error until it's reliable".

## Running it

| Command | What runs |
|---|---|
| `npm run all` (= `npm test`) | the build (Survey when DAEGON is on this machine, the blueprint, the components, Check, the score) and every suite, on every theme |
| `npm run test:quick` | every suite not marked slow: atoms, values, levels, template, manifest, inline, builder, outputs, reader, units, secrets, security, contrast; what the watch and the editor hook run |
| `npm run watch` | quick again on every save in a theme, build/, tools/ or tests/; the builder's test panel follows it |
| `node tests/run.mjs --theme NAME` / `--suite NAME` / `--json` | one theme, one suite, or JSON for tools |
| `node tests/run.mjs --suite visual --approve` | take what is drawn now as the approved look (only after looking at it) |
| `npm run scan -- <folder>` | scan a theme from someone else, anywhere on disk, before it is merged (security, values, inline, manifest) |

Themes tested: every `daegon_<name>/` at the top of the repo, and only those (the designer, 2026-12-10: "it should only
be the one"; a second test-only theme, daegon_plain, was removed). Never add a test theme without asking.

Output: the console (each failure as file:line, what is wrong, the fix; each skip with its reason),
`tests/output/report.md`, and `tests/output/results.yaml` (read by the builder's test panel, bottom left, every 3 s).
Exit code 1 on any failure. Warnings never fail a run. Screenshots that changed land in `tests/output/visual/`.

Without DAEGON on the machine (a GitHub runner, a designer's laptop), the suites that need its plug list or command
catalog are SKIPPED with the reason (`tests/lib/daegon_data.mjs`): build from DAEGON, outputs, contract, behaviour,
visual, webkit. Nothing of DAEGON's own (its command catalog, the names of the services on this machine) is ever
copied into the repo to fake them.

## The suites (one file each in `tests/suites/`, one case per item)

| Suite | What it holds the work to |
|---|---|
| build | the TypeScript builds and its generated JS was current; full run: Survey, blueprint, Check, score pass |
| atoms | only tokens in atoms/, one file per kind with its prefix (--color-, --type-, --space-, --size-, --duration-, --ease-), each defined once, main.css only imports, movement types hold no time |
| values | no raw colour, size or time in molecules, organisms or the template; every token named exists; no tokens defined there |
| levels | each component's `uses:` in theme.yaml: a molecule uses nothing (atoms only), an organism uses smaller components; its file is in its level's folder; every class has one owner; a component touches another's class only if built from it; a rule repeated in 3+ files is said once |
| template | layout.html and slots.yaml agree; no script, style or handler in the markup; the template only PLACES components (margins, size, its grid place), never their look or insides |
| manifest | theme.yaml lists every component file and each exists; its format is one the builder reads (`FORMATS` in load_theme.js, now 2; the builder refuses others with BL_E6); provides names real things and required pieces; the components sheet loads every component; nothing points outside the theme |
| inline | no style= or <style> in any theme or builder page, no element.style / setAttribute("style") / cssText in components or the builder, no stray stylesheet; mockups only warn |
| builder | every class the builder draws belongs to a theme component; every slot it fills is in the template |
| outputs | every plug whole and unique, every blueprint screen whole, Check lists nothing left to build |
| reader | unit tests of the CSS reader every suite stands on (known input, exact output) |
| units | unit tests of the builder's data helpers (live.js: names, states, paths, facts, one-item lists) |
| code | every .mjs/.js parses, every .py compiles, every .yaml loads, every failing script names its error codes |
| repo | the agreed top-level layout, no personal words, agent copies in step |
| security | a theme from a stranger reaches nothing outside itself: no address or remote font/image/import, no script, handler, iframe, form or base tag, no network call, storage, eval, innerHTML, window[...] trick or native bridge, no hidden right-to-left or zero-width character, no base64/hex blob, no symbolic link, hidden file, program or executable, no file whose bytes lie about its type, no unknown theme.yaml key or YAML tag, README links https only and honest; size limits |
| secrets | no private key, SSH signature or certificate, session value or token in any published file, build output or test output; the connection code never prints a key, signature or session |
| contrast | WCAG AA, and failing it FAILS the theme (The designer, 2026-12-10: "use the gold standard for best practices"): every text colour on its background 4.5:1 (3:1 for large text), every meaningful line (field, button, focus, state) 3:1, each state and danger has a mark so colour is never alone, every duration is 0 under reduced motion; it says the nearest passing colour. Decorative lines and inactive controls only warn (WCAG exempts them) |
| backends | 7 made-up backends (`tests/fixtures/backends/`: notes, inventory, settings, tags only, files, devices, items nothing lists) each built into a blueprint and held to its expect.yaml and to 9 properties (tree, forms, placed, reads, picks, detail, danger, organized, commands): a tree; forms only behind buttons; every action placed once at each of its paths (placed also allows a command to have moved to all commands); reads never forms; picks only from readable lists; detail panels; danger marked; organized (a screen asks for typing only where it acts on its item or adds to its list, anything else runs at once, no empty screen); commands (all commands holds every command exactly once with all its fields and nothing filled in); each rule is proven by breaking a good blueprint; the real blueprint is held to an approved hash (`tests/fixtures/golden.yaml`, `node tests/suites/backends.mjs --approve`) |
| contract | the mock gateway answers in the same shape as the real one: 39 real answers recorded and scrubbed (`tests/fixtures/gateway/real/`, `node tests/fixtures/gateway/record.mjs`, GETs only, local only), keys and types compared three levels deep, and the builder's helpers run on both; 12 planted mock mistakes must be caught |
| behaviour | the app in Chromium, driven with the theme's own keys: down, up round the end, choose opens, back to the same line, one back goes one level, back twice to the start, fields take two presses and keep their text, required fields named and marked, a pick opens its list and fills its field, danger needs a second press and disarms after the theme's time, the detail panel follows the selection, the entering motion only when a screen opens, nothing animates under reduced motion, 1000 rows open in under 1.5 s and a move redraws in under 150 ms, the builder's test panel stays inside an 800x380 window, a fixed screen shows the facts it read, a list whose items open nothing shows rows that stay put, a typed name fills its {param} in the command's address (secrets set to secrets/<name>), a workflow runs through `workflows/<file>:test` with integration true and its inputs as JSON text, a command's answer shows in the detail panel until the next move, two picks for a field of several names give "a, b", no error logged. Every one of these has a selftest plant that undoes its fix |
| visual | 6 screens per theme (start, a list with its detail panel, the selection moved, an item, a form, an armed dangerous button) compared pixel by pixel with the approved look in `tests/fixtures/visual/<theme>/`; more than 0.1% changed fails and saves what was drawn. Approved looks are made on the designer's machine (fonts differ), so GitHub skips them |
| webkit | the same screens in WebKit (Safari, a Tauri window on macOS): every template region in the same place within 2 px, nothing wider than the window. Skipped until WebKit's libraries are installed: on Linux `sudo npx playwright install-deps webkit` |
| selftest | the tests test themselves: about 100 planted mistakes (one per rule, in every suite, browser suites included, each planted in a scratch copy the test browser serves) must each be caught by the right suite; correct changes must fail nothing; an untouched copy must pass. Contrast is judged by what a plant ADDS to the untouched copy's failures |

## On GitHub (`.github/workflows/tests.yml`)

Every pull request and push to main runs three checks: **gate** (someone who is not a maintainer may change only
`daegon_<name>/` folders), **security** (every theme folder scanned by the scanner from MAIN, never the pull
request's own copy, so a pull request cannot weaken the scan that judges it), and **tests** (the whole suite; the
DAEGON-dependent suites skip there). No write access, no secrets, installs without package scripts. Make the three
required checks for main in the repository's branch rules (Settings, Rules), so nothing merges past them.

## Adding a test (failure first)

1. Write the mistake first: add a plant to `MUST_CATCH` in `tests/suites/selftest.mjs` (the file, the change, the
   suite that must catch it), and run `node tests/run.mjs --suite selftest`: it must FAIL ("did NOT catch").
2. Write or tighten the rule in that suite until the plant is caught, with a message that names the file, the line,
   what is wrong in plain words, and the fix.
3. Add the correct version to `MUST_PASS` if the rule could fire on good work, and run the selftest again.
4. Run `npm test`: everything passes. A new rule that fails the real theme means the theme has that mistake: fix the
   theme, never the rule, unless the rule was wrong.
5. One line in `reference/log.md`.
For a browser suite, the plant names the one case it must break (the fifth item in MUST_CATCH), so the selftest does
not run the whole suite for each plant. Plants that are not text edits (a symbolic link, a file mode) use `DO(fn)`.
Found this way on 2026-12-10: the CSS reader read a value after `@import` lines as part of the import (fixed, now a
reader unit test); the template check fired on an HTML comment (fixed); the components sheet loaded 11 component
files fewer than the app (fixed, now a manifest test); the real gateway answers a read of one service as a list
holding it, so every item's own detail panel was empty (fixed with `oneRecord`, now a units test, proven by planting
the old behaviour back); a pick field read its list with nothing on screen, so the page gave no reaction (fixed: it
shows "reading…" like every other read); the blueprint said an item could be picked from a list nothing can read, and
an item screen said the pick fills the list buttons' several-items name too (both fixed in build/blueprint, now firm
expectations in tests/fixtures/backends, proven by putting the old code back).

Warnings: none are left, and none may be (the designer, 2026-12-10: "warnings should be treated as such but fix them
as well"). A warning never fails a run, but a theme is not finished while one shows: the contrast suite's notes on
decorative lines and inactive controls are fixed in the theme too (daegon_terminal's lines are 3:1). The designer, 2026-12-10: "get rid of the warnings and just use the animations instead of not using
them at all": every token has a use (rows rise in staggered when a screen opens, the detail panel fades in when the
item changes, buttons ease in and out, an armed button fills slowly, working fades in evenly, reduced motion sets
durations to --duration-instant, the not-connected notice sits --space-xxl lower). A new unused token shows as a
warning again: use it or remove it.

## The editor hook

`themes_router.py post` runs `npm run test:quick` after every edit to a theme, build/ or tests/, and puts any failure
in front of the agent with its file, line and fix (and "all quick tests pass again" once fixed).
