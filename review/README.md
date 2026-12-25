# Mana Ooru Play review

Open /review on the separate review host. Enter the REVIEW_PASSWORD value held in that service’s Render environment. Use fictional records only. The role menu provides resident, merchant, association and association member entry points. The site shows what the Android app shows (`REVIEW_HOST` in `frontend/src/inApp.ts`): no health pages, no clinic role and no editors' screens. Return to /review between roles. End the session and close the private browser window after testing.

## Operating the review service

- Keep this branch separate from the main deployment. Use Dockerfile.review with the repository root as context, the free web service plan, automatic deployment off and /review-health as the health check.
- Configure only REVIEW_PASSWORD with a unique random value of at least 24 characters. Never copy production settings, credentials or private records. Rotation requires a restart. Never include the password or links containing role keys in a commit, support ticket or screenshot.
- PostgreSQL starts in a new local directory and accepts only Unix socket connections. The app initializes from repository content and sample fixtures. All testers on this instance share the same disposable data. Changes disappear on restart. A cold start includes database setup, so allow time for the service to start.
- Startup exercises the password gate, role APIs and logout. Check Render logs for “Review smoke passed”. This does not validate the Android package. Offline caching and outbound integrations are intentionally limited. Avoid external links and phone actions.
- When refreshing the branch from main, recheck the review-specific Dockerfile, initialization and routes before a manual deploy. Preserve the separate URL. Confirm the release and reviewer versions correspond before sending instructions to Play.
