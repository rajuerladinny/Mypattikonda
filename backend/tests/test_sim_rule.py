"""The WhatsApp SIM rule page: the same words for readers, search engines and shared links."""

import html
import re

from app import sim_rule
from tests.sitemaps import whole_sitemap
from tests.test_seo import site  # noqa: F401  (fixture)


def _texts(x):
    if isinstance(x, dict):
        for k, v in x.items():
            if k not in ("_", "source", "icon"):
                yield from _texts(v)
    elif isinstance(x, list) and len(x) == 3 and all(isinstance(t, str) for t in x):
        yield x
    elif isinstance(x, list):
        for v in x:
            yield from _texts(v)


def test_every_text_is_in_three_languages():
    w = sim_rule.words()
    rows = [*_texts({k: v for k, v in w.items() if k != "steps"}), *(list(p) for s in w["steps"] for p in zip(*s))]
    assert len(rows) > 35
    for en, te, kn in rows:
        assert en.strip() and re.search("[\u0c00-\u0c7f]", te) and re.search("[\u0c80-\u0cff]", kn), en


def test_the_page_answers_without_scripts_and_is_listed(client, site):  # noqa: F811
    w = sim_rule.words()
    for path, i in (("/whatsapp-sim?lang=en", 0), ("/whatsapp-sim?lang=te", 1), ("/bengaluru/whatsapp-sim?lang=kn", 2)):
        r = client.get(path)
        page = html.unescape(r.text)
        assert r.status_code == 200 and "card=whatsapp-sim" in page
        assert all(c["do"][i] in page for c in w["cases"]) and w["from_note"][i] in page and w["source"] in page
    assert "/whatsapp-sim<" in whole_sitemap(client)
    assert client.get("/whatsapp-sim/more").status_code == 404
    pictures = {client.get(f"/api/brand/pattikonda/share.jpg?card=whatsapp-sim&lang={x}").content for x in ("en", "te", "kn")}
    assert len(pictures) == 2  # Kannada is not a language of this town: the English one
