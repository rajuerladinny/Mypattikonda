# Putting Pattikonda online

One Docker container serves the website, the API and WhatsApp share previews. It needs a
PostgreSQL database and, for photos, an S3-compatible bucket.

## Try it free first (Render free plan)

`render.free.yaml` sets up a free test site in one go:

1. Sign in to [render.com](https://render.com) with GitHub.
2. **New → Blueprint** → choose this repository → set **Blueprint path** to `render.free.yaml`.
3. Fill in the three settings it asks for:

   | Setting | What to enter |
   | --- | --- |
   | `SITE_URL` | The address Render shows for the service, e.g. `https://pattikonda-test.onrender.com` (you can add it after the first deploy) |
   | `ADMIN_EMAIL` | Your email; this becomes your login at `/admin` |
   | `ADMIN_PASSWORD` | At least 10 characters |

4. Wait for the first deploy (a few minutes), then sign in at `/admin`. You can delete
   `ADMIN_PASSWORD` from the service's Environment settings afterwards; your account stays.

The test site includes labelled **SAMPLE** shops, prices and events so every page has content
(`SEED_DEV_SAMPLE`). Free-plan limits, from Render's docs at the time of writing:

- The site **sleeps after 15 minutes** without visitors; the next visit takes about a minute.
- The free database is **deleted after 30 days** (14 more days to upgrade) and has no backups.
- There is **no permanent disk**: uploaded photos disappear when the site restarts, unless you
  add the S3/R2 photo settings below.
- No daily backup job.

When you're ready to launch, create a new Blueprint from `render.yaml` (paid plans) instead; don't
use the test database for real data.

## Option A: Render + Neon + Cloudflare R2 (how mana-ooru.com runs)

The website and a nightly backup job run on Render (Starter plan, Singapore). The database is a free
Neon project. Photos and backups are in Cloudflare R2. The domain's DNS is on Cloudflare.

1. **Storage (Cloudflare R2).** Two buckets: `manaooru-photos` (public through the custom domain
   `media.mana-ooru.com`) and `manaooru-backups` (private, no public access). One API token with
   **Object Read & Write** on those two buckets only. Note the S3 endpoint
   (`https://<account id>.r2.cloudflarestorage.com`), the access key ID and the secret.
2. **Database (Neon).** neon.tech → New project: Postgres 16 or 17, region **AWS Asia Pacific
   (Singapore)**. Then **Connect** → turn **off** "Connection pooling" → copy the connection string
   (`postgresql://…neon.tech/…?sslmode=require…`). Migrations need the direct connection, not the
   pooled one. Keep it private: paste it only into Render.
3. **Deploy.** render.com → New → **Blueprint** → choose this repository. Render reads `render.yaml`
   and creates the website and the backup job (no Render database).
4. **Fill in what the Blueprint asks for:**

   | Setting | Value |
   | --- | --- |
   | `DATABASE_URL` (website **and** backup job) | the Neon connection string from step 2 |
   | `SITE_URL` | `https://mana-ooru.com` |
   | `S3_BUCKET` | `manaooru-photos` |
   | `S3_PUBLIC_URL` | `https://media.mana-ooru.com` |
   | `S3_ENDPOINT_URL` (website and backup job) | the R2 endpoint from step 1 |
   | `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` (both) | the R2 token's keys |
   | `BACKUP_BUCKET` (backup job) | `manaooru-backups` |
   | `ADMIN_EMAIL` / `ADMIN_PASSWORD` | the first admin; 10+ characters; created on first start |

   Leave `SENTRY_DSN`, `ANDROID_PACKAGE` and `ANDROID_CERT_SHA256` empty for now. `S3_REGION=auto`,
   `SECRET_KEY` and `DATA_KEY` are set by the Blueprint. Copy `DATA_KEY` somewhere safe once
   (website → Environment): it encrypts blood donor details and must never change.
5. **Check it runs** at the `https://<service>.onrender.com` address Render shows: the home page
   loads, `/api/health` answers, and you can sign in at `/admin`.
6. **Domain.** Website → Settings → **Custom Domains** → add `mana-ooru.com` and `www.mana-ooru.com`.
   In Cloudflare → DNS, add the records Render shows: `CNAME @ → <service>.onrender.com` and
   `CNAME www → <service>.onrender.com` (replace the old `www` record), both **DNS only (grey
   cloud)** so Render can issue the HTTPS certificate. Wait until Render shows both as Verified.
7. **Photo and backup test.** Upload one photo in the editor and open it: the address should start
   with `https://media.mana-ooru.com/`. Then backup job → **Trigger run** and check that a
   `backups/pattikonda-….dump` file appears in `manaooru-backups`.

## Option B: Your own server (VPS)

```bash
git clone <this repo> && cd Mypattikonda
export SECRET_KEY=$(python3 -c "import secrets; print(secrets.token_urlsafe(48))")
export POSTGRES_PASSWORD=<a strong password> SITE_URL=https://pattikonda.in
docker compose up -d --build
docker compose exec app python -m app.seed --admin you@example.com "Your Name"
```

Put Caddy or nginx in front for HTTPS. Without S3 settings, photos stay in the `media` volume;
back that volume up too. Schedule `docker compose exec app python -m app.backup` daily with cron.

## After the first deploy

- Sign in at `/admin`, add editors under **Users**, and check **News → feeds** for errors.
- Submit `https://<your domain>/sitemap.xml` in Google Search Console.
- Test a share preview by pasting a shop link into WhatsApp.
- **Restore test:** `pg_restore --clean --no-owner -d "$DATABASE_URL" pattikonda-YYYY-MM-DD-HHMM.dump`
  into a spare database once, so you know backups work.

## Settings reference

| Variable | Default | Purpose |
| --- | --- | --- |
| `ENVIRONMENT` | `production` in Docker | Refuses to start with the default `SECRET_KEY`; adds HSTS |
| `SECRET_KEY` | — | Signs editor sign-in tokens. Long and random. |
| `DATABASE_URL` | — | `postgres://` or `postgresql://` URLs are accepted |
| `SITE_URL` | — | Absolute links in share previews and the sitemap |
| `TRUST_PROXY_HEADERS` | `true` in Docker | Use the visitor IP from `X-Forwarded-For` for rate limits |
| `NEWS_AUTO_REFRESH` | `false` | Refresh headlines every 30 min inside the web process |
| `STORAGE_BACKEND` | `local` | `s3` for object storage |
| `BACKUP_BUCKET`, `BACKUP_KEEP_DAYS` | —, `30` | Where `python -m app.backup` stores dumps, and for how long |
| `SENTRY_DSN` | — | Optional. Error alerts from the server and visitors' browsers (see `docs/LAUNCH.md`) |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | — | Creates this admin on start if the account doesn't exist; never changes an existing one |
| `DATA_GOV_API_KEY` | — | Free key from data.gov.in: fetches Pattikonda mandi prices every 6 hours. Without it, editors upload the Agmarknet CSV under **Prices** |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | generated, site URL | Phone alerts. If unset, a key is generated once and kept in the database. Never change it later: every alert sign-up would stop working |
| `SEED_DEV_SAMPLE` | `false` | `true` adds labelled SAMPLE shops, prices and events once (testing only) |

**On every start** the container runs migrations, then `python -m app.bootstrap`, which adds any
built-in content that's missing (new places to visit, history entries, categories) without
touching anything editors have changed.

**Rate limits** are counted per process. If you run more than one web instance, add matching
limits at your proxy or CDN.
