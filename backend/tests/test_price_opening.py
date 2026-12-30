"""A market's price page opens on a crop that has a price."""
from datetime import timedelta

from app import mandi, services as svc
from app.models import MarketPrice
from tests.test_seo import site  # noqa: F401 - the fixture that serves pages


def _add(db, market, crop, days_ago=0):
    db.add(MarketPrice(market=market, commodity=crop, price_date=svc.local_today() - timedelta(days=days_ago),
                       min_paise=2461, max_paise=2461, modal_paise=2461, source="Agmarknet via data.gov.in"))
    db.commit()


def _opens(client, market):
    return [c["slug"] for c in client.get("/api/commodities", params={"market": market}).json() if c["opens"]]


def test_opening_crop_rule():
    t = svc.local_today()
    assert mandi.opening_crop({}, t) is None
    assert mandi.opening_crop({"tomato": t - timedelta(days=5), "paddy": t}, t) == "paddy"
    assert mandi.opening_crop({"tomato": t, "paddy": t}, t) == "tomato"
    assert mandi.opening_crop({"tomato": t - timedelta(days=90), "paddy": t}, t) == "paddy"
    assert mandi.opening_crop({"paddy": t}, t) == "paddy"


def test_a_market_without_tomato_opens_on_its_own_crop(client, site, db):
    _add(db, "Pattikonda", "paddy")
    assert _opens(client, "Pattikonda") == ["paddy"]
    page = client.get("/market-prices").text
    assert "Paddy price at Pattikonda market" in page and "Tomato rates are unavailable" not in page
    _add(db, "Pattikonda", "tomato")
    assert _opens(client, "Pattikonda") == ["tomato"]
    assert "Tomato price at Pattikonda market" in client.get("/market-prices").text


def test_no_price_opens_on_nothing(client):
    assert _opens(client, "Gooty") == []
