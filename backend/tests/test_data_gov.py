"""The data.gov.in key must never reach a log, a traceback or an editor's screen."""
import logging
import traceback

import httpx
import pytest

from app import air, data_gov, mandi

KEY = "made-up-key-123"


@pytest.fixture(autouse=True)
def key(monkeypatch):
    monkeypatch.setattr(data_gov.get_settings(), "data_gov_api_key", KEY)


def _client(handler):
    return httpx.Client(transport=httpx.MockTransport(handler))


def _down(req):
    raise httpx.ConnectTimeout(f"timed out: {req.url}", request=req)


@pytest.mark.parametrize("handler", [
    lambda r: httpx.Response(403), lambda r: httpx.Response(500, text=str(r.url)),
    lambda r: httpx.Response(302, headers={"location": str(r.url)}),
    lambda r: httpx.Response(200, text=f"<html>{r.url}"), lambda r: httpx.Response(200, json={"error": str(r.url)}), _down])
def test_a_failed_request_never_shows_the_key(handler):
    with pytest.raises(data_gov.DataGovError) as caught:
        data_gov.records("x", _client(handler))
    assert KEY not in "".join(traceback.format_exception(caught.value))


def test_prices_and_air_keep_the_key_out_of_the_log(db, caplog):
    refused = _client(lambda r: httpx.Response(403))
    with caplog.at_level(logging.DEBUG, logger="pattikonda"):
        with pytest.raises(data_gov.DataGovError):
            mandi.import_from_api(db, refused)
        with pytest.raises(data_gov.DataGovError):
            air.fetch_raw(refused)
    assert "403" in caplog.text and KEY not in caplog.text


def test_the_editors_button_does_not_show_the_key(client, editor, monkeypatch):
    real = data_gov.records
    monkeypatch.setattr(data_gov, "records", lambda resource, _=None, **kw: real(resource, _client(lambda r: httpx.Response(403)), **kw))
    r = client.post("/api/admin/market-prices/fetch", headers=editor)
    assert r.status_code == 502 and "403" in r.text and KEY not in r.text


def test_one_failing_district_keeps_the_others_and_names_towns_without_prices(db, caplog):
    def handler(req):
        if req.url.params.get("filters[district]") != "Kurnool":
            return httpx.Response(500)
        return httpx.Response(200, json={"records": [
            {"market": "Adoni", "commodity": "Onion", "arrival_date": "22/11/2026", "min_price": "1200", "max_price": "1800", "modal_price": "1500"},
            {"market": "Koilkuntla", "commodity": "Onion", "arrival_date": "22/11/2026", "min_price": "1", "max_price": "2", "modal_price": "1"}]})
    with caplog.at_level(logging.WARNING, logger="pattikonda"):
        assert mandi.import_from_api(db, _client(handler))["added"] == 1
    assert "no prices for" in caplog.text and "Pattikonda" in caplog.text and "Koilkuntla" in caplog.text


def _rate(market="Bengaluru APMC", value=1500):
    from app import services
    return {"state": "Karnataka", "market": market, "commodity": "Tomato", "variety": "Local", "grade": "FAQ",
            "arrival_date": services.local_today().isoformat(), "min_price": 1200, "max_price": 1800, "modal_price": value}


def test_state_recovery_pagination_and_corrections(db, client, editor, monkeypatch):
    from app.models import MarketPrice
    monkeypatch.setattr(mandi, "districts", lambda: ["Bangalore"])
    rate = _rate()

    def handler(request):
        params = request.url.params
        if "filters[district]" in params:
            return httpx.Response(200, json={"records": []})
        assert params["filters[state]"] == "Karnataka"
        batch = [_rate("Bangalore Rural")] * 500 if params["offset"] == "0" else [rate]
        return httpx.Response(200, json={"records": batch, "total": "501"})

    def run():
        return mandi.import_from_api(db, _client(handler))

    assert run()["added"] == 1
    url = "/api/admin/market-prices/coverage"
    assert client.get(url).status_code in (401, 403)
    first, second = client.get(url, headers=editor).json()
    assert first["status"] == "no report" and second["received"] == 501 and second["saved"] == 1
    assert second["rejected"] == {"other market": 500}
    assert run()["kept"] == 1
    rate["modal_price"] = 1550
    assert run()["updated"] == 1
    price = db.query(MarketPrice).one()
    db.refresh(price)
    assert price.modal_paise == 1550 and price.observations[0]["grade"] == "FAQ"
    price.source = "Committee correction"
    db.commit()
    rate["modal_price"] = 1600
    assert run()["kept"] == 1 and price.modal_paise == 1550


@pytest.mark.parametrize("second", ["repeated", "empty", "error"])
def test_partial_district_is_never_saved(db, monkeypatch, second):
    from app.models import MarketImport, MarketPrice
    monkeypatch.setattr(mandi, "districts", lambda: ["Kolar"])

    def handler(request):
        if request.url.params["offset"] != "0":
            if second == "error":
                return httpx.Response(503)
            if second == "empty":
                return httpx.Response(200, json={"records": [], "total": 501})
        return httpx.Response(200, json={"records": [_rate("Kolar")] * 500, "total": 501})

    with pytest.raises(data_gov.DataGovError):
        mandi.import_from_api(db, _client(handler))
    assert db.query(MarketPrice).count() == 0
    assert db.get(MarketImport, "Kolar").report["status"] == "failed"
