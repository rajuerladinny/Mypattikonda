from datetime import timedelta

from app import area_places, services

BLR = {"X-Location": "bengaluru"}
ADMIN = "/api/admin/retail-prices"
PUBLIC = "/api/retail-prices"


def test_retail_quotes(client, db, editor, writer, monkeypatch):
    area_places.sync(db)
    headers = {**BLR, **editor}
    key = {"ref_id": "ChIJ9XPGPwARrjsR8UbOJ6hDDoc", "product": "tomato"}
    quote = {**key, "grams": 250, "paise": 1000}

    def prices():
        return client.get(PUBLIC, headers=BLR).json()["quotes"]

    assert client.get(PUBLIC).status_code == 404
    assert client.post(ADMIN, headers=BLR, json=quote).status_code == 401
    assert client.post(ADMIN, headers={**BLR, **writer}, json=quote).status_code == 403
    for bad in ({"grams": 0}, {"paise": -1}, {"product": "unknown"}):
        assert client.post(ADMIN, headers=headers, json={**quote, **bad}).status_code == 422
    assert client.post(ADMIN, headers=headers, json={**quote, "ref_id": "missing"}).status_code == 404
    for amount in (1000, 1200):
        quote["paise"] = amount
        assert client.post(ADMIN, headers=headers, json=quote).status_code == 200
        assert prices() == [quote]
    tomorrow = services.local_today() + timedelta(days=1)
    with monkeypatch.context() as patch:
        patch.setattr(services, "local_today", lambda: tomorrow)
        assert prices() == []
    assert client.post(ADMIN + "/remove", headers=headers, json=key).status_code == 200
    assert prices() == []
