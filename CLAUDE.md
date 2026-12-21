# CLAUDE.md

The shared instructions for every coding agent live in `AGENTS.md`. Follow them; they are imported below so they load in every session. Don't copy rules into this file; change `AGENTS.md` instead, so the two never drift apart.

@AGENTS.md
@Constraints.md
@ARCHITECTURE_ESSENTIALS.md

## Before you end any turn that changed a file
Update `ROADMAP.md` (status, evidence, new tasks, progress counts, one update-log line). This applies to every change, including docs-only ones. See "Update ROADMAP.md on every contribution" in `AGENTS.md`.

## Claude Code specifics
- For a task that touches more than one package, or anything in "Stop and ask" in `AGENTS.md`, make a plan first and get the user's OK.
- Read `PRD.md` and `ARCHITECTURE.md` by section (search for the heading) rather than loading whole files.
- Before calling a Stellar library API, check its installed types in `node_modules` or the Stellar docs; don't answer from memory.
- Use the in-app browser to check the PWA and demo merchants (`localhost:5173`, `localhost:8787`) after UI changes.
- Run long commands (`pnpm demo`, `pnpm test:integration`) in the background.
- Mirror the current `ROADMAP.md` task in your task list, and use its task ID in commit messages.
