"""The picture of a shared link (share_card.py): one for every town, area page and trip, small enough to be shown."""

import io

from PIL import Image

from app import locations, logos, share_card


def _open(r):
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg", r.text[:200]
    assert len(r.content) < 280_000  # WhatsApp leaves out big pictures (about 300 KB)
    img = Image.open(io.BytesIO(r.content))
    assert img.size == (1200, 630)
    return r.content


def test_every_town_has_its_own_picture_and_a_credited_photo(client):
    towns = locations.everywhere()
    pictures = {_open(client.get(f"/api/brand/{t.slug}/share.jpg")) for t in towns}
    assert len(pictures) == len(towns) >= 11
    for slug in logos.BUILT_IN:
        file, credit, _ = share_card.photo_of(slug)
        assert file.is_file() and (credit or slug == "pattikonda"), slug  # Pattikonda's is our own painting
    # Links shared earlier keep working.
    assert client.get("/api/brand/adoni/share.png").content == client.get("/api/brand/adoni/share.jpg").content


def test_a_town_without_a_photo_gets_the_drawn_map(client, monkeypatch):
    monkeypatch.setattr(share_card, "photo_of", lambda _: None)
    share_card.town.cache_clear()
    try:
        _open(client.get("/api/brand/adoni/share.jpg?lang=te"))
    finally:
        share_card.town.cache_clear()


def test_words_exist_in_every_language_and_every_letter_can_be_drawn():
    assert all(len(w) == 3 and all(w) for w in share_card.WORDS.values())
    texts = [*(x for w in share_card.WORDS.values() for x in w), *share_card.SITE.values(), *share_card.MOTTO.values()]
    texts += [t for h in map(locations.get, logos.BUILT_IN) if h for t in (h.name_en, h.name_te)]
    for script, text in {r for t in texts for r in share_card._runs(t)}:
        font = share_card._font(script, 40, 700)
        missing = bytes(font.getmask("\U0010ffff"))
        for ch in text.strip():
            assert ch in "\u200c\u200d" or bytes(font.getmask(ch)) != missing, (script, ch, text)
    # The name and its line never run into each other however long the name is.
    pen = share_card.Pen(Image.new("RGB", (10, 10)))
    long = "Sri Venkateswara Swamy Temple Extension Second Stage"
    assert pen.width(pen.cut(long, 54, 520), 54) <= 520
