"""The news pages carry their headlines, with the ones that name the town first (app/news_page.py)."""

import html
import re
from datetime import timedelta

from sqlalchemy import select

from app import locations, news_page
from app.learn_content import FEEDS
from app.models import NewsFeed, NewsItem
from app.services import local_now
from tests.test_seo import site  # noqa: F401


def _add(db, section, *titles, state=None, lang="en", hours=1):
    feed = NewsFeed(section=section, name=f"T {section} {lang}", url=f"https://feeds.test/{section}-{lang}", language=lang, state=state or "Andhra Pradesh")
    db.add(feed)
    db.flush()
    for n, t in enumerate(titles):
        db.add(NewsItem(feed_id=feed.id, section=section, title=t, url=f"https://example.org/{section}-{lang}-{n}", language=lang,
                        source_name="Example Daily", published_at=local_now() - timedelta(hours=hours + n)))
    db.commit()
    return feed


def _page(client, path):
    page = client.get(path).text
    return html.unescape(re.search(r"<title>(.*?)</title>", page).group(1)), html.unescape(re.search(r"<main>(.*?)</main>", page, re.S).group(1)), page


def test_headlines_are_in_the_page_with_their_publisher(client, site, db):  # noqa: F811
    _add(db, "cricket", "India win the <b>final</b>", "Second story")
    _add(db, "cricket", "భారత్ గెలుపు", lang="te")
    title, main, raw = _page(client, "/news/cricket")
    assert title.startswith("Cricket news today")
    assert "India win the &lt;b&gt;final" in raw and "Example Daily" in main  # a headline is text, never markup
    assert re.search(r'<a href="https://example.org/cricket-en-0" rel="noopener noreferrer nofollow">', raw)
    assert "noindex" not in raw
    te_title, te_main, _ = _page(client, "/news/cricket?lang=te")
    assert te_title.startswith("ఈరోజు క్రికెట్ వార్తలు") and "భారత్ గెలుపు" in te_main and "Second story" not in te_main


def test_old_headlines_are_not_called_todays(client, site, db):  # noqa: F811
    _add(db, "tech", "An older story", hours=40)
    assert _page(client, "/news/tech")[0].startswith("AI and tech news ·")


def test_headlines_that_name_the_town_come_first(client, site, db):  # noqa: F811
    _add(db, "trending", "A national story", "New bridge at Pattikonda opens", "Kurnool gets rain", "Pattikondas are not a town")
    _, main, _ = _page(client, "/news/trending")
    first = main.split("<h2>")[1]
    assert first.startswith("Pattikonda and Kurnool district in the news") and "New bridge" in first and "Kurnool gets rain" in first
    assert "A national story" not in first and "Pattikondas" not in first
    assert [i["title"] for i in client.get("/api/news?section=trending").json()["town_items"]][:1] == ["New bridge at Pattikonda opens"]
    assert "in the news" not in _page(client, "/adoni/news/trending")[1].split("Kurnool gets rain")[0].replace("Adoni and Kurnool district in the news", "")


def test_other_sections_put_the_town_below_their_own_headlines(client, site, db):  # noqa: F811
    _add(db, "trending", "Accident near Pattikonda")
    _add(db, "jobs", "Clerk posts open")
    _, main, raw = _page(client, "/news/jobs")
    assert main.index("Clerk posts open") < main.index("Accident near Pattikonda")
    assert "Accident" not in re.search(r'name="description" content="(.*?)"', raw).group(1)


def test_names_that_are_not_the_town(client, db):
    """The actor NTR isn't NTR district, and a brinjal curry isn't Gooty."""
    _add(db, "cinema", "NTR starts a new film", "గుత్తి వంకాయ కూర", "గుత్తి కోటలో వేడుక")
    with locations.using("vijayawada"):
        assert news_page.of_town(db) == []
    with locations.using("gooty"):
        assert [i.title for i in news_page.of_town(db)] == ["గుత్తి కోటలో వేడుక"]


def test_a_news_page_without_headlines_stays_out_of_search(client, site):  # noqa: F811
    title, main, raw = _page(client, "/news/jobs")
    assert title.startswith("Job notifications ·") and 'content="noindex' in raw


def test_bengaluru_says_kannada_cinema(client, site, db):  # noqa: F811
    _add(db, "cinema", "A Kannada film opens", state="Karnataka")
    assert _page(client, "/bengaluru/news/cinema")[0].startswith("Kannada cinema news today")


def test_feeds_for_every_town_have_no_state(client, db):
    """An empty state used to take the current town's, so Bengaluru had no cricket news."""
    from app.seed import _seed_learn_and_feeds

    with locations.using("pattikonda"):
        _seed_learn_and_feeds(db)
        db.commit()
    rows = dict(db.execute(select(NewsFeed.url, NewsFeed.state).execution_options(all_locations=True)).all())
    for _, name, url, _, state in FEEDS:
        assert rows.get(url) == state, name


def test_a_story_that_comes_twice_is_shown_once(client, db):
    _add(db, "cinema", "Director's next is a thriller", "Another film", "Director’s  next is a thriller".replace("’", "'"))
    assert [i["title"] for i in client.get("/api/news?section=cinema").json()["items"]] == ["Director's next is a thriller", "Another film"]


def test_health_news_stays_out_of_the_towns_block(client, db):
    _add(db, "health", "Kurnool hospital opens a new ward")
    assert client.get("/api/news?section=trending").json()["town_items"] == []
