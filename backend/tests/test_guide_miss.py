from app import locations
from app.models import SearchStat


def test_guide_records_only_anonymous_category_totals(client, db):
    headers = {"X-Location": "bengaluru"}
    data = {"category": "pharmacies", "radius": 1, "reason": "hours unknown"}
    path = "/api/guide-miss"
    for invalid in ({"query": "personal question"}, {"category": "unknown address"}, {"radius": 100}):
        assert client.post(path, headers=headers, json={**data, **invalid}).status_code == 422
    assert client.post(path, headers={"X-Location": "pattikonda"}, json=data).status_code == 404
    for _ in range(2):
        assert client.post(path, headers=headers, json=data).status_code == 200
    with locations.using("bengaluru"):
        stat = db.query(SearchStat).filter_by(query="kodigehalli · pharmacies · 1 km · hours unknown").one()
        assert stat.searches == 2
        assert stat.results == 0
