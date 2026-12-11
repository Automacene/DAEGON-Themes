# Controls and navigation

## Controls (The designer, 2026-12-10)

- Up and down arrows move the selection (in a menu and between a thing's buttons).
- The RIGHT arrow chooses (opens a level, presses a button). The LEFT arrow goes back one level.
- Enter and Escape do nothing.
- Mouse as well: pointing selects, clicking chooses, clicking a level in the path goes back up to it.

## Navigation: you stay in the chain you came down (The designer, 2026-12-10)

The designer: an earlier try at navigation shaped like Linux's file system (FHS) let you browse into a folder and end up
somewhere different from where you started, because a branch was not closed off, and opening `.user` or `.bin` was
really opening `home/user` or `home/user/bin` somewhere else. The designer, correcting Claude's first version: "the limit
wasn't me saying put a limit how far down you tunnel. You can go down as far as you want, but you can't move out to
a different file location that wasn't in that navigation chain. That's the whole point." So:
1. Every move is one level deeper (into a child of where you are) or one level back up (to its parent). Clicking a
   level of the path goes back up the same chain. Nothing else moves you.
2. No jumps, no shortcuts, no links that take you to a place outside the chain you came down. If something elsewhere
   matters on a screen, it is shown as information there, never as a way to move.
3. No depth limit: go as far down as the app goes.
4. Every screen has exactly one home (one parent), and no screen is inside itself.
5. Enforced: `checkTree()` in the builder and the mockup refuses any line with `jump` or `link`, a loop, or a screen
   with two homes; Check's "tree" fails the blueprint the same way. Tested 2026-12-10: four levels down
   (`daegon / workflows / notes / add_note`) and back up to `daegon` with the left arrow; a planted line under
   machines leading to services was refused ("leaves the chain").
Claude's first version (a shortcut that replaced the path, and a depth cap of 4) was wrong and is removed.
