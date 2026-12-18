---
name: ship-pr
description: Commit, push, open a pull request, watch CI, merge on the owner's instruction and check the Render deploy for Mana Ooru. Use whenever work is ready to hand over or the owner says "merge".
---

# Ship a pull request

1. Clean up: `git checkout -- scripts/__pycache__; rm -f scripts/__pycache__/area_import*.pyc; rm -rf frontend/test-results`
2. Branch (if not already): `git checkout -b claude/<topic>-$(date +%s)`
3. Commit as the owner, **no** Co-Authored-By / Claude-Session trailers:
   `git add -A && git -c user.name=Rajuerladinny -c user.email=13023157+rajuerladinny@users.noreply.github.com commit -qm "<what changed>"`
4. `git push -u origin <branch>`
5. PR body in a scratch file (sections: What changes, Checks; plain words; **no** Claude footer), then:
   `gh api repos/rajuerladinny/Mypattikonda/pulls -f title="..." -f head=<branch> -f base=main -F body=@<file> --jq .number`
6. CI (one call, don't poll in a tight loop):
   `gh api repos/rajuerladinny/Mypattikonda/commits/$(git rev-parse HEAD)/check-runs --jq '[.check_runs[]|"\(.name):\(.status):\(.conclusion)"]|join(" ")'`
   Failed job log: `gh api repos/rajuerladinny/Mypattikonda/actions/jobs/<id>/logs | tail -80`
7. Merge **only** when the owner says so and CI is green:
   `gh api -X PUT repos/rajuerladinny/Mypattikonda/pulls/<n>/merge -f merge_method=merge -f sha=<head sha> --jq .merged`
   For stacked PRs merge in order and re-check the next one is `mergeable`.
8. Deploy: Render service `srv-dcdpsk8473hc739gk3c0` deploys on merge (~2 min; check with the Render MCP `list_deploys`, limit 2).
   Verify live with curl (API needs `-H "X-Location: bengaluru"`) or a Playwright screenshot of https://mana-ooru.com.

Only `gh api` REST works here (`gh pr …` fails). Never force-push.
