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


def test_bengaluru_launch_stats(client, db, editor):
    from app.models import Submission

    blr = {"X-Location": "bengaluru"}
    admin = {**editor, **blr}
    report = "/api/admin/launch-stats"
    path = "/api/guide-search"
    assert client.get(report, headers=blr).status_code in (401, 403)
    assert client.get(report, headers={**editor, "X-Location": "pattikonda"}).status_code == 404
    assert client.get(report + "?days=999", headers=admin).status_code == 422
    before = client.get(report, headers=admin).json()
    search = {"category": "schools", "radius": 3, "found": True}
    assert client.post(path, headers={"X-Location": "pattikonda"}, json=search).status_code == 404
    for extra in ({"q": "private"}, {"radius": 9}, {"found": "yes"}, {"category": "unknown"}):
        assert client.post(path, headers=blr, json={**search, **extra}).status_code == 422
    for found in (True, False, False):
        assert client.post(path, headers=blr, json={**search, "found": found}).status_code == 200
    assert client.post("/api/share", headers=blr, json={"card": "directory"}).status_code == 204
    with locations.using("bengaluru"):
        db.add(Submission(kind="correction", message="private message", reference="launch-test"))
        db.commit()
    after = client.get(report, headers=admin).json()
    assert "private" not in str(after)
    for key, delta in {"searches": 3, "misses": 2, "corrections": 1, "shares": 1}.items():
        assert after[key] == before[key] + delta
