# Security

How the site protects visitors, editors and private data, and what you must do when you deploy.
Nobody can promise a site "can't be hacked"; the goal is that common attacks fail, mistakes are
limited, and anything that does go wrong can be spotted and undone.

## What the code does

**Editor accounts**
- Passwords are stored as PBKDF2-SHA256 hashes (390,000 rounds), never in plain text.
- New passwords need at least 10 characters and can't be common passwords or contain the email name.
- After 5 wrong passwords or two-step codes, from any address, an account is locked for 15 minutes (on top
  of a limit of 10 tries per 15 minutes per internet address). Wrong emails get the same answers in the
  same time, so attackers can't find out which emails have accounts.
- Two-step sign-in with an authenticator app, plus single-use recovery codes. Recommended for all admins.
- Sign-in tokens expire after 12 hours. Changing a password, switching off two-step sign-in,
  deactivating an editor, changing their role, or pressing **Sign out everywhere** cancels every
  older token at once.
- Editors and admins have different powers; every change is in the activity log and can be undone.
- An editor works for one town. They can't open another town's data, change what other towns show, or see
  other towns' entries in the activity log. `backend/tests/access.txt` lists who may use every address, and a
  test fails when an address is added or changed without updating it.

**Pages and browsers**
- A strict Content-Security-Policy: scripts only from this site (and Google AdSense if switched on),
  no plugins, no framing by other sites, forms only to this site.
- Other headers: no MIME sniffing, no framing (`X-Frame-Options: DENY`), strict referrer policy,
  `Cross-Origin-Opener-Policy`, HSTS in production, and a Permissions-Policy that allows only the
  microphone (voice search) and location (distances) for this site.
- Links typed by editors must start with `http://` or `https://` (no `javascript:` links). React
  escapes all text, and server-rendered text is HTML-escaped.
- Editor, owner and alert API answers are marked `no-store`, so phones and proxies don't cache them.
- `/docs` (the API explorer) is off in production. `/.well-known/security.txt` says how to report a problem.

**Uploads and forms**
- Forms over 2 MB and uploads over 16 MB are refused. The bytes are counted as they arrive, so leaving out
  the size doesn't help. Photos must be real images: JPEG up to 50 megapixels, other formats up to 16
  ("decompression bombs" are refused). They are re-encoded, which strips hidden data and location, one at
  a time and off the main loop, so uploads can't use up the server's memory or freeze the site.
- Every public change has a rate limit (an IPv6 /64 counts as one visitor), and every public form a hidden "honeypot" field for bots. Community posts can't
  contain links, and need an editor's approval before anyone sees them.
- The database is only reached through SQLAlchemy with bound parameters (no SQL injection).

**Private data**
- Blood donors' names and phone numbers, and blood requests' contacts, are **encrypted** (Fernet:
  AES + HMAC) with `DATA_KEY`. Donors are found by a keyed hash of the phone, so even the database
  doesn't hold numbers in clear. They are never in any public page or the activity log. Donors can
  remove themselves completely.
- Shop owner edit links and "manage my post" codes are stored only as SHA-256 hashes. Owner links
  sit after `#` in the address, so they never reach server logs. A new link cancels the old one.
- Owner changes (especially phone and UPI ID) go live only after an editor approves them, so a
  stolen link can't redirect customers' payments.
- The WhatsApp bot checks Meta's signature on every incoming message.
- Visit statistics store counts only: no cookies, IP addresses or visitor IDs.

Tests for all of this: `backend/tests/test_security.py`, `test_permissions.py`, `test_abuse.py`, `test_two_step.py`, `test_round8.py`.

## What you must do when you deploy

1. Set `ENVIRONMENT=production` (the Render blueprints do), a long random `SECRET_KEY` and a long random `DATA_KEY`
   (the Render blueprint generates both). **Never change `DATA_KEY`** afterwards, or donor details
   become unreadable. Keep a copy in your password manager.
2. Serve only over HTTPS (Render does this) and set `SITE_URL` to the `https://` address.
3. Behind a proxy (Render, nginx), set `TRUST_PROXY_HEADERS=true` so rate limits and one-vote-per-person
   checks see the real visitor address. Never trust the *first* `X-Forwarded-For` entry: visitors can
   write anything there. The site believes only `CLIENT_IP_HEADER` (on Render, `true-client-ip`, set by
   its Cloudflare front) or the entry `PROXY_HOPS` places from the end. The server itself no longer
   trusts forwarded headers from any address. **After going live**, open Editor → Account → "Your
   address, as the site sees it" and compare with "what is my IP" on the same device (an IPv6
   address is shown without its second half, on purpose). If it shows
   one address for everyone, fix `CLIENT_IP_HEADER` / `PROXY_HOPS` before relying on votes.
4. Every admin: switch on two-step sign-in (Editor → Account). Give most people the "editor" role, not "admin".
5. Use a **private** bucket for database backups (`BACKUP_BUCKET`), never the public photo bucket.
6. Keep dependencies up to date (Dependabot or `pip list --outdated` / `npm outdated` monthly).
7. Check Editor → Activity weekly for changes you don't recognise.

## If something goes wrong

- Suspect an editor's password leaked: deactivate the account (signs them out everywhere), then
  reset the password and two-step sign-in.
- Suspect `SECRET_KEY` leaked: change it. All editors are signed out; nothing else is lost
  (as long as `DATA_KEY` is set separately).
- A bad change: undo it from Editor → Activity.
- Reports from the public: `/contact`, as listed in `/.well-known/security.txt`.

## Personal details: how long they are kept

- The limits are in `backend/app/retention.py` and `backend/app/retention_people.py`. The clean-up runs at start-up and every 6 hours, in every town. The Privacy page shows the same list.
- A new table with a name, number, address, position or hash needs a rule there, or a reason in `KEPT`. `tests/test_retention_people.py` fails until it has one.
- Backups are kept for 30 days, so something deleted is gone from them about a month later. After restoring a backup, the clean-up runs at the next start and deletes again what was due.
- "Delete my data" requests: `backend/app/my_data.py` finds and deletes everything under a phone number. A new table with a phone number needs a line there; `tests/test_data_requests.py` fails until it has one. Always call the number before deleting.
- Restoring a backup brings back what was deleted by request after the backup was made. The numbers are wiped when a request is closed, so note the open requests before a restore, and tell the admins which days are affected.
- When an editor leaves for good, use **Close account** in the Users tab. "Deactivate" only stops them signing in.
