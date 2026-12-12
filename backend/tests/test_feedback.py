"""Visitor feedback: a few taps to send, only editors can read it."""


def test_feedback_is_private_and_summarised(client, editor):
    assert client.post("/api/feedback", json={"rating": 4, "wants": ["prices", "doctors"], "body": "Very useful!", "page": "/"}).status_code == 201
    assert client.post("/api/feedback", json={"rating": 2, "wants": ["prices"], "lang": "en"}).status_code == 201
    assert client.post("/api/feedback", json={"rating": 5}).status_code == 422
    assert client.post("/api/feedback", json={"rating": 3, "wants": ["spaceships"]}).status_code == 422
    assert client.post("/api/feedback", json={"rating": 3, "body": "see www.example.com"}).status_code == 422
    assert client.post("/api/feedback", json={"rating": 3, "contact_phone": "123"}).status_code == 422
    assert client.post("/api/feedback", json={"rating": 3, "contact_phone": "98765 43210"}).status_code == 201

    assert client.get("/api/admin/feedback").status_code == 401
    data = client.get("/api/admin/feedback", headers=editor).json()
    assert data["total"] == 3 and data["average"] == 3.0
    assert data["wants"] == {"prices": 2, "doctors": 1}
    assert data["ratings"] == {"4": 1, "2": 1, "3": 1} or data["ratings"] == {4: 1, 2: 1, 3: 1}
    first = data["items"][-1]
    assert first["body"] == "Very useful!" and first["page"] == "/"
    assert data["items"][0]["contact_phone"] == "9876543210"

    assert client.post(f"/api/admin/feedback/{first['id']}/done", headers=editor).json() == {"done": True}
    assert client.delete(f"/api/admin/feedback/{first['id']}", headers=editor).status_code == 204
    assert client.get("/api/admin/feedback", headers=editor).json()["total"] == 2


def test_feedback_honeypot_saves_nothing(client, editor):
    assert client.post("/api/feedback", json={"rating": 4, "website": "spam"}).status_code == 201
    assert client.get("/api/admin/feedback", headers=editor).json()["total"] == 0
