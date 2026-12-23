"""Temples and clinics send their own timings (routers/send_timings.py): the form, the editor's call, the live page."""
from datetime import timedelta

from sqlalchemy import func, select, update

from app import locations, my_data, retention
from app import services as svc
from app.models import AuditLog, Category, Place, TimingReport

from .test_map_claims import ADONI, spot

DAILY = list(range(7))
TEMPLE = {"hours": [{"days": DAILY, "opens": "6:00", "closes": "12:00"}, {"days": DAILY, "opens": "17:00", "closes": "20:30"}],
          "role": "priest", "phone": "98450 12345", "note": "Closed on eclipse days"}
CLINIC = {"hours": [{"days": [0, 1, 2, 3, 4, 5], "opens": "10:00", "closes": "13:00"}], "role": "doctor", "phone": "9845012345",
          "doctor": "Dr. Sample Rao", "qualification": "MBBS", "specialty": "eye", "public_phone": "08512 222333", "agreed": True}


def _reports(client, editor):
    return client.get("/api/admin/timing-reports", headers={**editor, **ADONI}).json()


def _decide(client, editor, rid, **body):
    return client.post(f"/api/admin/timing-reports/{rid}", json={"approve": True, **body}, headers={**editor, **ADONI})


def test_a_temple_on_the_map_gets_its_hours_after_a_call(client, editor, db):
    spot(db, "osm-t", "Sample Mosque", "places-of-worship")
    spot(db, "osm-t2", "Sample Mosque", "places-of-worship", locality="Fort Road")  # another one with the same name
    assert client.get("/api/send-timings/osm-t", headers=ADONI).json() == {
        "id": "osm-t", "kind": "worship", "name_en": "Sample Mosque", "name_te": None, "locality": "Bus Stand Road"}
    for _ in range(2):  # sent again from the same phone: the later one replaces it
        assert client.post("/api/send-timings/osm-t", json=TEMPLE, headers=ADONI).status_code == 201
    assert client.get("/api/places?category=places-of-worship", headers=ADONI).json()["items"] == []  # nothing shows yet
    tasks = client.get("/api/admin/today", headers={**editor, **ADONI}).json()["tasks"]
    assert next(t for t in tasks if t["key"] == "timings")["count"] == 1
    got = _reports(client, editor)
    [r] = got["waiting"]
    assert r["phone"] == "9845012345" and r["hours_spec"] == "Daily 06:00-12:00, 17:00-20:30" and r["now_spec"] is None
    ask = next(a for a in got["ask"] if a["id"] == "osm-t")
    assert not ask["has"] and ask["url"].endswith("/adoni/send-timings/osm-t")

    assert _decide(client, editor, r["id"], hours_spec="whenever").status_code == 422
    done = _decide(client, editor, r["id"], hours_spec="Daily 06:00-12:00, 17:00-21:00", note=r["note"])
    assert done.status_code == 200, done.text
    [card] = client.get("/api/places?category=places-of-worship", headers=ADONI).json()["items"]
    page = client.get(f"/api/places/{card['slug']}", headers=ADONI).json()
    assert done.json()["path"].endswith(card["slug"])
    assert page["hours"] == [{"label": "Daily", "value": "06:00-12:00, 17:00-21:00"}] and page["travel"]["timings_told"]
    assert page["travel"]["timings_note_en"] == "Closed on eclipse days" and page["travel"]["timings_checked"] == svc.local_today().isoformat()
    assert "9845012345" not in str(page)
    assert client.post(f"/api/places/{card['slug']}/claim", json={"name": "Somebody", "phone": "9845012345"}, headers=ADONI).status_code == 422
    assert _decide(client, editor, r["id"]).status_code == 404
    got = _reports(client, editor)
    assert got["waiting"] == [] and [(a["id"], a["has"]) for a in got["ask"] if a["name_en"] == "Sample Mosque"] == [(card["slug"], True), ("osm-t2", False)]
    # The same link still works, and the next answer changes the same page.
    assert client.post("/api/send-timings/osm-t", json=TEMPLE, headers=ADONI).status_code == 201
    [r] = _reports(client, editor)["waiting"]
    assert r["now_spec"] == "Daily 06:00-12:00, 17:00-21:00" and _decide(client, editor, r["id"]).status_code == 200
    with locations.using("adoni"):
        assert db.scalar(select(func.count()).select_from(Place).where(Place.name_en == "Sample Mosque")) == 1
        assert db.scalar(select(func.count()).select_from(AuditLog).where(AuditLog.entity == "timing_reports")) == 0


def test_a_clinic_sends_a_doctor(client, editor, db):
    spot(db, "osm-c", "Sample Clinic", "hospitals")
    spot(db, "osm-lab", "Sample Lab", "hospitals", type="lab")
    spot(db, "osm-k", "Sample Kirana")
    url = "/api/send-timings/osm-c"
    assert client.post(url, json={**CLINIC, "agreed": False}, headers=ADONI).status_code == 422
    assert client.post(url, json={**CLINIC, "doctor": " "}, headers=ADONI).status_code == 422
    for other in ("osm-lab", "osm-k", "nothing"):
        assert client.post(f"/api/send-timings/{other}", json=CLINIC, headers=ADONI).status_code == 404
    for spec in ("10:00-13:00", "11:00-14:00"):
        o, c = spec.split("-")
        body = {**CLINIC, "hours": [{"days": [0, 1], "opens": o, "closes": c}]}
        assert client.post(url, json=body, headers=ADONI).status_code == 201
        [r] = _reports(client, editor)["waiting"]
        assert _decide(client, editor, r["id"]).json() == {"path": "/doctors"}
    [d] = client.get("/api/doctors", headers=ADONI).json()  # the second answer changed the same doctor
    assert (d["name"], d["specialty"], d["phone"], d["clinic_text"]) == ("Dr. Sample Rao", "eye", "08512 222333", "Sample Clinic, Bus Stand Road")
    assert d["opd_rows"] == [{"label": "Mon,Tue", "value": "11:00-14:00"}] and "9845012345" not in str(d)
    assert next(a for a in _reports(client, editor)["ask"] if a["id"] == "osm-c")["has"]


def test_wrong_answers_bots_and_refusals(client, editor, db):
    spot(db, "osm-t", "Sample Temple", "places-of-worship")

    def send(**change):
        return client.post("/api/send-timings/osm-t", json={**TEMPLE, **change}, headers=ADONI)
    one = {"days": DAILY, "opens": "06:00", "closes": "12:00"}
    assert send(hours=[]).status_code == 422
    assert send(hours=[{**one, "closes": "05:00"}]).status_code == 422  # am and pm mixed up
    assert send(hours=[one, {"days": [6], "opens": "11:00", "closes": "13:00"}]).status_code == 422  # Sunday twice
    assert send(hours=[{**one, "days": [7]}]).status_code == 422
    assert send(phone="123").status_code == 422
    assert send(website="http://spam").status_code == 201 and _reports(client, editor)["waiting"] == []
    assert send().status_code == 201
    [r] = _reports(client, editor)["waiting"]
    assert _decide(client, editor, r["id"], approve=False).json() == {"path": None}
    assert _reports(client, editor)["waiting"] == []
    assert client.get("/api/admin/timing-reports", headers=ADONI).status_code == 401


def test_a_draft_town_temple_can_answer_but_other_drafts_stay_hidden(client, editor, db):
    cats = {s: db.scalar(select(Category).where(Category.slug == s)) for s in ("pattikonda-temples", "hospitals")}
    if any(c is None for c in cats.values()):
        for s, g in (("pattikonda-temples", "landmarks"), ("hospitals", "services")):
            if cats[s] is None:
                cats[s] = Category(slug=s, name_en=s, group_key=g, status="published")
                db.add(cats[s])
    db.add_all([Place(slug="waiting-temple", name_en="Waiting Temple", name_te="వేచి ఉన్న గుడి", category=cats["pattikonda-temples"], status="draft"),
                Place(slug="hidden-clinic", name_en="Hidden Clinic", category=cats["hospitals"], status="draft")])
    db.commit()
    names = [p["name_en"] for p in client.get("/api/send-timings").json()]
    assert "Waiting Temple" in names and "Hidden Clinic" not in names
    assert client.get("/api/send-timings/hidden-clinic").status_code == 404
    assert client.post("/api/send-timings/waiting-temple", json=TEMPLE).status_code == 201
    [r] = client.get("/api/admin/timing-reports", headers=editor).json()["waiting"]
    done = client.post(f"/api/admin/timing-reports/{r['id']}", json={"approve": True, "note": "పండుగ రోజుల్లో మారుతాయి"}, headers=editor).json()
    assert done == {"path": "/temples/waiting-temple"}
    assert client.get("/api/places/waiting-temple").json()["travel"]["timings_note_te"] == "పండుగ రోజుల్లో మారుతాయి"


def test_the_number_can_be_deleted_and_goes_after_a_year(client, db):
    spot(db, "osm-t", "Sample Temple", "places-of-worship")
    client.post("/api/send-timings/osm-t", json=TEMPLE, headers=ADONI)
    assert my_data.find(db, "9845012345", None) == {"Timings sent by a temple or clinic": 1}
    my_data.erase(db, "9845012345", None)
    db.commit()
    client.post("/api/send-timings/osm-t", json=TEMPLE, headers=ADONI)
    count = select(func.count()).select_from(TimingReport).execution_options(all_locations=True)
    retention.run(db)
    assert db.scalar(count) == 1
    with locations.using("adoni"):
        db.execute(update(TimingReport).values(created_at=svc.local_now() - timedelta(days=366)))
        db.commit()
    retention.run(db)
    assert db.scalar(count) == 0
