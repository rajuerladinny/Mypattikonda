"""The sample shop page reads in Telugu for a Telugu reader, on the page and in the link's preview."""

import re

from app import sample_shop
from app import services as svc
from app.models import Place
from app.seed import DEMO_SHOP
from sqlalchemy import select

TELUGU = re.compile(r"[\u0C00-\u0C7F]")


def test_every_word_has_its_telugu():
    te = sample_shop.TELUGU
    assert [len(o["items"]) for o in te["offerings"]] == [len(o["items"]) for o in DEMO_SHOP["offerings"]]
    words = [te[k] for k in ("summary", "description", "landmark", "address")]
    words += [w for o in te["offerings"] for w in (o["title"], o["description"], *o["items"])]
    assert all(TELUGU.search(w) and not re.search("[A-Za-z]", w) for w in words)


def test_the_page_and_its_preview(client, db, tmp_path, monkeypatch):
    (tmp_path / "index.html").write_text('<html><head><meta name="description" content="x" /><title>x</title></head><body></body></html>')
    monkeypatch.setattr(svc.get_settings(), "frontend_dist", tmp_path)
    told = lambda q: re.search(r'property="og:description" content="([^"]*)"', client.get(f"/shops/demo{q}").text).group(1)  # noqa: E731
    assert told("?lang=te").startswith("నమూనా (కల్పితం) · బట్టల దుకాణాలు · నమూనా గుర్తు") and not re.search("[A-Za-z]", told("?lang=te"))
    assert told("").startswith("Demo (fictional)") and "fictional example" in told("")
    page = client.get("/api/places/demo").json()
    assert page["summary"] == DEMO_SHOP["summary"] and page["in_telugu"]["summary"] == sample_shop.TELUGU["summary"]
    assert page["in_telugu"]["offerings"][0]["items"][0] == "చేనేత కాటన్"
    # An editor's change is shown, not hidden behind the old Telugu.
    shop = db.scalar(select(Place).where(Place.slug == "demo"))
    shop.summary = "Now with new words."
    db.commit()
    assert client.get("/api/places/demo").json()["in_telugu"] is None and "Now with new words." in told("?lang=te")


def test_a_real_listing_has_only_its_owners_text(client, db):
    shop = db.scalar(select(Place).where(Place.slug == "demo"))
    shop.is_fictional = False
    db.commit()
    assert client.get("/api/places/demo").json()["in_telugu"] is None
