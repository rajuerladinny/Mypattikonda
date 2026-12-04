"""The server's text engine (wasm/textkit, a Rust program) and what uses it: the WhatsApp bot, duplicate
warnings for suggested listings, and lost and found matching. Without the program everything falls back
to plain matching; CI builds it, so there these tests must find it."""

import os
from datetime import time

import pytest
from sqlalchemy import select

from app import services as svc
from app import textkit
from app.models import BusDeparture, BusRoute, Category, Place
from app.services import local_now, local_today

needs_engine = pytest.mark.skipif(not textkit.available(), reason="build wasm/textkit (cargo build --release)")


def test_ci_has_the_engine():
    if os.environ.get("CI"):
        assert textkit.available(), "CI builds wasm/textkit before the backend tests"


@needs_engine
def test_spelling_and_scripts():
    vocab = ["bus", "price", "ధర", "weather", "kurnool", "టమాటా", "doctor"]
    assert textkit.fix(vocab, ["kurnol", "dhara", "hello"]) == ["kurnool", "ధర", None]
    assert textkit.understood("bus kurnol?", vocab) == "bus kurnool?"
    assert textkit.understood("tamata dhara", vocab) == "టమాటా ధర"
    assert textkit.understood("when is the next one", vocab) == "when is the next one"
    texts = ["Please add Sree Sai Medical near the bus stand", "శ్రీ సాయి మెడికల్స్", "hello"]
    listings = [("1", ["Sri Sai Medicals", "శ్రీ సాయి మెడికల్స్"]), ("2", ["Raju Kirana", ""])]
    assert textkit.mentions(texts, listings) == [["1"], ["1"], []]
    pairs = textkit.pairs([("1", ["black", "purse", "mobail"])], [("2", ["పర్సు", "black"]), ("3", ["keys", "black"])])
    assert pairs == [("1", "2", ["black", "purse"])]


def test_plain_matching_when_the_engine_is_missing(monkeypatch):
    monkeypatch.setattr(textkit, "_binary", lambda: None)
    assert textkit.fix(["kurnool"], ["kurnol"]) == [None]
    assert textkit.understood("bus kurnol", ["kurnool"]) == "bus kurnol"
    assert textkit.mentions(["add sri sai medicals please", "sree sai medical"], [("1", ["Sri Sai Medicals"])]) == [["1"], []]
    assert textkit.pairs([("1", ["black", "purse"])], [("2", ["purse", "black"]), ("3", ["పర్సు", "black"])]) == [
        ("1", "2", ["black", "purse"])]


def test_control_characters_cannot_break_the_request():
    assert textkit.fix(["bus"], ["a\x1eb\x1d", "bus"]) == [None, None]


@needs_engine
def test_bot_understands_mistakes_and_telugu_in_english_letters(db, monkeypatch):
    from app.whatsapp import reply_for

    noon = local_now().replace(hour=12, minute=0)
    monkeypatch.setattr(svc, "local_now", lambda: noon)
    r = BusRoute(slug="ptk-kurnool-bot", origin="Pattikonda", destination="Kurnool", destination_te="కర్నూలు",
                 boarding_point="Bus station", operator="APSRTC", status="published")
    r.departures.append(BusDeparture(departs=time(17, 15), bus_type="pv"))
    db.add(r)
    db.commit()
    assert "Kurnool: 17:15" in reply_for(db, "bus kurnol")
    assert "Kurnool: 17:15" in reply_for(db, "kurnool ki bus eppudu")
    # Telugu in English letters: answered (in English, as it was typed in English letters)
    assert "market" in reply_for(db, "tamata dhara").lower()
    assert "/doctors" in reply_for(db, "doctr")
    assert "/doctors" in reply_for(db, "డాక్టర్")
    assert "Mana Ooru bot" in reply_for(db, "hello")


def _place(db, name_en, name_te=None, slug="sri-sai-medicals"):
    cat = db.scalar(select(Category).where(Category.slug == "medicals"))
    if not cat:
        cat = Category(slug="medicals", group_key="shops", name_en="Medical shops", name_te="మెడికల్ షాపులు", status="published")
        db.add(cat)
        db.flush()
    db.add(Place(slug=slug, category_id=cat.id, name_en=name_en, name_te=name_te, status="published", verified_at=local_today()))
    db.commit()


@needs_engine
def test_suggested_listing_already_on_the_site(client, editor, db):
    _place(db, "Sri Sai Medicals", "శ్రీ సాయి మెడికల్స్")
    _place(db, "Venkateswara Kirana", slug="venkateswara-kirana")
    for msg in ("Please add Sree Sai Medical near the bus stand, 9000000000",
                "Add a new shop: Lakshmi Tiffins, main road",
                "శ్రీ సాయి మెడికల్స్ కొత్తగా తెరిచారు, దయచేసి చేర్చండి"):
        assert client.post("/api/submissions", json={"kind": "new_listing", "message": msg}).status_code == 201
    client.post("/api/submissions", json={"kind": "correction", "message": "Sri Sai Medicals phone has changed"})
    inbox = {x["message"][:12]: x for x in client.get("/api/admin/submissions", headers=editor).json()}
    assert [p["slug"] for p in inbox["Please add S"]["possibly_listed"]] == ["sri-sai-medicals"]
    assert [p["slug"] for p in inbox["శ్రీ సాయి మె"]["possibly_listed"]] == ["sri-sai-medicals"]
    assert inbox["Add a new sh"]["possibly_listed"] == []
    assert inbox["Sri Sai Medi"]["possibly_listed"] == []  # only for "suggest a listing"


@needs_engine
def test_lost_and_found_across_scripts(client, editor):
    post = {"contact_name": "Ravi", "contact_phone": "9876543210", "agree": True}
    lost = client.post("/api/board", json={**post, "kind": "lost", "title": "Lost black purse",
                                           "description": "Black purse with a mobail phone inside."}).json()["reference"]
    found = client.post("/api/board", json={**post, "kind": "found", "title": "పర్సు దొరికింది",
                                            "description": "Black colour, mobile phone inside it."}).json()["reference"]
    m = client.get("/api/admin/board/matches", headers=editor).json()
    assert [(x["lost"]["reference"], x["found"]["reference"]) for x in m] == [(lost, found)]
    assert {"black", "purse", "mobail", "phone"} <= set(m[0]["words"])
