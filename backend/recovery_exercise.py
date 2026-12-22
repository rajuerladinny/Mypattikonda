"""Full recovery exercise: lose the database, bring the site back from its backup, and time it.

    EXERCISE_PG=postgresql://user:password@localhost:5432/postgres python recovery_exercise.py

It needs a throwaway PostgreSQL server (only this machine, or the CI service) and a login that may create databases.
It makes two of its own, exercise_live and exercise_new, with the site's real public place lists and made-up people,
and removes them at the end. It never reads the live site, its database or its backups. recovery_drill.py covers the
ways a restore must fail; this one covers the whole way back, as docs/INCIDENTS.md describes it.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from time import monotonic, sleep
from urllib.parse import urlsplit

import psycopg
from psycopg import sql

ROOT = os.environ.get("EXERCISE_PG", "")
PORT = int(os.environ.get("EXERCISE_PORT", "8099"))
LIVE, NEW = "exercise_live", "exercise_new"
PAGES = Path(__file__).parent.parent / "frontend" / "dist"  # the built web pages, when there are any
ADMIN = {"email": "admin@example.com", "password": "a sample exercise password 1"}
DONOR, ASKED = "9000000011", "9000000012"


def url(name: str) -> str:
    return urlsplit(ROOT)._replace(path="/" + name).geturl()


def env(name: str) -> dict:
    return {**os.environ, "DATABASE_URL": url(name), "SECRET_KEY": "exercise-secret", "DATA_KEY": "exercise-data-key", "RATE_LIMITS_ENABLED": "false",
            "ADMIN_EMAIL": ADMIN["email"], "ADMIN_PASSWORD": ADMIN["password"], "ADMIN_NAME": "SAMPLE Admin", "NEWS_AUTO_REFRESH": "false",
            "BACKUP_BUCKET": "exercise", "BACKUP_KEEP_DAYS": "30", **({"FRONTEND_DIST": str(PAGES)} if PAGES.exists() else {})}


class Bucket:
    """A folder in place of the private backup bucket."""

    def __init__(self, folder: Path):
        self.folder = folder

    def upload_file(self, path, bucket, key):
        shutil.copyfile(path, self.folder / Path(key).name)

    def download_file(self, bucket, key, path):
        shutil.copyfile(self.folder / Path(key).name, path)

    def list_objects_v2(self, **_):
        return {"Contents": [{"Key": "backups/" + p.name, "LastModified": datetime.fromtimestamp(p.stat().st_mtime, timezone.utc)} for p in self.folder.iterdir()]}


def backup_job(name: str, bucket: Bucket, restore: bool = False) -> str:
    """app.backup as the nightly job runs it, with the folder in place of the bucket."""
    os.environ.update(env(name))
    from app import backup
    from app.config import get_settings

    get_settings.cache_clear()
    return backup.restore_latest(client=bucket) if restore else backup.run(client=bucket)


class Site:
    """The website, started the way Render starts it (backend/Dockerfile)."""

    def __init__(self, name: str, log: Path):
        self.name, self.log = name, log

    def __enter__(self):
        began = monotonic()
        with self.log.open("ab") as out:
            for step in (["alembic", "upgrade", "head"], [sys.executable, "-m", "app.bootstrap"]):
                subprocess.run(step, check=True, env=env(self.name), stdout=out, stderr=out)
            self.process = subprocess.Popen(["uvicorn", "app.main:app", "--port", str(PORT)], env=env(self.name), stdout=out, stderr=out)
        for _ in range(240):
            if self.process.poll() is not None:
                raise SystemExit(f"the site stopped while starting: {self.log.read_text()[-1500:]}")
            try:
                if ask("/api/health")[0] == 200:
                    break
            except OSError:
                pass
            sleep(0.25)
        else:
            raise SystemExit("the site did not start within a minute")
        self.seconds = monotonic() - began
        return self

    def __exit__(self, *_):
        self.process.terminate()
        self.process.wait(20)


def ask(path: str, body=None, token: str | None = None, town: str = "pattikonda", method: str | None = None) -> tuple[int, object]:
    headers = {"X-Location": town, "Content-Type": "application/json", **({"Authorization": f"Bearer {token}"} if token else {})}
    req = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", headers=headers, method=method, data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw, code = r.read(), r.status
    except urllib.error.HTTPError as e:
        raw, code = e.read(), e.code
    try:
        return code, json.loads(raw)
    except ValueError:
        return code, raw.decode(errors="replace")


def sign_in() -> str:
    code, got = ask("/api/admin/login", ADMIN)
    assert code == 200, got
    return got["token"]


def counts(name: str) -> dict[str, int]:
    with psycopg.connect(url(name)) as db:
        tables = [t for (t,) in db.execute("select tablename from pg_tables where schemaname = 'public' order by 1")]
        return {t: db.execute(sql.SQL("select count(*) from {}").format(sql.Identifier(t))).fetchone()[0] for t in tables}


def drop(names) -> None:
    with psycopg.connect(ROOT, autocommit=True) as db:
        for name in names:
            db.execute(sql.SQL("drop database if exists {} with (force)").format(sql.Identifier(name)))


def main() -> None:
    if not __debug__ or urlsplit(ROOT).hostname not in ("localhost", "127.0.0.1", "drilldb"):
        raise SystemExit("Set EXERCISE_PG to a throwaway PostgreSQL server on this machine")
    with psycopg.connect(ROOT, autocommit=True) as db:
        version = db.info.server_version // 10000
        there = db.execute("select datname from pg_database where datname = any(%s)", ([LIVE, NEW],)).fetchall()
        if there:
            raise SystemExit(f"{there} exist already. Remove them first if they are left from an earlier exercise.")
        db.execute(f"create database {LIVE}")
        db.execute(f"create database {NEW}")
    try:
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / "bucket"
            folder.mkdir()
            run(Bucket(folder), Path(tmp) / "site.log", version)
    finally:
        drop([LIVE, NEW])


def run(bucket: Bucket, log: Path, version: int) -> None:
    # The site before: real public lists, made-up people.
    with Site(LIVE, log):
        code, got = ask("/api/blood/donors", {"name": "SAMPLE Donor", "phone": DONOR, "blood_group": "O+", "age_ok": True, "consent": True})
        assert code == 201, got
        assert ask("/api/feedback", {"rating": 4, "body": "SAMPLE message", "contact_phone": ASKED, "call_ok": True})[0] == 201
        assert ask("/api/data-requests", {"phone": ASKED})[0] == 201
        stolen = sign_in()
    at_backup = counts(LIVE)
    began = monotonic()
    backup_job(LIVE, bucket)
    dump_seconds = monotonic() - began
    size = next(bucket.folder.iterdir()).stat().st_size

    # After the backup: a stolen session is cancelled, a deletion request is carried out, someone writes in.
    with Site(LIVE, log):
        token = sign_in()
        rid = ask("/api/admin/data-requests", token=token)[1][0]["id"]
        assert ask(f"/api/admin/data-requests/{rid}/erase", {"called": True}, token)[1]["status"] == "done"
        assert ask("/api/feedback", {"rating": 4, "body": "SAMPLE sent after the backup"})[0] == 201
        assert ask("/api/admin/logout-everywhere", {}, token)[0] == 204
        assert ask("/api/admin/me", token=stolen)[0] == 401

    # The database is lost.
    drop([LIVE])
    lost = monotonic()
    backup_job(NEW, bucket, restore=True)
    restored = monotonic() - lost
    assert counts(NEW) == at_backup, "a table came back with a different number of rows"

    with Site(NEW, log) as site:
        total = monotonic() - lost
        assert ask("/api/admin/me", token=stolen)[0] == 401, "a cancelled session works again after the restore"
        token = sign_in()
        pages = [("pattikonda", "/"), ("bengaluru", "/bengaluru")] if PAGES.exists() else []
        for town, path in (*pages, ("pattikonda", "/api/places"), ("bengaluru", "/api/area-places?area=kodigehalli"),
                           ("pattikonda", "/api/health/status"), ("pattikonda", "/api/privacy/retention")):
            code, got = ask(path, town=town)
            assert code == 200 and got, f"{path} answered {code}"
        donors = ask("/api/admin/blood/donors", token=token)[1]
        assert [d["phone"] for d in donors] == [DONOR], "an encrypted number can't be read: is DATA_KEY the same?"
        messages = {m["body"] for m in ask("/api/admin/feedback", token=token)[1]["items"]}
        assert messages == {"SAMPLE message"}, "only what was there at the backup comes back"
        # The deletion was after the backup, so the person's data is back, and so is their request, open.
        again = [r for r in ask("/api/admin/data-requests", token=token)[1] if r["status"] == "open"]
        assert [r["phone"] for r in again] == [ASKED]
        assert ask(f"/api/admin/data-requests/{again[0]['id']}/erase", {"called": True}, token)[1]["status"] == "done"
        assert ask("/api/feedback", {"rating": 4, "body": "SAMPLE after the restore"})[0] == 201
    began = monotonic()
    backup_job(NEW, bucket)  # and tonight's backup works again
    assert monotonic() - began < 600
    print(f"Recovery exercise passed on {datetime.now(timezone.utc):%Y-%m-%d %H:%M} UTC, PostgreSQL {version}. "
          f"{len(at_backup)} tables, {sum(at_backup.values()):,} rows, backup {size / 1024**2:.1f} MB made in {dump_seconds:.1f} s. "
          f"Restored in {restored:.1f} s, site answering {site.seconds:.1f} s after that: {total:.1f} s in all.")


if __name__ == "__main__":
    main()
