"""Discovery (M15): every address in the sitemap opens, says it is itself and may be indexed; drafts stay out; a shared
link keeps its language in its title, picture and structured data."""
import json
import re

from sqlalchemy import update

from app import locations, logos
from app.models import Location
from tests.sitemaps import whole_sitemap
from tests.test_banks import _load
from tests.test_seo import _jsonld, site  # noqa: F401  (fixture)

HOST = "https://pattikonda.example"


def _publish(db, slug):
    db.execute(update(Location).where(Location.slug == slug).values(status="published"))
    db.commit()
    locations.refresh(db)


def test_the_index_lists_live_towns_only(client, site, db):  # noqa: F811
    index = client.get("/sitemap.xml")
    assert index.headers["content-type"].startswith("application/xml") and "<sitemapindex" in index.text
    assert f"{HOST}/sitemap-pattikonda.xml" in index.text and "sitemap-adoni" not in index.text
    assert client.get("/sitemap-adoni.xml").status_code == 404  # still a draft
    assert client.get("/sitemap-nowhere.xml").status_code == 404
    _publish(db, "adoni")
    assert f"{HOST}/sitemap-adoni.xml" in client.get("/sitemap.xml").text
    adoni = re.findall(r"<loc>(.*?)</loc>", client.get("/sitemap-adoni.xml").text)
    assert adoni and all(a.startswith(f"{HOST}/adoni/") for a in adoni)
    assert client.head("/sitemap-adoni.xml").status_code == 200


def test_every_address_opens_as_itself(client, site, db):  # noqa: F811
    _load(db)
    _publish(db, "bengaluru")
    addresses = re.findall(r"<loc>(.*?)</loc>", whole_sitemap(client))
    assert len(addresses) > 100 and len(addresses) == len(set(addresses))
    wrong = []
    for address in addresses:
        r = client.get(address.removeprefix(HOST), follow_redirects=False)
        lang = (re.search(r"lang=(\w+)", address) or [None, "en"])[1]
        good = (r.status_code == 200 and f'<link rel="canonical" href="{address}" />' in r.text
                and f'<meta property="og:url" content="{address}" />' in r.text
                and f'<html lang="{lang}"' in r.text and 'content="noindex' not in r.text)
        if not good:
            wrong.append((address, r.status_code))
        for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', r.text):
            json.loads(block)
    assert not wrong, wrong[:10]


def test_share_preview_is_in_the_links_language(client, site, db):  # noqa: F811
    en, te = client.get("/buses").text, client.get("/buses?lang=te").text
    for page in (en, te):
        assert '<meta property="og:image:width" content="1200" />' in page and "og:image:alt" in page
    picture = re.search(r'og:image" content="https://pattikonda.example([^"]+)"', te).group(1).replace("&amp;", "&")
    assert picture.endswith("&lang=te") and "lang=" not in re.search(r'og:image" content="([^"]+)"', en).group(1)
    local = client.get(picture)
    assert local.status_code == 200 and local.headers["content-type"] == "image/png"
    assert int.from_bytes(local.content[16:20], "big") == 1200
    assert local.content != client.get("/api/brand/pattikonda/share.png").content
    # A language the town doesn't use gives the English picture, not an error.
    assert client.get("/api/brand/pattikonda/share.png?lang=kn").content == client.get("/api/brand/pattikonda/share.png").content


def test_no_broken_letters_when_the_server_cannot_join_them(client, monkeypatch):
    logos.share_png_local.cache_clear()
    monkeypatch.setattr(logos.features, "check", lambda _: False)
    try:
        assert logos.share_png_local("letter", "#2F7D4A", "P", "పత్తికొండ", "te") is None
        assert client.get("/api/brand/pattikonda/share.png?lang=te").content == client.get("/api/brand/pattikonda/share.png").content
    finally:
        logos.share_png_local.cache_clear()


def test_a_bank_branch_is_described_in_both_languages(client, site, db):  # noqa: F811
    _load(db)
    en, te = client.get("/banks/SBIN0000981").text, client.get("/banks/SBIN0000981?lang=te").text
    title = [re.search(r"<title>(.*?)</title>", p).group(1) for p in (en, te)]
    assert "Pattikonda IFSC: SBIN0000981" in title[0] and "Pattikonda IFSC కోడ్: SBIN0000981" in title[1]
    ld = next(d for d in _jsonld(en) if d["@type"] == "BankOrCreditUnion")
    assert ld["identifier"]["value"] == "SBIN0000981" and ld["address"]["addressRegion"] == "Andhra Pradesh"
