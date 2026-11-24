# Putting Pattikonda online

One Docker container serves the website, the API and WhatsApp share previews. It needs a
PostgreSQL database and, for photos, an S3-compatible bucket.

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

4. **Create the first admin** from the web service's Shell tab:
   `python -m app.seed --admin you@example.com "Your Name"`. You'll be asked for a password.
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

**Rate limits** are counted per process. If you run more than one web instance, add matching
limits at your proxy or CDN.
