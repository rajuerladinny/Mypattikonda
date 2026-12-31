"""Every test starts from the same database (tests/conftest.py puts a kept copy back). These two run in either order."""
import pytest
from sqlalchemy import func, select

from app.db import SessionLocal
from app.models import AdminUser, Place


def _state(db):
    return {m.__name__: db.scalar(select(func.count()).select_from(m)) for m in (AdminUser, Place)}


@pytest.mark.parametrize("time", ["first", "again"])
def test_changes_do_not_reach_the_next_test(client, editor, db, time):
    assert _state(db)["AdminUser"] == 2 and _state(db)["Place"] > 20
    added = AdminUser(email="new@example.com", name="New", password_hash="x", role="editor")
    db.add(added)
    db.commit()
    assert added.id == 3  # the counters start again too
    place = db.scalars(select(Place).order_by(Place.id)).first()
    assert place.name_en != "Changed"
    place.name_en = "Changed"
    db.commit()
    with SessionLocal() as other:
        assert other.get(Place, place.id).name_en == "Changed"
