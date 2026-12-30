# Release and recovery checklist

## Before merging

- [ ] Record user-facing changes in the [changelog](../CHANGELOG.md) with the PR link. For a release, date the entry and compare the previous and current revisions.

- [ ] Identify affected towns, roles, languages, schema changes, new settings and the rollback path. Check the PR diff for sensitive data.
- [ ] Run relevant checks from [CONTRIBUTING.md](../CONTRIBUTING.md). For backend changes run `cd backend && pytest -q` in a configured test environment. For UI changes run `cd frontend && npm run build` and the [browser tests](../frontend/e2e/README.md).
- [ ] For documentation changes verify links, route names, milestone order and claims against the merged code. Record skipped checks explicitly.
- [ ] Check mobile layout, translated text, keyboard navigation, denied location permission, empty results and unavailable data where affected.

## Recovery drill

The recovery job in [CI](../.github/workflows/ci.yml) runs [the synthetic exercise](../backend/recovery_drill.py) against a disposable service. Inspect the job log for the archive size, table count, restore duration and synthetic snapshot age. These timings apply only to the fixture. A private-backup exercise remains separate.

1. Create two disposable PostgreSQL 17 databases in an isolated test environment with no production credentials or outbound jobs. Use separate restore and application roles. Verify the target is empty and belongs to this run. Stop on any uncertainty.
2. Migrate the source and seed synthetic records for two towns, including an edited business and a draft. Capture the migration revision, expected counts by town and sample identifiers.
3. Create a custom-format dump using the backup job. Record its timestamp and size. Inspect the archive catalogue with pg_restore before restoring.
4. Restore into the empty target with error checking enabled. Require a clean exit. Do not use the replacement mode. Fail if the archive cannot be read or the process reports an error, even if some tables exist.
5. Connect as the application role. Compare the revision, counts and edited records. Smoke-test health and nearby reads, town isolation, draft exclusion and a reversible test write.
6. Repeat with an intentionally truncated synthetic copy in another empty target. Assert failure with no success marker. Confirm a nonempty target is refused and its sentinel record survives.
7. Record the tested commit, backup age, elapsed restore time, possible data-loss interval, checks and result. Remove only disposable resources created for the drill. Schedule a separate authorised private-backup exercise before claiming production recovery readiness.

## After deployment

- [ ] Compare the deployed revision with the merged commit. Check /api/health, /api/health/status, canonical redirects and a changed page in the intended town.
- [ ] Confirm the next scheduled run and alarm delivery. The current morning monitor checks backup age up to 30 hours and reported disk usage below 80%.
- [ ] For regressions stop rollout, preserve evidence, and revert to a known compatible build. Review schema compatibility separately before any data recovery.
- [ ] Record observations, unresolved issues and next steps in [progress](PROGRESS.md).
