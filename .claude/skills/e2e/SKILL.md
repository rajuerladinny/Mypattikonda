---
name: e2e
description: Run Mana Ooru's local Playwright end-to-end tests (starts Postgres, bootstraps data, serves the built frontend on :8001) with compact output. Use before opening a PR or after changing frontend pages.
---

# Local e2e tests

Run one command; it handles the database, data sync, build and server, and prints only the summary and failures:

```bash
scripts/e2e.sh                              # Bengaluru suite (~25 min, run in background)
scripts/e2e.sh bengaluru -g "banner|mini-map" --project=desktop   # a few tests, fast
scripts/e2e.sh pages navigation             # other suites
NO_BUILD=1 scripts/e2e.sh ...               # frontend already built
```

Full log: `$TMPDIR/mana-ooru-e2e/run.log` (read only the part you need).

Tips
- Run the targeted tests first (`-g`, `--project=desktop`); run the whole suite once before the PR.
- Known local-only failure: "pilot sheet preview is reversible…" (~line 379) — it fails on main too; ignore it.
- "apartments found only by name wait for a check" can flake under full-suite load; rerun it alone.
- `ERR_CONNECTION_REFUSED` means the server died (container restart): just run the script again.
- Screenshots for the owner: write a small Playwright script in the scratchpad, `deviceScaleFactor: 2`, 390px wide.
- Never run two test runs at the same time (shared database).
