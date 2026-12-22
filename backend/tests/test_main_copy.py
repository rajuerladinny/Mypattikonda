"""Pages that are the same in several towns have one main copy for search engines (app/main_copy.py)."""

import re

import pytest
from sqlalchemy import select, update

from app import locations, main_copy
from app import services as svc
from app.models import Category, Guide, Location, Place
from tests.sitemaps import whole_sitemap
from tests.test_ooru_paths import site  # noqa: F401

HOST = "https://manaooru.example"


@pytest.fixture
def towns(db):
    """Pattikonda, Adoni and Gooty open; one place in all three, right next to Gooty."""
    db.execute(update(Location).where(Location.slug.in_(["adoni", "gooty"])).values(status="published"))
    db.commit()
    locations.refresh(db)
    visit = db.scalar(select(Category).where(Category.group_key == "visit", Category.status == "published"))
    for slug in ("pattikonda", "adoni", "gooty"):
        with locations.using(locations.get(slug)):
            db.add(Place(slug="old-fort-x", category_id=visit.id, name_en="Old Fort X", summary="A fort on a hill.", status="published",
                         latitude=15.12, longitude=77.63))
            db.commit()
    main_copy._kept = None
    yield
    main_copy._kept = None


def _tags(r):
    return r.headers.get("link"), re.findall(r'<link rel="canonical" href="([^"]+)"', r.text), r.text.count("hreflang=\"te-IN\"")


def test_one_main_copy_is_named_and_the_others_still_open(client, site, towns):  # noqa: F811
    # The first town has the main copy of the pages every town shares.
    r = client.get("/tirumala")
    assert _tags(r) == (None, [f"{HOST}/tirumala"], 1)
    r = client.get("/adoni/tirumala?lang=te")
    assert r.status_code == 200 and _tags(r) == (f'<{HOST}/tirumala?lang=te>; rel="canonical"', [], 0)
    # A link shared from the copy stays in the reader's own town.
    assert f'<meta property="og:url" content="{HOST}/adoni/tirumala?lang=te" />' in r.text and "noindex" not in r.text
    # A place's main copy is in the town nearest to it.
    assert _tags(client.get("/gooty/visit/old-fort-x"))[:2] == (None, [f"{HOST}/gooty/visit/old-fort-x"])
    for town in ("", "/adoni"):
        assert _tags(client.get(town + "/visit/old-fort-x")) == (f'<{HOST}/gooty/visit/old-fort-x>; rel="canonical"', [], 0)
    # Pages about the town itself are never copies.
    for path in ("/", "/buses", "/market-prices", "/schemes", "/shops", "/weather"):
        assert client.get("/adoni" + path).headers.get("link") is None, path


def test_sitemaps_list_only_main_copies(client, site, towns):  # noqa: F811
    listed = re.findall(r"<loc>(.*?)</loc>", whole_sitemap(client))
    assert [u for u in listed if "old-fort-x" in u] == [f"{HOST}/gooty/visit/old-fort-x", f"{HOST}/gooty/visit/old-fort-x?lang=te"]
    assert f"{HOST}/tirumala" in listed and f"{HOST}/adoni/tirumala" not in listed and f"{HOST}/adoni/buses" in listed
    for u in listed:  # every address listed is its own main page
        r = client.get(u.removeprefix(HOST))
        assert r.headers.get("link") is None and f'<link rel="canonical" href="{u}" />' in r.text, u


def test_a_town_that_changes_its_text_gets_its_own_page_back(client, site, towns, db):  # noqa: F811
    assert client.get("/adoni/visit/old-fort-x").headers.get("link")
    with locations.using(locations.get("adoni")):
        db.scalar(select(Place).where(Place.slug == "old-fort-x")).summary = "How to reach the fort from Adoni."
        db.commit()
    assert client.get("/adoni/visit/old-fort-x").headers.get("link")  # kept for ten minutes
    main_copy._kept = None
    assert _tags(client.get("/adoni/visit/old-fort-x"))[:2] == (None, [f"{HOST}/adoni/visit/old-fort-x"])
    assert client.get("/visit/old-fort-x").headers["link"].startswith(f"<{HOST}/gooty/")


def test_a_state_guide_never_points_to_another_states_town(client, site, towns, db):  # noqa: F811
    db.execute(update(Location).where(Location.slug == "bengaluru").values(status="published"))
    text = dict(title_en="A guide", summary_en="s", where_en="w", status="published")
    db.add_all([Guide(slug="ka-guide-x", state="Karnataka", **text), Guide(slug="ap-guide-x", state="Andhra Pradesh", **text)])
    db.commit()
    locations.refresh(db)
    assert client.get("/bengaluru/guides/ka-guide-x").headers.get("link") is None
    assert client.get("/adoni/guides/ap-guide-x").headers["link"] == f'<{HOST}/guides/ap-guide-x>; rel="canonical"'
    assert client.get("/bengaluru/tirumala").headers.get("link") is None
    assert svc.get_settings().site_url == HOST
