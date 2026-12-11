---
name: daegon-themes-run
description: DAEGON Themes job - show the work - the one preview server and tab, the builder at localhost:8787, live data from the real DAEGON gateway (as the enrolled operator) or the mock, and what may and may not be run against DAEGON. Use before showing anything in the browser pane, restarting the preview, testing live data, or touching tools/connect or the mock gateway. Routed by the master control (skill daegon-themes).
---

# Show it: the preview and live data

## One preview, one address, one tab (The designer, 2026-12-10)

- The builder lives only at `http://localhost:8787/build/builder/?theme=<theme>` (never 127.0.0.1 in the
  browser: same server, but it shows as a second site). Server: launch entry `themes-preview`
  (`node build/builder/serve.mjs 8787`).
- A page-file change (HTML, CSS, JS, YAML) needs only a reload of that tab. Only a change to the server's own code
  (`serve.mjs`, `tools/connect/`) needs `preview_stop` + `preview_start themes-preview`; then close the tab it
  replaced, since `preview_start` opens a new one.
- Never start the mock by hand: the server starts it on 8790 only when the real DAEGON cannot be reached.
- Before ending a turn: `preview_list` shows only `themes-preview`, and `tabs_context` shows one tab.

## The test browser is not the preview

The behaviour, visual and webkit suites start their own preview server on a free port with their own mock gateway
(`tests/lib/browser.mjs`, DAEGON_CONNECT=mock), drive a headless Chromium, and stop both when the run ends (the
runner always exits). They never touch 8787, the preview tab or the real gateway. If a stray `serve.mjs` or
`mock_gateway.py` on another port outlives a run, it is a test leftover: stop that one only.

## Live data (tools/connect/, automatic)

- `find_daegon.mjs` finds DAEGON's folders, the gateway and the key; `auto.mjs` picks the real gateway, else the mock,
  else none; the status line at the top right names which.
- Sign-in is as this account's ENROLLED DAEGON OPERATOR only (`~/.config/daegon/operator` + `operator-cert.pub`, from
  `daegon keys enrol`), signed by plain `ssh-keygen`. Never a DAEGON Control installation key, the stick's or the
  computer's. Never work around a security check: stop and tell the designer.
- Reads (GET) are fine. Never press an action (stop, restart, deploy, remove) against the real DAEGON while testing:
  ask the designer first. Actions may be tested against the mock.
- The live service list only shows what runs: missing services mean DAEGON is not running them (see `daegon_diagnose`),
  not a builder bug.

## Looking at a change

Move with the arrow keys, or click a menu line found with `find`; take a screenshot; zoom on the component that
changed; check hover and selected by computed style (a screenshot can catch a fade halfway). Tell the designer what he will
see before he looks.
