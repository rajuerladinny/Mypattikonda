from datetime import datetime, timedelta, timezone

import httpx
from sqlalchemy import select

from app import news
from app.models import NewsFeed, NewsItem

# Sample items are dated yesterday, so they are always inside the 7-day window the site keeps.
DAY = (datetime.now(timezone.utc) - timedelta(days=1)).replace(hour=10, minute=0, second=0, microsecond=0)
RFC = DAY.strftime("%a, %d %b %Y")

RSS = f"""<?xml version="1.0"?><rss version="2.0"><channel><title>Google News</title>
<item><title>India beat Australia by 5 wickets - The Hindu</title><link>https://example.org/a</link>
<description>&lt;a href="x"&gt;India beat Australia by 5 wickets&lt;/a&gt;&amp;nbsp;The Hindu</description>
<pubDate>{RFC} 10:00:00 GMT</pubDate><source url="https://thehindu.com">The Hindu</source></item>
<item><title>Second story</title><link>https://example.org/b</link>
<description>&lt;p&gt;A longer summary that says something more than the headline does, with &lt;b&gt;tags&lt;/b&gt; removed.&lt;/p&gt;</description>
<pubDate>{RFC} 09:00:00 GMT</pubDate></item>
<item><title>Bad link</title><link>javascript:alert(1)</link></item>
</channel></rss>""".encode()

ATOM = f"""<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Film news</title>
<entry><title>Trailer released</title><link rel="alternate" href="https://example.org/t"/>
<summary>The trailer for the new Telugu film was released today.</summary><updated>{DAY:%Y-%m-%d}T08:00:00Z</updated>
<author><name>Film Desk</name></author></entry></feed>""".encode()


def test_parse_rss_strips_publisher_and_html():
    items = news.parse_feed(RSS)
    assert [i["title"] for i in items] == ["India beat Australia by 5 wickets", "Second story"]  # bad link dropped
    assert items[0]["source_name"] == "The Hindu" and items[0]["summary"] is None  # summary only repeated title
    assert "<" not in items[1]["summary"] and items[1]["summary"].startswith("A longer summary")
    assert items[0]["published_at"] == DAY


def test_parse_atom():
    (item,) = news.parse_feed(ATOM)
    assert item["url"] == "https://example.org/t" and item["source_name"] == "Film Desk"


def _client(body: bytes, status: int = 200) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(lambda req: httpx.Response(status, content=body)))


def test_refresh_dedupes_and_records_errors(db, client):
    db.query(NewsFeed).delete()
    good = NewsFeed(section="cricket", name="Test cricket", url="https://feeds.test/c", language="en")
    db.add(good)
    db.commit()
    assert news.refresh_all(db, _client(RSS)) == {"Test cricket": 2}
    assert news.refresh_all(db, _client(RSS)) == {"Test cricket": 0}  # same links aren't stored twice
    body = client.get("/api/news", params={"section": "cricket"}).json()
    assert [i["title"] for i in body["items"]] == ["India beat Australia by 5 wickets", "Second story"]
    assert body["items"][0]["url"] == "https://example.org/a" and body["updated_at"]

    news.refresh_all(db, _client(b"nope", 500))
    db.refresh(good)
    assert good.last_error and "500" in good.last_error
    # Existing headlines stay visible when a refresh fails.
    assert len(client.get("/api/news", params={"section": "cricket"}).json()["items"]) == 2


def test_hide_item_and_disable_feed(db, client, editor):
    db.query(NewsFeed).delete()
    f = NewsFeed(section="cinema", name="Film", url="https://feeds.test/f", language="te")
    db.add(f)
    db.commit()
    news.refresh_all(db, _client(ATOM))
    item_id = client.get("/api/news", params={"section": "cinema"}).json()["items"][0]["id"]
    assert client.patch(f"/api/admin/news/items/{item_id}", params={"hidden": True}).status_code == 401
    client.patch(f"/api/admin/news/items/{item_id}", params={"hidden": True}, headers=editor)
    assert client.get("/api/news", params={"section": "cinema"}).json()["items"] == []
    client.patch(f"/api/admin/news/items/{item_id}", params={"hidden": False}, headers=editor)
    client.patch(f"/api/admin/news/feeds/{f.id}", params={"enabled": False}, headers=editor)
    assert client.get("/api/news", params={"section": "cinema"}).json()["items"] == []


def test_prune_old_headlines(db):
    db.query(NewsFeed).delete()
    f = NewsFeed(section="trending", name="T", url="https://feeds.test/t")
    db.add(f)
    db.flush()
    old = datetime.now(timezone.utc) - timedelta(days=8)
    db.add(NewsItem(feed_id=f.id, section="trending", title="Old", url="https://example.org/old", published_at=old))
    db.commit()
    news.prune(db)
    db.commit()
    assert db.scalar(select(NewsItem).where(NewsItem.title == "Old")) is None


def test_learn_articles(client, editor):
    cards = client.get("/api/articles").json()
    assert [c["slug"] for c in cards][:2] == ["what-is-ai", "using-ai-chatbots-safely"]
    assert all(c["title_te"] for c in cards)
    art = client.get("/api/articles/spot-upi-and-online-scams").json()
    assert "1930" in art["body_en"] and "1930" in art["body_te"]
    r = client.post("/api/admin/articles", headers=editor, json={
        "slug": "draft-piece", "title_en": "Draft", "summary_en": "A draft summary text.", "body_en": "x" * 60})
    assert r.status_code == 201
    assert client.get("/api/articles/draft-piece").status_code == 404
    client.post("/api/admin/articles/draft-piece/status/published", headers=editor)
    assert client.get("/api/articles/draft-piece").json()["published_at"]


def test_social_media_posts_are_skipped():
    from app import news
    assert news.is_social("Instagram") and news.is_social("youtube.com") and news.is_social("X")
    assert not news.is_social("Eenadu") and not news.is_social("The Times of India")


def test_tech_and_jobs_headlines_get_their_own_tabs(db, client):
    from app.services import local_now
    now = local_now()
    for section, title in (("tech", "New open AI model released"), ("jobs", "APPSC Group 2 notification out")):
        f = NewsFeed(section=section, name=f"T {section}", url=f"https://feeds.test/{section}", language="en")
        db.add(f)
        db.flush()
        db.add(NewsItem(feed_id=f.id, section=section, title=title, url=f"https://example.org/{section}", published_at=now - timedelta(hours=1)))
    db.commit()
    for section, title in (("tech", "New open AI model released"), ("jobs", "APPSC Group 2 notification out")):
        assert [i["title"] for i in client.get(f"/api/news?section={section}").json()["items"]] == [title]
    kinds = {i["kind"]: i for i in client.get("/api/live").json()["items"]}
    assert kinds["tech"]["external"] and kinds["jobs"]["url"] == "https://example.org/jobs"
    s = client.get("/api/sections").json()
    assert s["tech_news"] == 1 and s["job_news"] == 1
    # Headline tabs aren't town news, so the welcome note still shows on a quiet town
    assert any(i["kind"] == "welcome" for i in client.get("/api/live").json()["items"])


def test_nipah_alert_shows_while_health_news_is_fresh(db, client):
    from app.services import local_now
    assert not any(i["url"] == "/nipah" for i in client.get("/api/ticker").json()["items"])
    f = NewsFeed(section="health", name="T health", url="https://feeds.test/health", language="en")
    db.add(f)
    db.flush()
    old = NewsItem(feed_id=f.id, section="health", title="Old Nipah story", url="https://example.org/old", published_at=local_now() - timedelta(days=30))
    db.add(old)
    db.commit()
    assert not any(i["url"] == "/nipah" for i in client.get("/api/ticker").json()["items"])  # stale news: no alert
    db.add(NewsItem(feed_id=f.id, section="health", title="Nipah: state on alert", url="https://example.org/new", published_at=local_now() - timedelta(hours=2)))
    db.commit()
    items = client.get("/api/ticker").json()["items"]
    assert items[0]["url"] == "/nipah" and items[0]["kind"] == "alert"  # first in the strip
    assert client.get("/api/news?section=health").json()["items"][0]["title"] == "Nipah: state on alert"
    assert client.get("/api/sections").json()["health_news"] == 1  # only recent news counts


def _feed(db, section="trending", url="https://feeds.test/top"):
    f = NewsFeed(section=section, name="T top", url=url, language="en")
    db.add(f)
    db.flush()
    return f


def test_trending_keeps_the_feed_order_not_newest_first(db, client):
    f = _feed(db)
    now = datetime.now(timezone.utc)
    # Google puts the big story first even though smaller ones are newer.
    items = [{"title": "Big story", "summary": None, "url": "https://e.org/big", "source_name": "A", "published_at": now - timedelta(hours=20)},
             {"title": "Small newer story", "summary": None, "url": "https://e.org/small", "source_name": "B", "published_at": now - timedelta(minutes=5)}]
    assert news.store_items(db, f, items) == 2
    f.last_fetched_at = now
    db.commit()
    assert [i["title"] for i in client.get("/api/news?section=trending").json()["items"]] == ["Big story", "Small newer story"]
    # Next fetch: the order changes, nothing new is added, and the places are updated.
    assert news.store_items(db, f, list(reversed(items))) == 0
    f.last_fetched_at = datetime.now(timezone.utc)
    db.commit()
    assert [i["title"] for i in client.get("/api/news?section=trending").json()["items"]] == ["Small newer story", "Big story"]
    # Other sections stay newest first.
    c = _feed(db, "cricket", "https://feeds.test/cricket")
    news.store_items(db, c, [dict(items[0], url="https://e.org/c1"), dict(items[1], url="https://e.org/c2")])
    db.commit()
    assert [i["title"] for i in client.get("/api/news?section=cricket").json()["items"]] == ["Small newer story", "Big story"]


def test_big_story_is_pinned_when_many_publishers_carry_it(db, client):
    f = _feed(db)
    now = datetime.now(timezone.utc)
    rows = [{"title": f"Cyclone Montha nears coast, update {n}", "summary": None, "url": f"https://e.org/m{n}", "source_name": f"Paper {n}",
             "published_at": now - timedelta(hours=n + 1)} for n in range(5)]
    rows += [{"title": f"India and Telangana news after {n} days", "summary": None, "url": f"https://e.org/x{n}", "source_name": f"Paper {n}",
              "published_at": now - timedelta(hours=n)} for n in range(10)]  # only ordinary words: never a big story
    names = ["Ravi", "Sita", "Anil", "Kiran", "Lakshmi", "Suresh", "Divya", "Mahesh"]
    rows += [{"title": f"{who} wins gold at the state meet", "summary": None, "url": f"https://e.org/w{n}", "source_name": f"Paper {n}",
              "published_at": now - timedelta(hours=n)} for n, who in enumerate(names)]  # 8 publishers, but "wins" isn't a name
    news.store_items(db, f, rows)
    f.last_fetched_at = now
    db.commit()
    assert client.get("/api/news?section=trending").json()["big_story"] is None  # 5 publishers: not yet
    news.store_items(db, f, [{"title": "Cyclone Montha makes landfall", "summary": None, "url": "https://e.org/m9", "source_name": "Paper 9",
                              "published_at": now}])
    db.commit()
    big = client.get("/api/news?section=trending").json()["big_story"]
    assert big["label"] == "Cyclone Montha" and big["sources"] == 6 and len(big["items"]) == 4
    assert big["items"][0]["title"] == "Cyclone Montha makes landfall"
    assert any(t["id"] == "big-story" and "Montha" in t["text_en"] for t in client.get("/api/ticker").json()["items"])
    # Two days later it has gone by itself.
    db.execute(NewsItem.__table__.update().values(published_at=now - timedelta(days=3)))
    db.commit()
    assert client.get("/api/news?section=trending").json()["big_story"] is None


def test_http_429_cools_down_entire_host_but_not_other_publishers(db):
    db.query(NewsFeed).delete()
    feeds = [
        NewsFeed(section="trending", name="Google 1", url="https://news.google.com/rss?q=one"),
        NewsFeed(section="trending", name="Google 2", url="https://news.google.com/rss?q=two"),
        NewsFeed(section="cricket", name="Independent", url="https://other.example.org/rss"),
    ]
    db.add_all(feeds)
    db.commit()

    requests = []
    permitted = [False]

    def handle(request):
        requests.append(str(request.url))
        if request.url.host == "news.google.com" and not permitted[0]:
            return httpx.Response(429)
        return httpx.Response(200, content=RSS)

    with httpx.Client(transport=httpx.MockTransport(handle)) as transport:
        result = news.refresh_all(db, transport)
        assert result["Google 1"] == result["Google 2"] == 0
        assert result["Independent"] == 2
        assert [url.split("/")[2] for url in requests] == ["news.google.com", "other.example.org"]
        assert feeds[0].last_error.startswith("HTTP 429:")
        assert feeds[1].last_fetched_at is None  # skipped rather than falsely recorded as checked

        requests.clear()
        news.refresh_all(db, transport)
        assert [url.split("/")[2] for url in requests] == ["other.example.org"]

        # After the cooldown an upstream that recovered can be tried again.
        permitted[0] = True
        feeds[0].last_fetched_at = datetime.now(timezone.utc) - news.RATE_LIMIT_PAUSE - timedelta(minutes=1)
        db.commit()
        requests.clear()
        news.refresh_all(db, transport)
        assert [url.split("/")[2] for url in requests] == [
            "news.google.com", "news.google.com", "other.example.org",
        ]
        assert feeds[0].last_error is None
        assert feeds[1].last_error is None


def test_legacy_http_429_error_also_respects_cooldown(db):
    db.query(NewsFeed).delete()
    feed = NewsFeed(section="trending", name="Old 429", url="https://news.google.com/rss")
    feed.last_error = "HTTPStatusError: Client error '429 Too Many Requests' for url ..."
    feed.last_fetched_at = datetime.now(timezone.utc)
    db.add(feed)
    db.commit()
    requests = []

    def handle(request):
        requests.append(request)
        return httpx.Response(200, content=RSS)

    with httpx.Client(transport=httpx.MockTransport(handle)) as transport:
        assert news.refresh_all(db, transport) == {"Old 429": 0}
    assert not requests


def test_big_story_leaves_out_someone_else_with_the_same_name(db, client):
    f = _feed(db)
    now = datetime.now(timezone.utc)

    def add(titles, start=0):
        news.store_items(db, f, [{"title": t, "summary": None, "url": f"https://e.org/h{start + n}", "source_name": f"Paper {start + n}",
                                  "published_at": now - timedelta(hours=2)} for n, t in enumerate(titles)])
        f.last_fetched_at = now
        db.commit()

    news.store_items(db, f, [{"title": "Court orders probe into the death of Rubel Sheikh", "summary": None, "url": "https://e.org/r",
                              "source_name": "Law Paper", "published_at": now}])
    add([f"Leaders respond after Sheikh Hasina speaks, part {n}" for n in range(5)])
    # Six publishers carry "Sheikh", but only five are about her: not yet.
    assert client.get("/api/news?section=trending").json()["big_story"] is None
    add(["Dhaka stays tense as Sheikh Hasina plans to return"], 5)
    big = client.get("/api/news?section=trending").json()["big_story"]
    assert big["label"] == "Sheikh Hasina" and big["sources"] == 6
    assert all("Hasina" in i["title"] for i in big["items"])

