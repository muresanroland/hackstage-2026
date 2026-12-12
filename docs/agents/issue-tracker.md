# Issue tracker: Beads

Issues and specs for this repo live in Beads, a local issue database under `.beads/`. Use the `bd` CLI for all operations; never edit `.beads/` by hand. Add `--json` when parsing output.

## Conventions

- **Create an issue**: `bd create "<title>" --type <task|bug|feature|epic> --labels <a,b> --body-file -` with the body on stdin (heredoc). Prints the new id.
- **Read an issue**: `bd show <id>` and `bd comments <id>`.
- **List issues**: `bd list --status open --json`, with `--label` / `--type` filters. `bd ready --json` lists only issues with no open blocker.
- **Comment on an issue**: `bd comment <id> "..."` (or `--stdin`).
- **Apply / remove labels**: `bd label add <id> <label>` / `bd label remove <id> <label>`.
- **Close**: `bd close <id> --reason "..."`.

**PRs as a request surface: no.** Beads has no pull requests.

## When a skill says "publish to the issue tracker"

Create a Beads issue with `bd create`.

## When a skill says "fetch the relevant ticket"

Run `bd show <id>` and `bd comments <id>`.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single epic with **child** issues as tickets.

- **Map**: an epic labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. `bd create "<effort>" --type epic --labels wayfinder:map`. Find it with `bd list --type epic --label wayfinder:map`; the `--type epic` filter is needed because children inherit their parent's labels.
- **Child ticket**: `bd create "<question>" --parent <map-id> --labels wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). List with `bd children <map-id>`.
- **Blocking**: `bd dep add <blocked-id> <blocker-id>`. A ticket is unblocked when every blocker is closed.
- **Frontier query**: `bd ready --parent <map-id> --unassigned --json`; first result wins.
- **Claim**: `bd update <id> --claim`, the session's first write.
- **Resolve**: `bd comment <id> "<answer>"`, then `bd close <id> --reason "resolved"`, then append a context pointer (gist + link) to the map's Decisions-so-far with `bd update <map-id> --body-file -`.
