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

## Option A: Render (simplest)

1. **Photo storage.** Create a bucket for photos (Cloudflare R2, AWS S3 in Mumbai `ap-south-1`,
   or DigitalOcean Spaces). Make it publicly readable, ideally behind a custom domain such as
   `media.yourdomain.in`. Create a **second, private** bucket for database backups. Create an
   access key that can read and write both buckets.
2. **Deploy.** On render.com: New → Blueprint → choose this GitHub repository. Render reads
   `render.yaml` and creates the database, the website and a daily backup job.
3. **Fill in the settings it asks for:**

   | Setting | Example |
   | --- | --- |
   | `SITE_URL` | `https://pattikonda.in` |
   | `S3_BUCKET` | `pattikonda-photos` |
   | `S3_PUBLIC_URL` | `https://media.pattikonda.in` |
   | `S3_ENDPOINT_URL` | R2: `https://<account>.r2.cloudflarestorage.com`; AWS: leave empty |
   | `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | the bucket access key |
   | `BACKUP_BUCKET` (backup job) | `pattikonda-backups` (private) |

4. **First admin:** fill in `ADMIN_EMAIL` and `ADMIN_PASSWORD` (10+ characters) when the Blueprint
   asks; the account is created on first start. (Or use the Shell tab:
   `python -m app.seed --admin you@example.com "Your Name"`.)
5. **Domain.** Add your domain under the web service's Settings → Custom Domains. Render
   provides the HTTPS certificate.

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
