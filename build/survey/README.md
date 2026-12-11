# Survey

Reads a DAEGON app and writes its **plug list**: every action (a button that runs a workflow or a gateway command),
every input (a field that feeds one of them) and every readout (one of their outputs), as YAML entries. Reads only; it
never calls a workflow, because calling one runs it.

Run, from the repo root: `node build/survey/survey.mjs`. Writes:
- `output/daegon_plugs.yaml`: the plug list. Sorted by id, no timestamps or live state in it, so the same sources
  always give the same file.
- `output/report.md`: the plug counts per kind and per shape, the 49 actions marked dangerous, the 20 fields whose
  shape was guessed from their name, the 120 fields no spec describes, the errors, and how many workflows are running
  now (running or not is kept out of the plug list and shown only here).

Last run, 2026-12-10: 75 workflows, 70 service specs and 80 Control commands gave 829 plugs (155 actions, 301
inputs, 373 readouts), 0 errors. 49 actions are marked dangerous: 41 Control commands carry the catalog's own confirm
flag, and 8 workflows are guessed from their name.

| File | Job |
|---|---|
| `survey.mjs` | runs the steps below in order, writes the two output files |
| `read_workflows.mjs` | reads each `.daegon` file: inputs, outputs, steps, services |
| `read_specs.mjs` | reads each service spec: what each operation does and what each field means (it asks `python3 -I` to load the Python spec files) |
| `read_control_catalog.mjs` | reads the gateway's command catalog (the newest cached copy): group, summary, kind, confirm flag, result view, fields, and where each command sits in the tree of things |
| `make_plugs.mjs` | turns one workflow or one Control command into its plugs, with ids, labels, shapes and danger |
| `rules.yaml` | the word lists Survey uses to guess shapes, danger and labels (edit there, not in code) |

Where it reads: `tools/connect/find_daegon.mjs` finds the folders by itself. To use other ones, pass
`--workflows DIR`, `--specs DIR`, `--out DIR` and `--catalog FILE`, or set `DAEGON_WORKFLOWS` and `DAEGON_SPECS`.
- the workflows folder: `*.daegon` files
- the specs folder: `*.py` files
- the command catalog the `daegon` command caches in `~/.cache/daegon/commands/` (the newest file)

Not read yet: DAEGON's registry (container `directory`) and plain app code.

Error codes, each listed in the report: `SV_E1` folder missing, `SV_E2` workflow unreadable, `SV_E3` not a workflow
file, `SV_E4` spec failed to load, `SV_E5` no Control catalog cached, `SV_E6` catalog unreadable, `SV_E7` not a DAEGON
app (refused: no `.daegon` workflow files and no command catalog). `SV_E8`: a run that found any error does not replace
the plug list; the last good one is kept and the report says why. (A missing catalog once overwrote the good list
with 545 plugs instead of 829, which is why.)

## One plug, from the real output

```yaml
- id: workflow.add_note.input.text
  plug: input
  shape: text
  shape_basis: type
  type: string
  required: true
  default: null
  source: workflow:add_note
  label: Text
  says: What the note says, in the operator's words
  feeds: workflow.add_note.run
```
- `shape_basis: type` means Survey chose `shape` from the type the workflow file declares (`string` gives text,
  `list` gives list); `shape_basis: name` means it chose from a word in the field's name (`folder` gives address);
  `catalog` means the gateway's catalog said it.
- `danger` on a Control command is the catalog's confirm flag (`danger_basis` says so). On a workflow it is a guess
  from words in its name (`delete`, `clear`, `revoke`...); the word list is in `rules.yaml`.
