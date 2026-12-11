# Survey

Reads a DAEGON app and writes its **plug list**: every action (a button that runs a workflow), every input (a field
that feeds one of its inputs) and every readout (one of its outputs), as JSON objects. Reads only; it never calls a
workflow, because calling one runs it.

Run: `python3 -I survey.py` (from this folder). Writes:
- `output/daegon_plugs.json`: the plug list. Sorted by id, no timestamps or live state in it, so the same sources
  always give the same file (checked 2026-12-10: two runs, identical file).
- `output/report.md`: counts, the guesses to review, the errors, and how many workflows are running now.

First run, 2026-12-10: 75 workflows and 70 service specs gave 545 plugs (75 actions, 177 inputs, 293 readouts),
0 errors. 8 actions marked dangerous by name; 23 shapes guessed from a field's name.

| File | Job |
|---|---|
| `survey.py` | runs the steps below in order, writes the two files |
| `read_workflows.py` | reads each `.daegon` file: inputs, outputs, steps, services |
| `read_specs.py` | reads each service spec: what each operation does and what each field means |
| `make_plugs.py` | turns one workflow into its plugs, with ids, labels, shapes and danger |
| `rules.json` | the words Survey uses to guess shapes, danger and labels (edit here, not in code) |

Where it reads (defaults; change with `--workflows`, `--specs`, `--out`):
- `<drive>/daegon/home/workflows/added/*.daegon`
- `<drive>/daegon_services/specs/*.py`

Not read yet: DAEGON's registry (container `directory`) and DAEGON's own services; plain app code.

Error codes: `SV_E1` folder missing, `SV_E2` workflow unreadable, `SV_E3` not a workflow file, `SV_E4` spec failed
to load. A bad file is listed in the report; it never stops the run.

## One plug, from the real output

```json
{"id": "workflow.add_note.input.text", "plug": "input", "shape": "text", "shape_basis": "type",
 "type": "string", "required": true, "default": null, "source": "workflow:add_note", "label": "Text",
 "says": "What the note says, in the operator's words", "feeds": "workflow.add_note.run"}
```
- `shape_basis: "type"` means Survey chose `shape` from the type the workflow file declares (`string` gives text,
  `list` gives list); `shape_basis: "name"` means from a word in the field's name (`folder` gives address). Shapes
  declared in the sources would replace both.
- `danger` on an action is a guess from words in its name (`delete`, `clear`, `revoke`...); the word list is in
  `rules.json`.
