# Working on Mana Ooru

Read [project context](docs/PROJECT_CONTEXT.md) and the relevant part of the [delivery plan](docs/PRODUCT_ROADMAP.md). Check the current branch and recent PRs before starting. For planned work, pick the first unfinished item unless the user gives a different priority.

- Follow [CONTRIBUTING.md](CONTRIBUTING.md). Reuse the existing town, language, routing and search helpers. Preserve draft visibility, owner corrections and offline behaviour.
- For a new route, check frontend registration, town routing, server route metadata, reserved names and direct-load browser tests.
- Use synthetic fixtures. Keep credentials, database archives, personal contacts and precise user positions out of commits and logs.
- Test the affected paths and follow the [release checklist](docs/RELEASE_CHECKLIST.md). Describe checks actually run, known gaps and any migration or rollback needs in the PR.
- Update the relevant milestone and append concise evidence to [progress](docs/PROGRESS.md). Distinguish merged, deployed and verified work. Keep generated review files in sync with their generator.
