"""Today's ready-written WhatsApp channel post, and the editors' "posted" tick."""


def test_channel_post_is_written_and_marked_posted(client, editor):
    assert client.get("/api/admin/channel-post").status_code == 401
    d = client.get("/api/admin/channel-post", headers=editor).json()
    assert d["posted_today"] is False
    assert d["text"]["en"].startswith("*☀️ Good morning, Pattikonda*")
    assert d["text"]["en"].rstrip().endswith("/today") and "\n• " in d["text"]["en"]
    assert "శుభోదయం" in d["text"]["te"]
    task = lambda: next(t for t in client.get("/api/admin/today", headers=editor).json()["tasks"] if t["key"] == "card")  # noqa: E731
    assert task()["done"] is False

    assert client.post("/api/admin/channel-post/posted", headers=editor).status_code == 200
    assert client.get("/api/admin/channel-post", headers=editor).json()["posted_today"] is True
    assert task()["done"] is True


def test_each_town_marks_its_own_post(client, editor):
    client.post("/api/admin/channel-post/posted", headers=editor)
    assert client.get("/api/admin/channel-post", headers={**editor, "X-Location": "gooty"}).status_code in (200, 403)
    r = client.get("/api/admin/channel-post", headers={**editor, "X-Location": "gooty"})
    if r.status_code == 200:  # an editor of all towns
        assert r.json()["posted_today"] is False
