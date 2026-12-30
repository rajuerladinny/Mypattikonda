"""Mana Ooru phase 3: admins add towns, check they are ready, publish them and see income per town."""

import re
from pathlib import Path

from app import locations
from app.models import Payment
from app.services import local_today

NEW = {"slug": "tuggali-town", "name_en": "Tuggali", "name_te": "తుగ్గలి", "district": "Kurnool", "district_te": "కర్నూలు",
       "latitude": 15.33, "longitude": 77.62, "mandi_market": "Pattikonda"}


def test_only_admins_manage_towns(client, writer):
    assert client.get("/api/admin/locations", headers=writer).status_code == 403
    assert client.post("/api/admin/locations", headers=writer, json=NEW).status_code == 403


def test_add_check_and_publish_a_town(client, editor):
    r = client.post("/api/admin/locations", headers=editor, json=NEW)
    assert r.status_code == 201 and r.json()["status"] == "draft" and r.json()["address"] == "/tuggali-town/"
    assert {c["key"]: c["ok"] for c in r.json()["readiness"]}["editors"] is False
    # Reachable at once for editors, but not on the visitors' town list until published.
    assert client.get("/api/location", headers={"X-Location": "tuggali-town"}).json()["name_te"] == "తుగ్గలి"
    assert "tuggali-town" not in [t["slug"] for t in client.get("/api/locations").json()]
    assert client.post("/api/admin/locations/tuggali-town/status/published", headers=editor).json()["status"] == "published"
    assert "tuggali-town" in [t["slug"] for t in client.get("/api/locations").json()]
    # Same address twice, page names and bad addresses are refused.
    assert client.post("/api/admin/locations", headers=editor, json=NEW).status_code == 409
    assert client.post("/api/admin/locations", headers=editor, json={**NEW, "slug": "buses"}).status_code == 422
    assert client.post("/api/admin/locations", headers=editor, json={**NEW, "slug": "Bad Name"}).status_code == 422
    assert client.post("/api/admin/locations", headers=editor, json={**NEW, "slug": "far", "latitude": 51.5}).status_code == 422


def test_edit_keeps_the_address_and_main_town_stays_live(client, editor):
    client.post("/api/admin/locations", headers=editor, json=NEW)
    body = {k: v for k, v in NEW.items() if k != "slug"}
    r = client.put("/api/admin/locations/tuggali-town", headers=editor, json={**body, "name_en": "Tuggali Town"})
    assert r.json()["name_en"] == "Tuggali Town" and r.json()["slug"] == "tuggali-town"
    assert locations.get("tuggali-town").name_en == "Tuggali Town"  # the town list is reloaded at once
    assert client.post("/api/admin/locations/pattikonda/status/draft", headers=editor).status_code == 409


def test_readiness_counts_the_towns_own_content(client, editor):
    client.post("/api/admin/locations", headers=editor, json=NEW)
    rows = {r["slug"]: {c["key"]: c for c in r["readiness"]} for r in client.get("/api/admin/locations", headers=editor).json()}
    assert rows["pattikonda"]["pin"]["ok"] is True and rows["pattikonda"]["editors"]["ok"] is True  # writer@ works there
    assert rows["adoni"]["pin"]["ok"] is True  # Adoni's PIN and STD codes come from RBI's list (app/town_data.py)
    assert rows["hyderabad"]["pin"]["ok"] is True  # from the district website (app/town_hyderabad.py)
    assert rows["tuggali-town"]["pin"]["ok"] is False and rows["tuggali-town"]["places"]["have"] == 0  # just added


def test_checklist_covers_the_work_done_in_the_code(client, editor):
    """A town just added has a name and nothing else; the older towns have their introductions, logos and distances."""
    client.post("/api/admin/locations", headers=editor, json=NEW)
    rows = {r["slug"]: {c["key"]: c for c in r["readiness"]} for r in client.get("/api/admin/locations", headers=editor).json()}
    new = rows["tuggali-town"]
    assert {k for k, c in new.items() if c["must"] and not c["ok"]} == {"numbers", "places", "logo", "list", "intro", "photo"}
    assert new["name"]["ok"] and not new["editors"]["must"] and new["popular"]["have"] == "none"
    assert "planner" not in new and "area_pages" not in new  # asked of cities only
    assert all(rows["guntakal"][k]["ok"] for k in ("logo", "list", "popular", "intro", "station", "roads"))
    assert all(rows["hyderabad"][k]["ok"] for k in ("planner", "intro", "roads"))
    assert not rows["hyderabad"]["numbers"]["ok"]  # nobody has called them yet
    assert "station" not in rows["bengaluru"]  # its pages give the nearest metro station
    assert new["intro"]["tab"] is None and new["photo"]["tab"] == "Photos & slides"


def test_checklist_is_in_telugu_and_kannada_too(client, editor):
    pages = Path(__file__).resolve().parents[2] / "frontend/src/pages/admin"
    tabs = re.search(r"const TABS = \[(.*?)\]", (pages / "Admin.tsx").read_text(encoding="utf-8"), re.S)[1]
    lines = [c for r in client.get("/api/admin/locations", headers=editor).json() for c in r["readiness"]]
    assert {c["group"] for c in lines} == {"basics", "places", "language", "pages", "travel", "local"}
    for file in ("adminLang.ts", "adminLang_kn.ts"):
        words = (pages / file).read_text(encoding="utf-8")
        assert [c["label_en"] for c in lines if f'"{c["label_en"]}":' not in words] == []
    assert [c["tab"] for c in lines if c["tab"] and f'"{c["tab"]}"' not in tabs] == []


def test_income_per_town(client, editor, db):
    db.add(Payment(kind="sponsor", amount_rupees=500, received_on=local_today(), payer="Sample shop"))
    db.commit()
    with locations.using("adoni"):
        db.add(Payment(kind="offer", amount_rupees=99, received_on=local_today(), payer="Adoni shop"))
        db.commit()
    d = client.get("/api/admin/locations/income", headers=editor).json()
    by = {t["slug"]: t["this_month"] for t in d["towns"]}
    assert by["pattikonda"] == 500 and by["adoni"] == 99 and set(by.values()) == {500, 99, 0}
    assert d["total_this_month"] == 599
    # Each town's own Income tab still shows only its own money.
    assert client.get("/api/admin/income", headers=editor).json()["months"][0]["total"] == 500
