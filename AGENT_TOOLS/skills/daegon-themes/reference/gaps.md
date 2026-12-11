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
8. The old UI's 6-tab grouping and its stats strip cannot come from the backend: each needs a short hand-written list
   (not built). The left side panel has nothing to show yet.
Settled: themes are data only (the builder strips scripts); the blueprint, plug list and theme each carry a version.
daegon_terminal provides all 42 required pieces (Check: 0 to build, 2026-12-10).

## Open decisions (The designer's; never decide them)

- The final names (table above is a proposal).
- Theme file format v1 was set by Claude 2026-12-10 (reference/pipeline.md) so the theme could be built; the designer may
  change it.
- May a theme cover one required piece with another (input.address drawn as input.text)?
- Which required pieces are not mandatory for a first version of a theme.
