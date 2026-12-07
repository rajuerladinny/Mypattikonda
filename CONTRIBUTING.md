# Contributing to Mana Ooru

Thank you for helping. Mana Ooru is a town guide for small towns in English, Telugu and Kannada.

## Before contributing

- Use sample data only. Never commit real residents' phone numbers, addresses, photos without permission,
  passwords, API keys or production settings.
- Open an issue describing the problem or idea before a large change.
- Keep changes small and focused, and update the docs when behaviour changes.
- Don't report security problems in public issues. See [SECURITY.md](SECURITY.md).

## Local development

Full instructions for Windows, Mac and Linux are in [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md). In short:

1. Fork or clone the repository and create a branch.
2. You need Python 3.12+, Node 22+ and PostgreSQL 16. Docker Desktop works too: `docker compose up --build`.
3. Backend: `cd backend && pip install -r requirements-dev.txt && alembic upgrade head`.
4. Frontend: `cd frontend && npm install && npm run dev`.
5. Optional sample content for trying the pages locally: `python -m app.seed --dev-sample`. Never run it against
   a real site.

## Checks before a pull request

- Backend tests: `cd backend && pytest -q`
- Frontend type check and build: `cd frontend && npm run build`
- Browser tests: see [frontend/e2e/README.md](frontend/e2e/README.md). Adding a page? Add its address to
  `frontend/e2e/pages.spec.ts`.
- Add tests for bug fixes, and for anything that touches private data, sign-in or editor permissions.

GitHub runs all of these on every pull request.

## Writing text for the site

- Every visible text needs English and Telugu, and Kannada where the page is used in Bengaluru. Translations live
  in `frontend/src/i18n.tsx` and `frontend/src/i18n_kn.ts`.
- Use short, plain words that a first-time phone user understands.
- Facts that change, such as timings, phone numbers and fees, need a source and a "last checked" date. Don't add
  facts you can't source.

## Pull requests

Explain what changed, how you tested it, and any database migration (`backend/alembic/versions/`) or settings
change.

## License

The project uses the Apache License 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE). By opening a pull request,
you agree that your contribution is licensed under the same terms.
