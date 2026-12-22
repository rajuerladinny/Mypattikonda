"""Milestone 8: Ask the town (questions and answers, missing alerts, polls)."""

import io
from datetime import timedelta

from PIL import Image
from sqlalchemy import select

from app.models import MissingAlert, PushSubscription
from app.services import local_today


def _jpeg():
    buf = io.BytesIO()
    Image.new("RGB", (600, 800), (120, 90, 60)).save(buf, "JPEG")
    return buf.getvalue()


def test_question_flow(client, editor):
    assert client.post("/api/questions", json={"title": "Too short"}).status_code == 422
    assert client.post("/api/questions", json={"title": "Where can I see www.spam.example offers?"}).status_code == 422
    r = client.post("/api/questions", json={"topic": "health", "title": "Which doctor sees children on Sunday morning?", "asker_name": "Lakshmi"})
    assert r.status_code == 201
    ref, key = r.json()["reference"], r.json()["manage_key"]
    assert client.get("/api/questions").json() == []  # waits for an editor
    assert any(t["key"] == "ask" and t["count"] == 1 for t in client.get("/api/admin/today", headers=editor).json()["tasks"])
    qid = client.get("/api/admin/questions?status_filter=draft", headers=editor).json()[0]["id"]
    # An editor's answer publishes the question and is marked.
    client.post(f"/api/admin/questions/{qid}/answer", headers=editor, json={"body": "Sample Area Hospital has a children's doctor 9-12 on Sundays."})
    q = client.get(f"/api/questions/{qid}").json()
    assert q["answers"][0]["by_editor"] is True and q["answers_count"] == 1
    # A resident's answer waits for checking.
    assert client.post(f"/api/questions/{qid}/answers", json={"body": "Dr. Sample at the main road clinic also sees children."}).status_code == 201
    assert len(client.get(f"/api/questions/{qid}").json()["answers"]) == 1
    aid = client.get("/api/admin/answers", headers=editor).json()[0]["id"]
    client.post(f"/api/admin/answers/{aid}/status/published", headers=editor)
    # "This helped" counts once per person, and helpful answers rise (after the editor's).
    assert client.post(f"/api/answers/{aid}/helpful").json() == {"helpful": 1, "counted": True}
    assert client.post(f"/api/answers/{aid}/helpful").json() == {"helpful": 1, "counted": False}
    answers = client.get(f"/api/questions/{qid}").json()["answers"]
    assert [a["by_editor"] for a in answers] == [True, False]
    assert any(i["kind"] == "question" for i in client.get("/api/live").json()["items"])
    assert client.post("/api/report", json={"kind": "answer", "id": aid, "reason": "wrong"}).status_code == 201
    assert client.post("/api/questions/remove", json={"reference": ref, "key": key}).status_code == 200
    assert client.get("/api/questions").json() == []


def test_missing_alert_checked_then_sent_and_found(client, editor, db, monkeypatch):
    from app import push
    sent = []
    monkeypatch.setattr(push, "send_topic", lambda db, topic, title, body, url="/", tag=None, area_id=None, ttl=None: sent.append((topic, title, url)))
    form = {"kind": "person", "name": "Ramaiah", "age": "72", "description": "White shirt, grey dhoti, walks with a stick. Hard of hearing.",
            "last_seen_place": "Pattikonda bus stand", "contact_name": "Suresh (son)", "contact_phone": "98480 77777",
            "police_station": "Pattikonda police station", "consent": "true"}
    assert client.post("/api/missing", data={**form, "consent": "false"}).status_code == 422
    r = client.post("/api/missing", data=form, files={"photo": ("p.jpg", _jpeg(), "image/jpeg")})
    assert r.status_code == 201
    ref, key = r.json()["reference"], r.json()["manage_key"]
    assert client.get("/api/missing").json() == []
    mid = client.get("/api/admin/missing", headers=editor).json()[0]["id"]
    assert client.post(f"/api/admin/missing/{mid}/status/published", headers=editor).json()["alert_sent"] is True
    assert sent and sent[0][0] == "missing" and "Ramaiah" in sent[0][1]["en"]
    pub = client.get("/api/missing").json()[0]
    assert pub["contact_phone"] == "9848077777" and pub["photo"]["variants"]
    item = next(i for i in client.get("/api/live").json()["items"] if i["kind"] == "missing")
    assert item["pinned"] is True
    # Publishing again doesn't send a second alert.
    client.post(f"/api/admin/missing/{mid}/status/draft", headers=editor)
    assert client.post(f"/api/admin/missing/{mid}/status/published", headers=editor).json()["alert_sent"] is False
    assert client.post("/api/missing/found", json={"reference": ref, "key": "wrong"}).status_code == 404
    client.post("/api/missing/found", json={"reference": ref, "key": key})
    found = next(i for i in client.get("/api/live").json()["items"] if i["kind"] == "missing")
    assert found["pinned"] is False and found["title_en"].startswith("Found")
    m = db.scalar(select(MissingAlert))
    assert m.expires_on == local_today() + timedelta(days=30)


def test_polls_one_vote_and_results_after_voting(client, editor):
    body = {"question_en": "Which road needs repair first?", "question_te": "ఏ రోడ్డు ముందుగా బాగు చేయాలి?",
            "options": [{"en": "Gooty road", "te": "గుత్తి రోడ్డు"}, {"en": "Market road", "te": "మార్కెట్ రోడ్డు"}],
            "closes_on": str(local_today() + timedelta(days=7))}
    assert client.post("/api/admin/polls", headers=editor, json={**body, "options": body["options"][:1]}).status_code == 422
    pid = client.post("/api/admin/polls", headers=editor, json=body).json()["id"]
    client.post(f"/api/admin/polls/{pid}/status/published", headers=editor)
    p = client.get("/api/polls").json()[0]
    assert p["counts"] is None and p["voted"] is None  # no results before voting
    assert client.post(f"/api/polls/{pid}/vote", json={"option": 5}).status_code == 422
    r = client.post(f"/api/polls/{pid}/vote", json={"option": 1}).json()
    assert r["voted"] == 1 and r["counts"] == [0, 1] and r["total"] == 1
    again = client.post(f"/api/polls/{pid}/vote", json={"option": 0}).json()
    assert again["counts"] == [0, 1] and again["voted"] == 1  # second vote ignored
    assert any(i["kind"] == "poll" for i in client.get("/api/live").json()["items"])


def test_missing_topic_and_bot(client, db):
    assert "missing" in [t["slug"] for t in client.get("/api/push/config").json()["topics"]]
    from app.whatsapp import reply_for
    assert "/missing" in reply_for(db, "missing")
