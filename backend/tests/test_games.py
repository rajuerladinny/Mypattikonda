"""Padham, the daily word game: hidden until an admin switches it on, one fixed word per town per day,
anonymous results with the town's numbers, and editors keep the word list."""

from datetime import timedelta

from app import locations
from app.routers import games
from app.routers.pages import _town_pages
from app.services import local_today

BLR = {"X-Location": "bengaluru"}


def _on(client, editor, headers=None):
    r = client.put("/api/admin/games", json={"on": True}, headers={**(headers or {}), **editor})
    assert r.status_code == 200, r.text
    return r.json()


def test_hidden_until_an_admin_switches_it_on(client, db, editor, writer):
    assert client.get("/api/games/padham").json() == {"enabled": False}
    assert client.get("/api/sections").json()["play"] == 0
    assert client.put("/api/admin/games", json={"on": True}, headers=writer).status_code == 403  # editors can't
    a = client.get("/api/admin/games", headers=writer).json()  # but can read and keep the list
    assert a["on"] is False and a["lang"] == "te" and len(a["words"]) == len(games.TELUGU)
    _on(client, editor)
    g = client.get("/api/games/padham").json()
    assert g["enabled"] and g["lang"] == "te" and g["number"] == (local_today() - games.LAUNCH).days + 1
    assert g["word"]["text"] in {w[0] for w in games.TELUGU} and g["word"]["emoji"]
    assert len(g["practice"]) == len(games.TELUGU) and g["stats"] == {"players": 0, "median_seconds": None}
    assert client.get("/api/sections").json()["play"] == 1
    assert ("/play", local_today().isoformat()) in _town_pages(db)
    # the same word all day, for everyone
    assert client.get("/api/games/padham").json()["word"] == g["word"]


def test_each_town_its_own_language(client, db, editor):
    _on(client, editor, BLR)
    g = client.get("/api/games/padham", headers=BLR).json()
    assert g["lang"] == "kn" and g["word"]["text"] in {w[0] for w in games.KANNADA}
    assert client.get("/api/games/padham").json() == {"enabled": False}  # Pattikonda not switched on


def test_results_are_anonymous_and_compared_with_the_town(client, db, editor):
    _on(client, editor)
    day = local_today().isoformat()
    for s in (30, 60, 90):
        assert client.post("/api/games/padham/result", json={"day": day, "seconds": s, "hints": 0}).status_code == 200
    r = client.post("/api/games/padham/result", json={"day": day, "seconds": 45, "hints": 1}).json()
    assert r["players"] == 4 and r["faster_than_pct"] == 67  # faster than 2 of the other 3
    assert client.get("/api/games/padham").json()["stats"]["players"] == 4
    yesterday = (local_today() - timedelta(days=1)).isoformat()
    assert client.post("/api/games/padham/result", json={"day": yesterday, "seconds": 5, "hints": 0}).status_code == 422
    assert client.post("/api/games/padham/result", json={"day": day, "seconds": 0, "hints": 0}).status_code == 422


def test_editors_keep_the_word_list(client, db, editor, writer):
    r = client.post("/api/admin/games/words", headers=writer,
                    json={"text": "పత్తి", "emoji": "☁️", "meaning_en": "cotton", "category": "veg"})
    assert r.status_code == 200 and any(w["text"] == "పత్తి" and w["added"] for w in r.json()["words"])
    assert client.post("/api/admin/games/words", headers=writer,
                       json={"text": "పత్తి", "emoji": "☁️", "meaning_en": "cotton", "category": "veg"}).status_code == 409
    assert client.post("/api/admin/games/words", headers=writer,
                       json={"text": "cotton", "emoji": "☁️", "meaning_en": "cotton", "category": "veg"}).status_code == 422
    r = client.put("/api/admin/games/words/hidden", headers=writer, json={"text": "పాము", "hidden": True}).json()
    assert next(w for w in r["words"] if w["text"] == "పాము")["hidden"] is True
    with locations.using("pattikonda"):
        texts = {w["text"] for w in games.words(db)}
    assert "పాము" not in texts and "పత్తి" in texts
    r = client.put("/api/admin/games/words/hidden", headers=writer, json={"text": "పత్తి", "hidden": True}).json()
    assert not any(w["text"] == "పత్తి" for w in r["words"])  # an added word is removed


def test_word_of_the_day_is_fixed_and_does_not_repeat_soon(client, db, editor):
    _on(client, editor)
    with locations.using("pattikonda"):
        start = local_today()
        seen = [games.word_of_the_day(db, start + timedelta(days=i))["text"] for i in range(30)]
        assert len(set(seen)) == 30
        # adding words later does not change a day already chosen
        client.post("/api/admin/games/words", headers=editor,
                    json={"text": "వేరుశనగ", "emoji": "🥜", "meaning_en": "groundnut", "category": "veg"})
        assert games.word_of_the_day(db, start)["text"] == seen[0]


def test_english_readers_get_an_english_word(client, db, editor):
    """?lang=en: an English word from the same list's meanings, its own word of the day and its own count;
    the local word comes back as the meaning, so players learn both."""
    _on(client, editor)
    te = client.get("/api/games/padham").json()
    en = client.get("/api/games/padham?lang=en").json()
    assert en["enabled"] and en["lang"] == "en" and en["number"] == te["number"]
    meanings = {w[2].upper(): w[0] for w in games.TELUGU}
    assert en["word"]["text"] in meanings and en["word"]["meaning_en"] == meanings[en["word"]["text"]]
    assert all(w["text"].isalpha() and w["text"].isupper() and 4 <= len(w["text"]) <= 10 for w in en["practice"])
    assert "RICE (COOKED)" not in {w["text"] for w in en["practice"]}  # only one plain word
    assert client.get("/api/games/padham?lang=en").json()["word"] == en["word"]  # fixed for the day
    day = local_today().isoformat()
    assert client.post("/api/games/padham/result", json={"day": day, "seconds": 30, "hints": 0, "lang": "en"}).status_code == 200
    assert client.get("/api/games/padham?lang=en").json()["stats"]["players"] == 1
    assert client.get("/api/games/padham").json()["stats"]["players"] == 0  # counted apart from the Telugu game
    assert client.get("/api/games/padham?lang=fr").status_code == 422
