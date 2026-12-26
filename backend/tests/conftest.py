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
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture(autouse=True)
def db():
    ratelimit.reset()
    current_editor_id.set(None)
    tables = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as conn:
        conn.execute(text(f"TRUNCATE {tables} RESTART IDENTITY CASCADE"))
    with SessionLocal() as session:
        seed(session)  # also adds the starter towns and reloads the town list
        home = locations.default()
        session.add(AdminUser(email="ed@example.com", name="Ed", password_hash=hash_password("pw"), role="admin"))
        session.add(AdminUser(email="writer@example.com", name="Writer", password_hash=hash_password("pw"), role="editor",
                              location_id=home.id))
        session.commit()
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
