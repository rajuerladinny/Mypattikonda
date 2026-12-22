from sqlalchemy import select

from app import bootstrap
from app.auth import verify_password
from app.models import AdminUser, Place, Slide


def test_bootstrap_creates_admin_once(db, monkeypatch):
    monkeypatch.setenv("ADMIN_EMAIL", "Owner@Example.com")
    monkeypatch.setenv("ADMIN_PASSWORD", "a-long-password")
    monkeypatch.setenv("ADMIN_NAME", "Owner")
    out = bootstrap.run()
    assert "created admin owner@example.com" in out
    user = db.scalar(select(AdminUser).where(AdminUser.email == "owner@example.com"))
    assert user.role == "admin" and verify_password("a-long-password", user.password_hash)
    # A changed password in the settings never overwrites the existing account.
    monkeypatch.setenv("ADMIN_PASSWORD", "another-long-password")
    assert any("already exists" in line for line in bootstrap.run())
    db.expire_all()
    assert verify_password("a-long-password", db.scalar(select(AdminUser).where(AdminUser.email == "owner@example.com")).password_hash)


def test_bootstrap_rejects_short_password(db, monkeypatch):
    monkeypatch.setenv("ADMIN_EMAIL", "x@example.com")
    monkeypatch.setenv("ADMIN_PASSWORD", "short")
    assert any("shorter than 10" in line for line in bootstrap.run())
    assert db.scalar(select(AdminUser).where(AdminUser.email == "x@example.com")) is None


def test_bootstrap_without_settings_only_checks_content(db, monkeypatch):
    for k in ("ADMIN_EMAIL", "ADMIN_PASSWORD", "SEED_DEV_SAMPLE"):
        monkeypatch.delenv(k, raising=False)
    out = bootstrap.run()
    assert out[0] == "built-in content checked"
    assert all((line.startswith("photo ") and line.endswith(": shown")) or line.startswith(("area ", "city ", "search: ")) for line in out[1:])
    assert any(line.startswith("area kodigehalli: ") for line in out)  # the area place list is loaded too
    assert any(line.startswith("city bengaluru-city: ") for line in out)  # and the whole-city list
    assert not any(line.startswith(("area ", "city ")) for line in bootstrap.run())  # only reported when it changes
    # Only repository photos make slides; no sample slides are added
    assert all(s.photo.is_static for s in db.scalars(select(Slide)).all())
    assert db.scalar(select(Place.id).where(Place.slug == "srisailam")) is not None
