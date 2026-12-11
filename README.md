# DAEGON Themes

The theme library for DAEGON apps. A designer designs the UI (the look, the layout, how you move through it); the
build puts the app together from the finished backend and draws it in the chosen theme; the test suite checks every
step, from the backend tools to the design. A theme maker never wires anything.

## Who does what

1. Developers build every piece in DAEGON's backend: workflows, services, the gateway's commands.
2. The build turns that backend into the plug list (every connection in the app) and the blueprint (the whole app,
   every screen and what it connects).
3. Designers make the theme. They never touch the backend; developers never touch the look.

The build runs only on a DAEGON app: Survey refuses anything without `.daegon` workflow files or a DAEGON command
catalog (`SV_E7`), and the blueprint maker refuses a plug list that is not a DAEGON app's (`BP_E2`).

## Getting started

Node 22.13 or newer, and a browser. Python 3 only reads the backend's service specs and runs the mock gateway.

```
npm install          # yaml, and Playwright for the browser checks
npm run all          # the build and every test
npm run preview      # then open http://localhost:8787/build/builder/?theme=daegon_terminal
```

Nothing else is set up: the build finds DAEGON on the machine by itself (`tools/connect/find_daegon.mjs`), and the
preview connects to the real gateway as this account's enrolled DAEGON operator, else to the mock gateway with
made-up data, else to none. The status line says which.

## The layout

| Folder | What it holds |
|---|---|
| `build/survey/` | Survey: reads the app's workflow files, service specs and the gateway's command catalog; writes the plug list |
| `build/blueprint/` | the blueprint maker: the whole app from the plug list alone, by rules that hold for any backend (lists in the center, an item's facts in the detail panel, actions as buttons where they act); `organize.mjs` keeps a form only where a button acts on its item, adds something (add, deploy, join) or picks every field from a list, and moves other typing buttons to tools / all commands; `sources/groups.yaml` (five named groups: system, runtime, activity, access, tools, and their order), `sources/brand.yaml` (the app's brand: product, maker line, logo) |
| `build/check/` | Check: the plug list is the checklist; every plug placed and wired, navigation a tree, the theme's template and required components present; writes `output/to_build.yaml`, the components a theme still has to make |
| `build/components/` | checks and builds a theme's TypeScript components |
| `build/builder/` | draws the app from the blueprint in any theme, marks missing components, shows the last test run; `serve.mjs` is the preview server |
| `tools/` | the automatic DAEGON connection, the mock gateway, the personal-word scrubber, the YAML reader |
| `tests/` | the test suite (below); `tests/fixtures/` holds the made-up backends, the recorded gateway answers and the approved screenshots |
| `daegon_<name>/` | one theme each, self-contained: `atoms/` (the tokens), `molecules/`, `organisms/`, `templates/`, `theme.yaml` |
| `AGENT_TOOLS/` | the skills and hooks for AI coding agents that help with this work |
| `.github/` | the checks GitHub runs on every pull request and push |

## How a theme is made

1. **Mockup first.** The look is settled with the designer before anything is connected.
2. **One folder per atomic level.** `atoms/` holds the tokens, CSS only, one file per kind (colors, typography,
   spacing, sizes, durations, easings, animations). `molecules/` are built from atoms only. `organisms/` are built from
   smaller components; each declares what it uses in `theme.yaml`. `templates/` place regions and never style a
   component.
3. **No inline styling.** Every look is a token or a component; screens only assemble existing components.
4. **Required components.** A theme provides one for each kind of information DAEGON shows (42 today). Check lists
   what is missing; build it, rebuild, check again.
5. **DAEGON's rules.** A state is never shown by colour alone; dangerous actions are marked and confirmed; every
   action gets a visible reaction; long text wraps; navigation stays in the chain you came down.

## Tests

`npm test` runs every suite on every theme: the build steps, every token, rule, component, slot and file, a real
browser driving the app, and the tests testing themselves. Each failure names its file and line, what is wrong in
plain words, and how to fix it; `tests/output/report.md` has the full list.

| Suite | Checks |
|---|---|
| build | the TypeScript builds; Survey, the blueprint, Check and the score pass |
| atoms, values | tokens live only in atoms/, one file per kind; no raw colour, size or time anywhere else |
| levels | molecules are built from atoms only, organisms from smaller components; nothing styles a component it is not built from |
| template, inline | templates only place; no inline style anywhere (markup, components, the builder) |
| manifest, builder, outputs | theme.yaml matches the files and is a format the builder reads; the builder draws only with theme components; the plug list and blueprint are whole |
| contrast | WCAG AA, and failing it fails the theme: text 4.5:1 (large 3:1), meaningful lines 3:1, a mark beside every colour state, no motion under reduced motion |
| security | a theme from someone else reaches nothing outside itself: no address, script, network call, storage, eval, hidden character, link, program or blob |
| secrets | no key, signature or session in any file, build output or test output; the connection code never prints one |
| backends | seven made-up backends, each built into a blueprint and held to what it must be; the real blueprint held to an approved hash |
| contract | the mock gateway answers in the same shape as the real one (recorded, scrubbed answers) |
| behaviour | the app in a real browser, driven with the theme's keys: moving, back, double back, fields, required fields, picks, danger, the detail panel, motion, speed with 1000 rows, live data shown, typed names in addresses, workflow runs, answers shown, several picks |
| visual | six screens per theme compared pixel by pixel with the approved look (`--approve` after looking) |
| webkit | the same layout in WebKit (Safari, a macOS window) as in Chromium |
| reader, units, code, repo | unit tests of the CSS reader and the builder's data helpers; every script parses; the repo layout and privacy |
| selftest | about 100 planted mistakes, each caught by the right suite; correct changes no suite fails on |

`npm run test:quick` runs the fast suites in under a second; `npm run watch` reruns them on every save, and the
builder page shows any failure in its corner. `npm run scan -- <folder>` checks a theme from someone else before it
is merged.

Browser checks use Playwright (`npm install` brings it; `npx playwright install chromium webkit`; on Linux WebKit also
needs `sudo npx playwright install-deps webkit`). Without DAEGON on the machine, the suites that need it skip and say
why.

On GitHub (`.github/workflows/tests.yml`), every pull request runs three checks: a contribution from outside may
change only theme folders; every theme is scanned by the scanner from main (a pull request cannot weaken the scan
that judges it); and the whole suite runs. Make the three required checks for main in the repository's branch rules.

## Privacy

Nothing personal goes into the repo: no names, home or drive paths, machine names, addresses or emails.
`npm run scrub` checks every file git would publish (the repo suite runs it too).
