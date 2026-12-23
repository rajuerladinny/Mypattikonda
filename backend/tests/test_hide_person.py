"""Hiding one person's posts (security.author_tag) and what editors do with a reported post."""
import itertools

import pytest
from sqlalchemy import select

from app.models import Answer, Greeting, Job, LocalNews, Memory, Question
from app.security import author_tag, public_phone_tag

n = itertools.count(1)


def _news(db, phone, name):
    x = LocalNews(category="other", title=f"Story {next(n)}", body="Something happened.", lang="en", reporter_name=name,
                  contact_phone=phone, reference=f"HP-{next(n)}", manage_hash="x", status="published")
    db.add(x)
    db.commit()
    return x


def test_tags_group_a_person_and_never_say_who():
    a, b = author_tag("news", 1, "9845012345"), author_tag("news", 2, "9845012345")
    assert a == b and a[0] == "p" and "9845" not in a
    assert author_tag("wish", 1, "9845012345") != a  # a private number isn't followed from one kind of post to another
    assert author_tag("news", 1, None) != author_tag("news", 2, None) and author_tag("news", 1, None)[0] == "o"
    assert public_phone_tag("+91 98450 12345") == public_phone_tag("9845012345")


def test_a_story_without_a_name_is_not_tied_to_the_sender(client, db):
    named, same, unnamed = _news(db, "9845012301", "Ravi"), _news(db, "9845012301", "Ravi K"), _news(db, "9845012301", None)
    got = {x["id"]: x for x in client.get("/api/local-news").json()}
    assert got[named.id]["author"] == got[same.id]["author"] != got[unnamed.id]["author"]
    assert got[unnamed.id]["author"][0] == "o"
    assert "9845012301" not in str(got)


def test_questions_and_answers_by_one_phone(client, db):
    phone = "device-hide-person-1"
    for title, name in (("Where is the post office?", "Sita"), ("When is the market?", "Sita"), ("Is the road open?", None)):
        assert client.post("/api/questions", json={"topic": "other", "title": title, "asker_name": name, "lang": "en", "device": phone}).status_code == 201
    rows = db.scalars(select(Question).where(Question.sender_hash.is_not(None)).order_by(Question.id.desc()).limit(3)).all()
    assert len({q.sender_hash for q in rows}) == 1 and phone not in rows[0].sender_hash
    for q in rows:
        q.status = "published"
    db.commit()
    got = {x["title"]: x["author"] for x in client.get("/api/questions").json()}
    assert got["Where is the post office?"] == got["When is the market?"] != got["Is the road open?"]
    qid = rows[0].id
    assert client.post(f"/api/questions/{qid}/answers", json={"body": "Near the bus stand.", "device": phone}).status_code == 201
    assert client.post(f"/api/questions/{qid}/answers", json={"body": "An older app sends no id."}).status_code == 201
    db.expire_all()
    answers = db.scalars(select(Answer).where(Answer.question_id == qid)).all()
    assert sorted(a.sender_hash is None for a in answers) == [False, True]


@pytest.mark.parametrize("kind", ["news", "wish", "memory"])
def test_an_editor_acts_on_the_reported_post_not_on_a_job_with_the_same_number(client, db, editor, kind):
    if kind == "news":
        post = _news(db, "9845012302", "Ravi")
    elif kind == "wish":
        from datetime import date, timedelta
        post = Greeting(kind="birthday", person_name="Sita", message="Many happy returns", from_text="Ravi", contact_phone="9845012302", lang="en",
                        event_date=date.today(), expires_on=date.today() + timedelta(days=5), reference=f"HP-{next(n)}", manage_hash="x", status="published")
    else:
        post = Memory(body="The old bus stand", name="Ravi", contact_phone="9845012302", lang="en", reference=f"HP-{next(n)}", status="published")
    db.add(post)
    db.commit()
    jobs = {j.id: j.status for j in db.scalars(select(Job))}
    assert client.post("/api/report", json={"kind": kind, "id": post.id, "reason": "offensive"}).status_code == 201
    assert any(r["kind"] == kind and r["id"] == post.id for r in client.get("/api/admin/reports", headers=editor).json())
    assert client.post(f"/api/admin/reports/{kind}/{post.id}/remove").status_code == 401
    for action, status in (("remove", "archived"), ("publish", "published")):
        assert client.post(f"/api/admin/reports/{kind}/{post.id}/{action}", headers=editor).status_code == 200
        db.expire_all()
        assert post.status == status
    assert not any(r["kind"] == kind and r["id"] == post.id for r in client.get("/api/admin/reports", headers=editor).json())
    assert {j.id: j.status for j in db.scalars(select(Job))} == jobs
    assert client.post(f"/api/admin/reports/other/{post.id}/remove", headers=editor).status_code == 404
