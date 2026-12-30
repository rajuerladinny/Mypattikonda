import httpx

from app import mandi, services as svc

AGMARKNET_REPORT = b"""Market Wise Daily Report
State : Andhra Pradesh,District : Kurnool
Sl no.,District Name,Market Name,Commodity,Variety,Grade,Min Price (Rs./Quintal),Max Price (Rs./Quintal),Modal Price (Rs./Quintal),Price Date
1,Kurnool,Pattikonda,Tomato,Local,FAQ,800,1600,1200,20-Nov-2026
2,Kurnool,Pattikonda,Tomato,Hybrid,FAQ,1000,2000,1400,20-Nov-2026
3,Kurnool,Pattikonda,Groundnut,Local,FAQ,"5,800","6,900","6,400",20-Nov-2026
4,Kurnool,Adoni,Cotton,Other,FAQ,6500,7200,7000,20-Nov-2026
5,Kurnool,Pattikonda,Coriander(Leaves),Local,FAQ,100,200,150,20-Nov-2026
"""

DATA_GOV_CSV = b"""State,District,Market,Commodity,Variety,Grade,Arrival_Date,Min_x0020_Price,Max_x0020_Price,Modal_x0020_Price
Andhra Pradesh,Kurnool,Pattikonda,Tomato,Local,FAQ,21/11/2026,900,1500,1100
Andhra Pradesh,Kurnool,Pattikonda,Arhar (Tur/Red Gram)(Whole),Local,FAQ,21/11/2026,6800,7600,7200
"""


def test_parse_agmarknet_report_with_title_lines():
    rows, skipped = mandi.normalise(mandi.parse_csv(AGMARKNET_REPORT), "Pattikonda")
    by = {(r["commodity"], r["price_date"].isoformat()): r for r in rows}
    tomato = by[("tomato", "2026-11-20")]
    assert (tomato["min"], tomato["max"], tomato["modal"]) == (800, 2000, 1300)  # two varieties combined
    assert by[("groundnut", "2026-11-20")]["max"] == 6900  # "6,900" parsed
    assert not any(r["commodity"] == "cotton" for r in rows)  # Adoni market ignored
    assert skipped == 1  # coriander isn't a tracked crop


def test_import_endpoint_units_and_replace(client, editor):
    r = client.post("/api/admin/market-prices/import", headers=editor,
                    files={"file": ("report.csv", AGMARKNET_REPORT, "text/csv")})
    assert r.status_code == 200, r.text
    assert r.json()["added"] == 3 and r.json()["crops"] == ["cotton", "groundnut", "tomato"]
    assert r.json()["markets"] == ["Adoni", "Pattikonda"]  # Adoni's cotton is kept as Adoni
    tomato = client.get("/api/market-prices", params={"commodity": "tomato", "days": 366}).json()
    assert tomato["unit"] == "kg" and tomato["history"][0]["modal_rupees"] == 13.0  # Rs 1300/quintal = Rs 13/kg
    g = client.get("/api/market-prices", params={"commodity": "groundnut", "days": 366}).json()
    assert g["unit"] == "quintal" and g["latest"]["max_rupees"] == 69.0  # stored per kg; shown per quintal by the UI
    # Re-importing keeps existing days unless asked to replace them.
    again = client.post("/api/admin/market-prices/import", headers=editor,
                        files={"file": ("report.csv", AGMARKNET_REPORT, "text/csv")}).json()
    assert again["kept"] == 3 and again["added"] == 0
    replaced = client.post("/api/admin/market-prices/import", headers=editor, data={"replace": "true"},
                           files={"file": ("report.csv", AGMARKNET_REPORT, "text/csv")}).json()
    assert replaced["updated"] == 3
    crops = {c["slug"]: c for c in client.get("/api/commodities").json()}
    assert set(crops) == {"tomato", "groundnut"} and crops["groundnut"]["name_te"] == "వేరుశనగ"  # Pattikonda only
    assert [c["slug"] for c in client.get("/api/commodities", params={"market": "Adoni"}).json()] == ["cotton"]


def test_data_gov_csv_and_bad_files(client, editor):
    r = client.post("/api/admin/market-prices/import", headers=editor, files={"file": ("d.csv", DATA_GOV_CSV, "text/csv")})
    assert r.status_code == 200 and r.json()["crops"] == ["redgram", "tomato"]
    assert client.post("/api/admin/market-prices/import", headers=editor,
                       files={"file": ("x.csv", b"a,b\n1,2\n", "text/csv")}).status_code == 422
    other_market = AGMARKNET_REPORT.replace(b"Pattikonda", b"Koilkuntla").replace(b"Adoni", b"Koilkuntla")
    assert client.post("/api/admin/market-prices/import", headers=editor,
                       files={"file": ("k.csv", other_market, "text/csv")}).status_code == 422
    assert client.put(f"/api/admin/market-prices/{svc.local_today().isoformat()}", headers=editor,
                      json={"commodity": "mangoes", "min_rupees": 1, "max_rupees": 2}).status_code == 422


def test_api_fetch_with_mocked_service(db, monkeypatch):
    settings = mandi.get_settings()
    monkeypatch.setattr(settings, "data_gov_api_key", "test-key")
    records = [{"state": "Andhra Pradesh", "district": "Kurnool", "market": "Pattikonda", "commodity": "Onion",
                "variety": "Local", "arrival_date": "22/11/2026", "min_price": "1200", "max_price": "1800", "modal_price": "1500"}]
    seen = {"districts": []}
    def handler(req):
        seen["params"] = dict(req.url.params)
        seen["districts"].append(req.url.params.get("filters[district]"))
        return httpx.Response(200, json={"records": records})
    client = httpx.Client(transport=httpx.MockTransport(handler))
    result = mandi.import_from_api(db, client)
    assert result["added"] == 1 and "Kurnool" in seen["districts"] and seen["params"]["api-key"] == "test-key"
    assert "filters[market]" not in seen["params"]  # whole district; Pattikonda, Adoni and Kurnool are kept


def test_goods_that_only_sound_like_our_crops_are_left_out():
    same = {"Tomato": "tomato", "Onion": "onion", "Dry Chillies": "chillies", "Arhar (Tur/Red Gram)(Whole)": "redgram", "Cotton": "cotton",
            "Bengal Gram(Gram)(Whole)": "bengalgram", "Paddy(Dhan)(Common)": "paddy", "Groundnut": "groundnut", "Castor Seed": "castor"}
    assert {n: mandi.commodity_slug(n) for n in same} == same
    assert mandi.commodity_slug("Green Chilli") == "green-chilli" and mandi.commodity_slug("Bhindi(Ladies Finger)") == "okra"
    for other in ("Sweet Potato", "Onion Green", "Arhar Dal(Tur Dal)", "Bengal Gram Dal (Chana Dal)", "Cotton Seed", "Groundnut (Split)",
                  "Turmeric", "Turnip", "Green Gram (Moong)(Whole)", "Chilly Capsicum"):
        assert mandi.commodity_slug(other) is None, other
