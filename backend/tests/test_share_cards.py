"""Shareable price card: the summary names the town, and shares are counted per town in town health."""


def _health(client, editor, slug):
    return next(t for t in client.get("/api/admin/locations", headers=editor).json() if t["slug"] == slug)["health"]


def test_shares_counted_per_town(client, editor):
    for _ in range(3):
        assert client.post("/api/share", json={"card": "prices"}).status_code == 204
    assert client.post("/api/share", json={"card": "prices_text"}).status_code == 204
    assert client.post("/api/share?ooru=adoni", json={"card": "prices"}).status_code == 204
    assert client.post("/api/share", json={"card": "nope"}).status_code == 422
    h = _health(client, editor, "pattikonda")
    assert h["shares"] == 4 and h["shares_by_card"] == {"prices": 3, "prices_text": 1}
    assert _health(client, editor, "adoni")["shares_by_card"] == {"prices": 1}
    assert _health(client, editor, "gooty")["shares"] == 0


def test_summary_names_the_town(client):
    d = client.get("/api/market-prices/summary").json()
    assert d["town_en"] == "Pattikonda" and d["town_te"]
    assert client.get("/api/market-prices/summary?ooru=adoni").json()["town_en"] == "Adoni"
