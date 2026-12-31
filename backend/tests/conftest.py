import os
import tempfile
from datetime import date

os.environ.setdefault(
    "DATABASE_URL", "postgresql+psycopg://pattikonda:pattikonda@localhost:5432/pattikonda_test"
)
os.environ["MEDIA_ROOT"] = tempfile.mkdtemp(prefix="ptk-media-")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.auth import hash_password  # noqa: E402
from app.db import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import AdminUser  # noqa: E402
from app import crowd, ratelimit  # noqa: E402
from app.audit import current_editor_id  # noqa: E402
from app.seed import seed  # noqa: E402
from app import locations  # noqa: E402
from app.db import current_location  # noqa: E402


crowd.KEEP_S = 0  # tests change the database directly, so no answer is kept between questions (test_crowd.py turns it on)


@pytest.fixture(scope="session", autouse=True)
def _schema():
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA IF EXISTS fresh CASCADE"))
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    with engine.begin() as conn:
        conn.execute(text("DROP SCHEMA IF EXISTS fresh CASCADE"))
    Base.metadata.drop_all(engine)


class Fresh:
    """The database every test starts from. Filling it takes about two seconds, so it is filled once, a copy is kept in
    the schema "fresh", and each test gets that copy back: the same rows, the same ids, the counters where they were."""
    day: date | None = None  # the built-in content depends on the date, so a run past midnight fills it again
    restore = ""

    @classmethod
    def fill(cls) -> None:
        names = [t.name for t in Base.metadata.sorted_tables]
        with engine.begin() as conn:
            conn.execute(text(f"TRUNCATE {', '.join(names)} RESTART IDENTITY CASCADE"))
        with SessionLocal() as session:
            seed(session)  # also adds the starter towns
            session.add(AdminUser(email="ed@example.com", name="Ed", password_hash=hash_password("pw"), role="admin"))
            session.add(AdminUser(email="writer@example.com", name="Writer", password_hash=hash_password("pw"), role="editor",
                                  location_id=locations.default().id))
            session.commit()
        with engine.begin() as conn:
            conn.execute(text("DROP SCHEMA IF EXISTS fresh CASCADE"))
            conn.execute(text("CREATE SCHEMA fresh"))
            filled = [n for n in names if conn.scalar(text(f"SELECT EXISTS (SELECT 1 FROM {n})"))]
            for n in filled:
                conn.execute(text(f"CREATE TABLE fresh.{n} AS TABLE {n}"))
            counters = conn.execute(text("SELECT quote_ident(sequencename), start_value, last_value FROM pg_sequences WHERE schemaname = current_schema()")).all()
        cls.restore = ";\n".join(
            [f"DELETE FROM {n}" for n in reversed(names)]
            + [f"INSERT INTO {n} SELECT * FROM fresh.{n}" for n in filled]
            + ["SELECT " + ", ".join(f"setval('{n}', {last or start}, {'false' if last is None else 'true'})" for n, start, last in part)
               for part in (counters[i:i + 100] for i in range(0, len(counters), 100))])
        cls.day = date.today()


@pytest.fixture(autouse=True)
def db():
    ratelimit.reset()
    current_editor_id.set(None)
    if Fresh.day != date.today():
        Fresh.fill()
    else:
        with engine.begin() as conn:
            conn.exec_driver_sql(Fresh.restore)
    with SessionLocal() as session:
        locations.refresh(session)  # the town list the site keeps in memory
        home = locations.default()
        # Code run directly from a test (not through the API) works on Pattikonda, like a request with no header.
        token = current_location.set(home)
        try:
            yield session
        finally:
            current_location.reset(token)


@pytest.fixture(autouse=True)
def no_festival(monkeypatch):
    """The photo contest opens by itself in Sankranti week. Other tests must give the same result on those days too."""
    monkeypatch.setattr("app.sankranti.WEEK", date(2000, 1, 3))


@pytest.fixture
def client():
    return TestClient(app)


@pytest.fixture
def editor(client):
    token = client.post("/api/admin/login", json={"email": "ed@example.com", "password": "pw"}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def writer(client):
    token = client.post("/api/admin/login", json={"email": "writer@example.com", "password": "pw"}).json()["token"]
    return {"Authorization": f"Bearer {token}"}
