# Run Pattikonda on your own computer

Two ways to do it. Pick one.

| | **A. Docker** (easiest) | **B. Step by step** (for changing the code) |
| --- | --- | --- |
| You install | Docker Desktop and Git | Git, Python 3.12+, Node.js 20+, PostgreSQL 16 |
| Time | About 10 minutes | About 20 minutes |
| Code changes show up | After rebuilding | Instantly (live reload) |

The site works the same either way: English and Telugu, editor screens at `/admin`, tests.

---

## A. With Docker (easiest)

### 1. Install
- **Git**: https://git-scm.com/downloads
- **Docker Desktop**: https://www.docker.com/products/docker-desktop/ (Windows and Mac). On Linux, install
  Docker Engine and the Compose plugin. Open Docker Desktop once and wait until it says "running".

### 2. Get the code
Open a terminal (Windows: **PowerShell**; Mac: **Terminal**) and run:

```bash
git clone https://github.com/rajuerladinny/Mypattikonda.git
cd Mypattikonda
```

The repository is private, so Git asks you to sign in to GitHub. Sign in with your browser, or use
a personal access token as the password (GitHub → Settings → Developer settings → Personal access tokens).

### 3. Start the site
Mac / Linux:
```bash
SECRET_KEY=local-test-key-change-me docker compose up --build
```
Windows PowerShell:
```powershell
$env:SECRET_KEY="local-test-key-change-me"; docker compose up --build
```

The first run downloads and builds everything (5–10 minutes). It's ready when you see
`Uvicorn running on http://0.0.0.0:8000`. Leave this window open.

### 4. Create your editor account
Open a **second** terminal in the same `Mypattikonda` folder:
```bash
docker compose exec app python -m app.seed --admin you@example.com "Your Name"
```
It asks for a password: at least 10 characters (a short sentence works well, e.g. `tomato rain in june`).
Nothing appears on screen while you type; that's normal.

### 5. Open it
- Website: http://localhost:8000
- Editor: http://localhost:8000/admin (sign in with the email and password above)

### Optional: sample shops, prices and events
To see full pages with sample content (labelled SAMPLE, fictional):
```bash
docker compose exec app python -m app.seed --dev-sample
```

### Stop, start again, reset
- Stop: press `Ctrl+C` in the first window (or `docker compose down`).
- Start again later: the same command as step 3. Your data is kept.
- Get the latest code: `git pull`, then step 3 again (keep `--build`).
- Delete everything and start fresh: `docker compose down -v` (**this deletes the local database and photos**).

---

## B. Step by step (for developers)

### 1. Install the tools

| Tool | Windows | Mac (with [Homebrew](https://brew.sh)) | Ubuntu / Debian |
| --- | --- | --- | --- |
| Git | https://git-scm.com/download/win | `brew install git` | `sudo apt install git` |
| Python 3.12 or newer | https://www.python.org/downloads/ (tick **"Add python.exe to PATH"**) | `brew install python@3.12` | `sudo apt install python3 python3-venv python3-pip` |
| Node.js 20 or newer | https://nodejs.org (the LTS version) | `brew install node@20` | https://github.com/nodesource/distributions, or `sudo apt install nodejs npm` if it's 20+ |
| PostgreSQL 16 | https://www.postgresql.org/download/windows/ (remember the password you give the `postgres` user) | `brew install postgresql@16 && brew services start postgresql@16` | `sudo apt install postgresql && sudo service postgresql start` |

Check them (each should print a version):
```bash
git --version
python3 --version     # Windows: python --version
node --version        # v20 or higher
psql --version
```
Optional: [Rust](https://rustup.rs) (`cargo --version`). With it, build the server's text engine once with
`cd wasm/textkit && cargo build --release`: the WhatsApp bot then forgives spelling mistakes, and editors
get duplicate warnings and cross-script lost-and-found matches. Without it the site works with plain matching.

On Windows, if `psql` isn't found, add `C:\Program Files\PostgreSQL\16\bin` to your PATH, or use
the "SQL Shell (psql)" app from the Start menu for step 3.

### 2. Get the code
```bash
git clone https://github.com/rajuerladinny/Mypattikonda.git
cd Mypattikonda
```

### 3. Create the database
The app expects a database user `pattikonda` with password `pattikonda` (local only; it's in
`backend/.env`). Run these SQL commands as the PostgreSQL admin user:

- **Linux:** `sudo -u postgres psql`
- **Mac:** `psql postgres`
- **Windows:** open "SQL Shell (psql)" and press Enter at each prompt, typing your `postgres` password at the end

Then paste:
```sql
CREATE USER pattikonda WITH PASSWORD 'pattikonda';
CREATE DATABASE pattikonda OWNER pattikonda;
CREATE DATABASE pattikonda_test OWNER pattikonda;
\q
```
(`pattikonda_test` is only for the automated tests.)

### 4. Set up the server (backend)
Mac / Linux:
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
alembic upgrade head
python -m app.seed --admin you@example.com "Your Name"
```
Windows PowerShell:
```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
copy .env.example .env
alembic upgrade head
python -m app.seed --admin you@example.com "Your Name"
```
If PowerShell says running scripts is disabled, run
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once, then activate again.

`alembic upgrade head` creates the tables. `app.seed --admin` adds the built-in content (categories,
places to visit, history, schemes, towns) and your editor account; it asks for a password of at least
10 characters.

Optional sample content (fictional shops, 30 days of SAMPLE prices, events). Never run this on the live site:
```bash
python -m app.seed --dev-sample
```

Start the server:
```bash
uvicorn app.main:app --reload
```
Check http://localhost:8000/api/health shows `{"ok":true}`. Leave this terminal open.

### 5. Start the website (frontend)
Open a **second** terminal in the `Mypattikonda` folder:
```bash
cd frontend
npm install
npm run dev
```
Open **http://localhost:5173**. The editor is at http://localhost:5173/admin.
Changes you make to the code appear immediately in the browser.

### 6. Run the tests
In the backend terminal (with `.venv` active):
```bash
pytest -q
```
All tests should pass (137 at the time of writing). They use the `pattikonda_test` database and wipe
it each run, so never point them at real data. Check the website code with `npm run build` in `frontend`.

### Every day after that
Terminal 1:
```bash
cd Mypattikonda/backend
source .venv/bin/activate          # Windows: .venv\Scripts\Activate.ps1
uvicorn app.main:app --reload
```
Terminal 2:
```bash
cd Mypattikonda/frontend
npm run dev
```
After `git pull`, also run `pip install -r requirements-dev.txt` and `alembic upgrade head`
(backend) and `npm install` (frontend), in case something new was added.

### Try it the way it runs online (optional)
Link previews for WhatsApp, the offline mode and push notifications need the built site served by
the backend:
```bash
cd frontend && npm run build
cd ../backend
FRONTEND_DIST=../frontend/dist uvicorn app.main:app      # Windows: $env:FRONTEND_DIST="../frontend/dist"; uvicorn app.main:app
```
Then open http://localhost:8000.

---

## Optional settings (`backend/.env`)

Nothing here is needed to run locally. Add a line only when you want that feature.

| Setting | What it does |
| --- | --- |
| `NEWS_AUTO_REFRESH=true` | Fetch cricket, cinema and trending headlines every 30 minutes |
| `MORNING_PUSH=true` | Send the 7 am "Good morning Pattikonda" phone alert to people who chose it |
| `DATA_GOV_API_KEY=...` | Fetch mandi prices automatically from data.gov.in |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` | WhatsApp bot (see `docs/WHATSAPP.md`) |
| `DATA_KEY=...` | Encryption key for blood donor details. Not needed locally; set it once on the live site (see `docs/SECURITY.md`) |

Restart the backend after changing `.env`.

---

## Problems and fixes

| What you see | Fix |
| --- | --- |
| `connection refused` / `could not connect to server` | PostgreSQL isn't running. Linux: `sudo service postgresql start`. Mac: `brew services start postgresql@16`. Windows: start "postgresql-x64-16" in Services. |
| `password authentication failed for user "pattikonda"` | Step 3 wasn't done, or the password differs. Re-run the `CREATE USER` line, or fix `DATABASE_URL` in `backend/.env`. |
| `database "pattikonda" does not exist` | Run the `CREATE DATABASE` lines in step 3. |
| `ModuleNotFoundError: No module named 'fastapi'` | The virtual environment isn't active. Run `source .venv/bin/activate` (Windows: `.venv\Scripts\Activate.ps1`) in `backend`. |
| `Address already in use` / port 8000 or 5173 busy | Another copy is running. Close it, or use `uvicorn app.main:app --reload --port 8001` and start the website with `API_URL=http://localhost:8001 npm run dev`. |
| The website shows "Request failed" everywhere | The backend (step 4) isn't running, or it's on a different port. |
| "Too many wrong passwords. This account is locked…" | Wait 15 minutes and try again, or ask another admin to set a new password in Editor → Users. |
| `Password not accepted` when creating the admin | Use at least 10 characters, not a common password, and not your email name. |
| Docker: `Set SECRET_KEY to a long random value` | You started without `SECRET_KEY=...`; use the command in step A3. |
| `npm install` fails | Check `node --version` is 20 or higher. |
