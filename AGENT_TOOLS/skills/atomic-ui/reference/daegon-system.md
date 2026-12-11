# DAEGON's design system: the real tokens, components and look

Read before building any UI for DAEGON (DAEGON Control's restyle, the desktop, DAEGON-Themes). Taken from the code on
2026-12-10 (`<drive>/DAEGON_Control/ui/src/design/`) and from
`<drive>/DAEGON-Themes/STYLING_AND_UI.md` (the full style guide: read it for anything not here).
When the code and this file disagree, the code wins: re-read the file named.

**DAEGON_Control is not our repo.** Only `ui/src/design`, `ui/src/screens` and `ui/public/design` are ours to
restyle, and a hook (`daegon_control_lock`) guards the rest. From DAEGON-Themes or any other project: read it, copy or
describe what you need, never edit it.

## Where things are

| What | File |
|---|---|
| Tokens | `design/tokens/index.ts` (`ref`, `sys`, `wire`, `canvas`, `size`, `space`, `clear`, `type`, `motion`, `shape`, `assets`) |
| Sound tokens | `design/tokens/sounds.ts` (`sounds` event map, `soundLevel`, `soundFolder`) and `design/SOUND.md` (the sound style guide; read all 201 lines before touching sound) |
| Fonts | `design/tokens/fonts.ts` (`loadFonts`), files in `public/design/fonts/` (Oxanium 300 to 600) |
| Play a sound | `design/sfx.ts`: `play(event)`, `soundOn()`, `setSoundOn()` |
| New words | `design/strings.ts` (`dt(key)`); words the old UI has come from `t()` |
| Which look shows | `design/switch.ts`: `console` (new, default), `classic` (old, the baseline), `gallery`; F8 flips |
| Gallery | `npm run dev` in `DAEGON_Control/ui` (port 3000), open `?design=gallery&view=<name>` |
| Layer rules | `design/README.md` |
| Restyle parity checks | `design/checks/` (`form-parity.mjs`, `read-parity.mjs`), `screens/control/PARITY.md` |

## Layer 0: tokens (the values a theme changes)

- Colour roles (`sys`): `ground` #121314, `groundDots`, `water.{centre #1a2c37, middle #0f171c, edge #07080a}`,
  `card` #08090a, `overlay`, `rule`, `text.{body, strong, label (teal), muted (grey), onAccent}`,
  `action` orange #f77c5d (the ONE main action on a screen), `state.{fine pale #b9f8fa, working cyan #28d4e8,
  trouble red #ff3b3b, waiting grey #757b7c}`, `link` cyan, `inset.{control, field}`, `veil`.
- `space`: xs 4, sm 8, md 16, lg 24, xl 32, xxl 48 (8 px grid). Within a group sm or md, between groups lg or more.
- `type`: Oxanium; weights 300 to 600; sizes micro 10, label 11, button 11.5, small 12, main 13, body 13.5, lead 15,
  item 17, verdict 18, heading 24, title 26, figure 88, display 112; tracking label 0.13em, button 0.08em;
  line height 1.45.
- `size`: every button 40 high (`control.main`), fields 32; card 450 x 78; area card 480 x 96; stage head 84,
  row 56, strip 56 (open 148), panel 380, margin 26, rail 48; log 7 rows of 24; scroll bar 10 with a 4 thumb.
- `motion`: 300 ms, `cubic-bezier(0.65, 0, 0.35, 1)`, and `motion.ease(t)` for JavaScript. No other duration.
- `shape`: cut sizes, `line` 1.5, `lineStrong` 2.6, `lineError` 1.8, `hairline` 1.
- `wire`: flow, unreached, blocked, error, pending, trace, speed 150 px/s, the cell symbol where a line arrives.
- `canvas`: zoom, depth blur and opacity above and below, drift, sea (10 lights, 50 specks).
- Sound events: hover, click, action, toggle, open, close, dive, rise, slide, type, submit, success, error, warning,
  appear, remove, trace, glitch.

## The catalog: search here before building anything

**Atoms** (`design/atoms/`)
- `Button` (kinds main, plain, quiet; main is orange with the cut corner), `IconButton`, `CopyButton`
- `Text` (pick a variant for what the words are for, never a size), `Label`, `Rule`, `Input`, `TextArea`
- `StateMark` (state picture + colour + words), `KindMark` / `ToolMark` (what kind of thing), `Lock` (cannot be
  pressed), `Changed` (flash over something that just changed)
- `Wire` (line between things), `CutFrame` (box with the top-right corner cut, outline follows the cut)
- `SweepFill`, `SweepInk` (the hover fill and the dark words under it), `useSweep`
- Behaviour: `useSize`, `ticker` (`useTick`, `useBreath`: the ONE ambient clock, 20 fps), `focus`
  (`FocusProvider`, `useFocusNode`, `useFocusWire`), `geometry`, `shapes`, `scrollbars` (the one scroll bar)

**Molecules** (`design/molecules/`)
- Cards: `IconCard` (one thing: kind block, name, sub line, state tile, strip), `AreaCard` (one part of DAEGON)
- Buttons: `ButtonRow` (EVERY group of buttons), `Choices` (one marked = Enter), `Toggles` (pick one of a few),
  `RailButton` (quick-access column)
- Forms: `Field` (label, input, hint or reason)
- Lists and facts: `ListRow`, `MarkRow` (markable, e.g. to remove), `PaneRow`/`PaneGroup` (two-pane window's left
  side), `Fact` (label + value), `Statistic` (label, bar, ok/total), `Parts` (what a thing is made of)
- Errors: `ErrorOutline` (on the canvas), `ErrorText` (inside a window), `Failure` (what, where, what to do),
  `Glitch` (wraps anything in trouble)
- Text: `Log` (fixed-height terminal box), `Typed` (typed out), `SourceCode` (.daegon coloured)
- Navigation: `Breadcrumb`, `FileTabs`, `Leaving` (marks a way out to another part)
- Header pieces: `Brand`, `ActivityLine` (what the system is doing)

**Organisms** (`design/organisms/`)
- `Canvas` (the water and the levels, `WireLayer`, `CanvasNote`), `Header`, `AddressBar`, `SidePanel`
  (`PanelSection`), `CommandStrip`, `Key` (legend), `Timeline`, `HistoryLine`, `RoomFacts`, `Verdict`, `Birth`
- Windows: `Window` (the base: dims the screen, Escape closes), `FormWindow`, `ConfirmWindow`, `ProgressWindow`
  (every action gets a visible reaction), `JoinWindow`, `LaunchWindow`, `PaneWindow` (two panes), `SkillsWindow`

**Templates** (`design/templates/`)
- `Shell`: the frame under every screen (water ground, dots, type, fonts).
- `Stage`: the control screen. Slots `label`, `header`, `address`, `canvas(inset)`, `panel`, `strip`,
  `stripOpen`, `hint`, `controls`, `keyPanel`, `windows`, `rail`.
- `Readout`: installer and uninstall (steps on top, readout left, picture right, fixed button foot).
- Add a template only when a new kind of screen cannot be one of these three.

**Pages** (`screens/`): `control/ControlScreen` (Stage), `installer/Installer` and `uninstall/Uninstall` (Readout),
`intro/Intro` (Shell), `gallery/Gallery` (Shell).

## The look's rules (all from the designer; keep them)

- One meaning per colour: orange = the one action, red = trouble, pale/cyan/teal/grey = information. Never colour
  alone: The designer is colour blind; trouble also glitches, states have a mark and words.
- Cut top-right corner ONLY on canvas nodes (icon cards, area cards) and the one main action button. Everything
  else square (`shape` token comment, 2026-11-23). Note: `organisms/Window.tsx`'s header comment still says the
  window "has the large cut corner" and a `shape.cut.window` size exists; check the gallery before relying on either.
- Hover and focus = the sweep (fill from the left over 300 ms, words turn dark), a colour change and a sound. Never
  an outline or box.
- Forms, confirmations and files open in a `Window`, never in the side panel.
- `ButtonRow` for every group of buttons: secondary on the left, the one orange main button last on the right;
  Enter takes it.
- A running log is a fixed box (`Log`); nothing below it moves.
- One place per piece of information. Never fill a zone because it is empty.
- Locked: red lock before the words, red edge, grey words, no sweep, no sound. Chosen: filled pale, dark words.
- Ambient motion runs on the one `ticker`, never a loop per element. Reduced motion: sweeps instant, glitch and
  ambient stop. Blur set once per layer and never animated.
- Screen: a 55-inch TV used as four 1080p quarters, viewed from 0.6 m. Design at 1x, never scaled up.

## How a theme fits (DAEGON-Themes, not built yet)

A theme is a set of token values: `ref`, `sys`, the sound map, maybe `canvas` and `wire`. It never touches an atom.
If a theme needs an atom changed, a token is missing: add the token first. The theme file format is the designer's call
(open question in `DAEGON-Themes/AGENT.md`).
