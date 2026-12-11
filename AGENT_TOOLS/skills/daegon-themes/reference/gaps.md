# Known gaps and open decisions

## Known gaps (from the notes doc)

Current list, as told to the designer 2026-12-10:
1. Our workflows' shapes are guessed: workflow files only say `string`, `list`, `int`, so a folder path and a
   paragraph both look like text (ontology gap g22). Control's commands are better described.
2. Our workflows have no danger flag: guessed from words in the name (8, such as `clear_notes`). Control's commands
   have the catalog's confirm flag, so theirs is exact.
3. No short button labels for workflows: made from the name ("Add note"); specs only have long spoken descriptions.
4. A renamed workflow changes its plug ids; Check reports them missing, but there is no "this used to be called" link.
5. Live data reads work (the builder signs in as the enrolled operator and shows real lists and facts), but no
   action has been run against the real DAEGON yet, and the old UI's live activity panel (the gateway's event
   stream) is not built.
6. Control's results are one blob: the catalog says how a result is drawn (table, logs, record), not which fields it
   holds, so each command gets one "result" readout.
7. Survey reads the cached catalog (2026-11-30); a newer gateway needs that cache refreshed. DAEGON's registry is not
   read.
8. Grouping is built: five named groups (system, runtime, activity, access, tools) from `sources/groups.yaml`, a short
   hand-written list. Only the old UI's stats strip is not built (it needs its own short list). The left side panel
   has nothing to show yet.
Settled: themes are data only (the builder strips scripts); the blueprint, plug list and theme each carry a version.
daegon_terminal provides all 42 required pieces (Check: 0 to build, 2026-12-10).

## Open decisions (The designer's; never decide them)

- The final names (table above is a proposal).
- Theme file format v1 was set by Claude 2026-12-10 (reference/pipeline.md) so the theme could be built; the designer may
  change it.
- May a theme cover one required piece with another (input.address drawn as input.text)?
- Which required pieces are not mandatory for a first version of a theme.

## Coming from the backend side (heads-up, 2026-12-11)

The reviewer: every level of DAEGON's tree will be readable and writable by path as JSON or YAML (/daegon.json,
/daegon/test.json, ...), with GET, PUT, PATCH, POST and DELETE; some paths will refuse delete; the coordinating service
or CLI is not settled yet. When it exists, Survey should read the plug list straight from the tree instead of joining
the command catalog, the service specs and the workflow files. What each path should say about itself for the
generated UI to stay predictable: its children (and which part is a name), the methods it allows and refuses, its
fields with type, required, default and choices, which list a name field picks from, a label and one-line
description, whether an action needs confirming, and named actions like `:stop`. Workflows would then get their own
run path, and the builder's test-command route (from_blueprint.js `viaTest`) can go. Nothing built for it yet.
