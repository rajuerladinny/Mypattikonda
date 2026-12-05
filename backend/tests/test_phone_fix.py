"""Residents correct a shop's phone number; editors see what residents changed."""

import pytest
from sqlalchemy import select

from app import services as svc
from app.models import Category, Merchant, Place


@pytest.fixture
def nets(monkeypatch):
    monkeypatch.setattr(svc.get_settings(), "trust_proxy_headers", True)


def _shop(db, slug="sample-kirana-fix", category="kirana", phone="94910 00001", **kw) -> Place:
    p = Place(slug=slug, name_en="Sample Kirana", category=db.scalar(select(Category).where(Category.slug == category)),
              phone=phone, status="published", **kw)
    db.add(p)
    db.commit()
    return p


def _tip(client, slug, n, phone):
    return client.post(f"/api/places/{slug}/phone", json={"device": f"phone-{n:04d}", "phone": phone},
                       headers={"X-Forwarded-For": f"10.0.1.{n % 2}"})


def test_three_residents_change_the_number(client, db, editor, nets):
    p = _shop(db)
    assert client.get(f"/api/places/{p.slug}").json()["residents_fix_phone"] is True
    assert _tip(client, p.slug, 1, "+91 98480 22338").json() == {"changed": False, "phone": "94910 00001", "needed": 2}
    assert _tip(client, p.slug, 2, "9848022338").json()["needed"] == 1  # same number, written differently
    assert _tip(client, p.slug, 4, "09999911111").json()["needed"] == 2  # a different answer doesn't add up
    r = _tip(client, p.slug, 3, "98480 22338").json()
    assert r == {"changed": True, "phone": "98480 22338", "needed": 0}
    db.refresh(p)
    assert p.verified_at == svc.local_today()
    changes = client.get("/api/admin/resident-changes", headers=editor).json()
    assert {"kind": "phone", "slug": p.slug, "before": "94910 00001", "after": "98480 22338"}.items() <= changes[0].items()
    # A new round starts from scratch: old tips don't count again.
    assert _tip(client, p.slug, 5, "94910 00001").json()["needed"] == 2


def test_number_that_doesnt_work_is_removed(client, db, nets):
    p = _shop(db)
    for n in (1, 2):
        assert _tip(client, p.slug, n, None).json()["changed"] is False
    assert _tip(client, p.slug, 3, "").json() == {"changed": True, "phone": None, "needed": 0}


def test_landline_kept_with_std_code(client, db, nets):
    p = _shop(db, phone=None)
    for n in (1, 2, 3):
        r = _tip(client, p.slug, n, "08514 234726").json()
    assert r["phone"] == "08514234726"


def test_one_connection_is_not_enough(client, db, monkeypatch):
    monkeypatch.setattr(svc.get_settings(), "trust_proxy_headers", True)
    p = _shop(db)
    for n in (2, 4, 6):  # all on 10.0.1.0
        r = _tip(client, p.slug, n, "9848022338").json()
    assert r["changed"] is False


@pytest.mark.parametrize("category", ["hospitals", "police", "banks-atms", "gas-agencies", "government-offices"])
def test_sensitive_places_stay_with_editors(client, db, nets, category):
    p = _shop(db, slug=f"sample-{category}", category=category)
    assert client.get(f"/api/places/{p.slug}").json()["residents_fix_phone"] is False
    assert _tip(client, p.slug, 1, "9848022338").status_code == 404


def test_owner_managed_listing_stays_with_owner(client, db, nets):
    m = Merchant(name="Sample owner", phone="9000000000")
    db.add(m)
    db.commit()
    p = _shop(db, owner_id=m.id)
    assert _tip(client, p.slug, 1, "9848022338").status_code == 404


def test_bad_numbers_refused(client, db, nets):
    p = _shop(db)
    assert _tip(client, p.slug, 1, "12345").status_code == 422
    assert _tip(client, p.slug, 1, "94910 00001").status_code == 422  # already shown
