"""The market price page: a crop's month, the markets around, every crop and the choice of markets."""
from datetime import timedelta

from app import locations, mandi, market_page, services as svc
from app.models import MarketPrice
from tests.test_seo import site  # noqa: F401 - the fixture that serves pages


def _add(db, market, crop, rupees_kg, days_ago=0):
    p = round(rupees_kg * 100)
    db.add(MarketPrice(market=market, commodity=crop, price_date=svc.local_today() - timedelta(days=days_ago),
                       min_paise=p - 100, max_paise=p + 200, modal_paise=p, source="Agmarknet via data.gov.in"))
    db.commit()


def test_every_market_is_complete():
    markets = mandi.MARKET_DATA["markets"]
    assert set(market_page.LOOK) == set(mandi.COMMODITIES)
    for town, near in mandi.MARKET_DATA["roads"].items():
        assert locations.get(town) and list(near.values()) == sorted(near.values())
        assert set(near) <= set(markets)
    assert all(m["name"][0] and m["name"][1] and m["match"] and m["state"] for m in markets.values())


def test_the_state_keeps_same_named_places_apart():
    assert mandi.market_name("Alur APMC", "Andhra Pradesh") == "Alur" and mandi.market_name("Alur APMC", "Karnataka") is None
    assert mandi.market_name("RYTHU BAZAR MEHDIPATNAM", "Telangana") == "Mehdipatnam"
    assert mandi.market_name("Kanchekacherla APMC", "Andhra Pradesh") == "Kanchikacherla"
    assert mandi.market_name("Malur APMC", "Karnataka") is None


def test_one_crop_its_month_and_the_markets_around(client, db):
    for ago, price in ((9, 10), (8, 12), (1, 10), (0, 14)):
        _add(db, "Pattikonda", "tomato", price, ago)
    _add(db, "Alur", "tomato", 17)
    _add(db, "Adoni", "tomato", 30, 20)  # too old to set beside today's
    _add(db, "Vijayawada", "tomato", 40)  # too far
    _add(db, "Kodumur", "onion", 20)
    d = client.get("/api/market-prices/page").json()
    assert d["crop"]["slug"] == "tomato" and d["crop"]["price"] == 14 and d["crop"]["before"]["pct"] == 40
    assert (d["highest"]["price"], d["lowest"]["price"], len(d["line"])) == (14, 10, 4)
    assert [(x["market"], x["price"]) for x in d["side"]] == [("Alur", 17), ("Pattikonda", 14)] and d["side"][0]["km"] == 34
    assert d["crops"][0]["change"] == 9  # (10+14)/2 against (10+12)/2
    names = [m["market"] for m in d["markets"]]
    assert names[0] == "Pattikonda" and names.index("Alur") < names.index("Kodumur") < names.index("Vijayawada")
    kodumur = next(m for m in d["markets"] if m["market"] == "Kodumur")
    assert kodumur["now"] is None and kodumur["sells"][0][0] == "Onion"
    assert d["opens"] == "tomato" and d["basket"] is None  # a market town: what a load fetches instead
    onion = client.get("/api/market-prices/page", params={"market": "Kodumur", "crop": "onion"}).json()
    assert onion["market"]["market"] == "Kodumur" and onion["side"] == []


def test_a_town_without_prices_opens_on_the_nearest_market_that_has_them(client, site, db):
    adoni = {"X-Location": "adoni"}
    empty = client.get("/api/market-prices/page", headers=adoni).json()
    assert empty["market"]["own"] and empty["crop"]["price"] is None and empty["crops"] == []
    _add(db, "Pattikonda", "tomato", 9)
    d = client.get("/api/market-prices/page", headers=adoni).json()
    assert d["market"]["market"] == "Pattikonda" and d["market"]["km"] == 35 and d["town_market"]["market"] == "Adoni"
    _add(db, "Adoni", "cotton", 70)
    assert client.get("/api/market-prices/page", headers=adoni).json()["crop"]["slug"] == "cotton"


def test_a_city_adds_up_a_basket(db):
    with locations.using("hyderabad"):
        for crop, now in (("tomato", 16), ("onion", 24), ("potato", 26)):
            _add(db, "Mehdipatnam", crop, now)
        d = market_page.data(db)
        assert d["market"]["rythu"] and market_page.in_town("Mehdipatnam")
        assert d["basket"] == {"crops": ["tomato", "onion", "potato"], "total": 66, "last_week": None}
        for crop, was in (("tomato", 20), ("onion", 24), ("potato", 26)):
            _add(db, "Mehdipatnam", crop, was, 8)
        assert market_page.data(db)["basket"]["last_week"] == 70


def test_a_city_opens_on_its_market_with_the_most_to_show(db):
    _add(db, "Falaknuma", "tomato", 16)
    with locations.using("hyderabad"):
        assert market_page.shown(db) == "Falaknuma"
        for crop in ("tomato", "onion"):
            _add(db, "Erragadda", crop, 20)
        assert market_page.shown(db) == "Erragadda"
        _add(db, "Bowenpally", "tomato", 15)
        assert market_page.shown(db) == "Bowenpally"
