"""The answers written into each page (app/page_data.py) are the ones their own addresses give."""

import json
import re
from pathlib import Path

import pytest

from app import page_data
from app.config import get_settings
from app.routers import pages

FOUND = re.compile(r'<script type="application/json" id="page-data">(.*?)</script>')


@pytest.fixture(autouse=True)
def built(tmp_path, monkeypatch):
    (tmp_path / "index.html").write_text('<!doctype html><html lang="en"><head><title>x</title></head><body><div id="root"></div></body></html>')
    monkeypatch.setattr(get_settings(), "frontend_dist", tmp_path)
    page_data.forget()
    yield
    page_data.forget()


def read(client, path):
    [text] = FOUND.findall(client.get(path).text)
    return json.loads(text)


@pytest.mark.parametrize("path,slug", [("/", "pattikonda"), ("/bengaluru/", "bengaluru"), ("/adoni/", "adoni")])
def test_home_carries_the_same_answers_as_the_api(client, path, slug):
    page = read(client, path)
    assert page["town"] == slug
    got = {json.dumps(name): value for name, value in page["data"]}
    checked = 0
    for name, address, _, _ in page_data.EVERY_PAGE + page_data.HOME:
        api = client.get("/api" + address, headers={"X-Location": slug})
        if api.status_code != 200 or len(json.dumps(api.json(), ensure_ascii=False).encode()) > page_data.MOST_BYTES:
            assert json.dumps(name) not in got, address
            continue
        assert got[json.dumps(name)] == api.json(), address
        checked += 1
    assert checked >= 15


def test_other_pages_carry_only_what_every_page_needs(client):
    names = [n for n, _ in read(client, "/adoni/buses")["data"]]
    assert ["sections"] in names and ["slides"] not in names and ["ticker"] not in names


def test_people_are_left_out(client):
    addresses = {a.split("?")[0] for _, a, _, _ in page_data.EVERY_PAGE + page_data.HOME}
    assert not addresses & {"/property/summary", "/live", "/wishes", "/board", "/missing", "/blood", "/essential-numbers"}


def test_a_saved_change_shows_on_the_next_page(client, editor):
    before = dict((json.dumps(n), v) for n, v in read(client, "/")["data"])['["wa-links"]']
    assert before["instagram"] != "page_data_test"
    r = client.put("/api/admin/whatsapp/links", headers=editor, json={"instagram": "page_data_test"})
    assert r.status_code == 200, r.text
    try:
        after = dict((json.dumps(n), v) for n, v in read(client, "/")["data"])['["wa-links"]']
        assert after["instagram"] == "page_data_test"
    finally:
        client.put("/api/admin/whatsapp/links", headers=editor, json={k: v for k, v in before.items() if k != "bot_on"})


def test_counting_a_visit_keeps_the_answers(monkeypatch):
    page_data._kept[("x", True)] = (0.0, [])
    page_data.written("POST", "/api/stats/view")
    page_data.written("GET", "/api/places")
    assert page_data._kept
    page_data.written("POST", "/api/admin/places")
    assert not page_data._kept


def test_one_failing_answer_does_not_stop_the_page(client, monkeypatch):
    def broken(db):
        raise RuntimeError("no")
    monkeypatch.setattr(page_data, "EVERY_PAGE", [(["sections"], "/sections", broken, None), page_data.EVERY_PAGE[1]])
    names = [n for n, _ in read(client, "/adoni/education")["data"]]
    assert names == [["ooru-list"]]


def test_first_photo():
    slide = {"photo": {"id": 1}}
    assert page_data.first_photo([[["slides"], [slide]], [["history"], {"stories": []}]]) == {"id": 1}
    assert page_data.first_photo([[["slides"], [slide]], [["history"], {"stories": [{"photo": {"id": 2}}]}]]) is None
    assert page_data.first_photo([[["slides"], [slide]]]) is None  # not known: nothing is asked for twice
    assert page_data.first_photo([[["slides"], []], [["history"], {"stories": []}]]) is None
    # Only a draft place has a photo: the town's own picture, as on its About page.
    facts = [["town-facts"], {"cover": {"photo": {"id": 3}}}]
    assert page_data.first_photo([[["slides"], []], [["history"], {"stories": []}], facts]) == {"id": 3}
    assert page_data.first_photo([[["slides"], [slide]], [["history"], {"stories": []}], facts]) == {"id": 1}
    assert page_data.first_photo([[["history"], {"stories": []}], facts]) is None
    assert page_data.first_photo([[["slides"], []], [["history"], {"stories": []}], [["town-facts"], {"cover": None}]]) is None


def test_photo_size_is_the_one_the_app_asks_for():
    text = (Path(__file__).parents[2] / "frontend/src/components/HeroSlides.tsx").read_text()
    assert f'const SIZES = "{pages.HERO_SIZES}";' in text
