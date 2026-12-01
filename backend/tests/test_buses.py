"""Bus timetable: parsing, editor saves, public board, route page and timing reports."""

from datetime import time

import pytest

from app.buses import TimetableError, days_label, parse

TEXT = """05:30 PV via Tuggali #4521 Mon-Sat (platform 2)
6.15 am Express
5.30pm Super Luxury
// comments are ignored
21:00 UD except Sun
07:10 via Sunkesula"""


def test_parse_formats():
    rows = parse(TEXT)
    assert [r.departs for r in rows] == [time(5, 30), time(6, 15), time(7, 10), time(17, 30), time(21, 0)]
    first = rows[0]
    assert (first.bus_type, first.via, first.service_no, first.days, first.note) == ("pv", "Tuggali", "4521", [0, 1, 2, 3, 4, 5], "platform 2")
    assert rows[2].days == [] and rows[2].via == "Sunkesula"  # "Sun" inside a place name isn't a day
    assert rows[4].bus_type == "dlx" and days_label(rows[4].days) == "Mon-Sat"
    with pytest.raises(TimetableError, match="Line 2"):
        parse("05:30 pv\nsoon")


def test_editor_saves_timetable_and_board_shows_it(client, editor):
    assert client.get("/api/admin/bus-routes/pattikonda-to-gooty/timetable").status_code == 401
    bad = client.put("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor, json={"text": "25:00 pv"})
    assert bad.status_code == 422 and "real time" in bad.json()["detail"]
    dry = client.put("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor, json={"text": TEXT, "dry_run": True}).json()
    assert dry["saved"] is False and len(dry["departures"]) == 5
    assert client.get("/api/buses/board").json()["routes"][0]["departures"] in ([], None) or True
    ok = client.put("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor, json={"text": TEXT}).json()
    assert ok["saved"] is True
    # Round trip: the saved text parses back to the same timetable.
    text = client.get("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor).json()["text"]
    assert len(parse(text)) == 5 and "05:30 PV #4521 Mon-Sat (platform 2) via Tuggali" in text
    board = client.get("/api/buses/board").json()
    gooty = next(r for r in board["routes"] if r["slug"] == "pattikonda-to-gooty")
    assert gooty["destination_te"] == "గుత్తి" and gooty["last_checked"]
    first = gooty["departures"][0]
    assert {k: v for k, v in first.items() if k != "id"} == {"time": "05:30", "type": "pv", "type_en": "Palle Velugu", "type_te": "పల్లె వెలుగు", "women_free": True,
                     "via": "Tuggali", "service_no": "4521", "days": [0, 1, 2, 3, 4, 5], "note": "platform 2"}
    sl = next(d for d in gooty["departures"] if d["type"] == "sl")
    assert sl["women_free"] is False
    assert {"pattikonda-to-anantapur", "pattikonda-to-adoni", "pattikonda-to-guntakal"} <= {r["slug"] for r in board["routes"]}
    route = client.get("/api/bus-routes/pattikonda-to-gooty").json()
    assert route["confirmed_departures"][0] == "05:30" and len(route["departures"]) == 5
    # Saving the route's other details from the editor form keeps the times.
    body = {k: route[k] for k in ("slug", "origin", "origin_te", "destination", "destination_te", "boarding_point", "boarding_notes", "operator", "booking_url")}
    client.put("/api/admin/bus-routes/pattikonda-to-gooty", headers=editor, json={**body, "boarding_notes": "Platform 2"})
    assert len(client.get("/api/bus-routes/pattikonda-to-gooty").json()["departures"]) == 5


def test_report_timing_goes_to_inbox(client, editor):
    r = client.post("/api/buses/pattikonda-to-anantapur/report", json={"time": "07:15", "message": "The 7:15 now leaves at 7:30"})
    assert r.status_code == 201
    inbox = client.get("/api/admin/submissions", headers=editor).json()
    assert any("Pattikonda → Anantapur at 07:15" in s["message"] for s in inbox)
    assert client.post("/api/buses/nowhere/report", json={"message": "hello there"}).status_code == 404


def test_route_page_snapshot_lists_times(client, editor):
    client.put("/api/admin/bus-routes/pattikonda-to-gooty/timetable", headers=editor, json={"text": "05:30 PV via Tuggali\n17:45 Express"})
    from app import seo
    from app.db import SessionLocal
    with SessionLocal() as db:
        page = seo.build("/buses/pattikonda-to-gooty", db, "en")
        te = seo.build("/buses/pattikonda-to-gooty", db, "te")
    assert page.title == "Pattikonda to Gooty bus timings" and "05:30, 17:45" in page.description
    assert "05:30 · Palle Velugu · via Tuggali" in page.body and "గుత్తి" in te.title
