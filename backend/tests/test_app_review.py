def test_review_entry_has_one_fixed_demo_target(client):
    response = client.get("/app-review?next=https://example.org&key=never-forward-this")
    assert response.status_code == 200
    assert response.headers["referrer-policy"] == "no-referrer"
    assert "no-store" in response.headers["cache-control"]
    assert "noindex" in response.headers["x-robots-tag"]
    assert 'href="https://mana-ooru-play-review.onrender.com/review"' in response.text
    for forbidden in ("example.org", "never-forward-this", "<form", "<script", "<input"):
        assert forbidden not in response.text
