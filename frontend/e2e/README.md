# Browser tests

Playwright tests that open the built site in Chromium, the way a resident or an editor would. They run
on GitHub for every pull request and every change to `main` (the `browser` job in `.github/workflows/ci.yml`).

What they check:

- **pages.spec.ts**: every public page opens, shows a main heading, and has no crash or console error.
  It also checks the Telugu home page and the not-found page.
- **navigation.spec.ts**: tapping links, back and forward, and the search box, at phone and desktop size.
- **flows.spec.ts**: covers these flows:
  - a resident sends a town story, an editor publishes it, and it appears on /stories;
  - a wrong editor password is refused;
  - every editor tab opens;
  - the map shows places;
  - the quiz results screen appears.

## Run them on your computer

They need a fresh database with the sample content, and the server running the built site:

```sh
# database and content (a separate database, not your normal one)
createdb pattikonda_e2e
cd backend
export DATABASE_URL=postgresql+psycopg://pattikonda:pattikonda@localhost:5432/pattikonda_e2e
ADMIN_EMAIL=e2e@example.com ADMIN_PASSWORD=e2e-test-password-123 ADMIN_NAME="E2E Editor" \
  SEED_DEV_SAMPLE=true sh -c 'alembic upgrade head && python -m app.bootstrap'

# build the site and start the server
(cd ../frontend && npm run build)
FRONTEND_DIST=../frontend/dist RATE_LIMITS_ENABLED=false uvicorn app.main:app --port 8001

# in a second terminal
cd frontend
npx playwright install chromium   # once
npm run e2e
```

To run one file: `npm run e2e -- flows`. When a test fails, Playwright saves a screenshot in
`frontend/test-results/`. On GitHub, open the failed run and download **browser-test-report**.

Adding a page to the site? Add its address to the list in `pages.spec.ts`.
