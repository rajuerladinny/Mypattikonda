# Working on Mana Ooru

Read [project context](docs/PROJECT_CONTEXT.md) and the relevant part of the [delivery plan](docs/PRODUCT_ROADMAP.md). Check the current branch and recent PRs before starting. For planned work, pick the first unfinished item unless the user gives a different priority.

- Follow [CONTRIBUTING.md](CONTRIBUTING.md). Reuse the existing town, language, routing and search helpers. Preserve draft visibility, owner corrections and offline behaviour.
- For a new route, check frontend registration, town routing, server route metadata, reserved names and direct-load browser tests.
- Use synthetic fixtures. Keep credentials, database archives, personal contacts and precise user positions out of commits and logs.
- Test the affected paths and follow the [release checklist](docs/RELEASE_CHECKLIST.md). Describe checks actually run, known gaps and any migration or rollback needs in the PR.
- Update the relevant milestone and append concise evidence to [progress](docs/PROGRESS.md). Distinguish merged, deployed and verified work. Keep generated review files in sync with their generator.

Also read [CLAUDE.md](CLAUDE.md) if it is not already loaded. Its code map, owner rules and gotchas apply to every agent, not only Claude.

## Handoff between AI tools

This project is worked on from more than one coding agent (Claude Code, Codex). `HANDOFF.md` in the repo root is how one picks up where the other stopped. It is git-ignored: never commit it.

**When you start:** if `HANDOFF.md` exists, read it, then run `git status`, `git diff` and `git log --oneline -5`. If the notes and the code disagree, trust the code and say so. Continue from "Next steps" unless the user asks for something else.

**While you work:** rewrite `HANDOFF.md` after each finished step, and before any long-running task. Do not wait for the end: a usage limit can stop the session without warning. Keep it under 60 lines, replace old notes instead of appending, and never put secrets or personal data in it.

Use this layout:

```markdown
# Handoff
Updated: <date, time, tool> | Branch: <branch>

## Goal
## Done
## In progress (files touched, what is half-finished)
## Decisions (and why)
## Checks run (command and result; say what was not run)
## Next steps (first one specific enough to start at once)
## Blockers or questions for the owner
```
