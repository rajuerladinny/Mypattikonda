"""Tests run fully offline: OpenRouter is replaced with an httpx MockTransport."""

import io
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.config import Settings
from app.main import create_app


def make_image(fmt: str = "JPEG", size=(64, 48), color=(200, 30, 30)) -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format=fmt)
    return buf.getvalue()


def completion(content: str) -> dict:
    return {"choices": [{"message": {"role": "assistant", "content": content}}]}


GOOD = json.dumps({"objects": [
    {"name": "Chair", "quantity": 2, "confidence": 0.9, "category": "furniture"},
    {"name": "table", "quantity": 1, "confidence": 0.95, "category": "furniture"},
    {"name": "chair ", "quantity": 1, "confidence": 0.7, "category": "furniture"},
]})


class FakeOpenRouter:
    def __init__(self, responses):
        self.responses = list(responses)
        self.requests: list[dict] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(json.loads(request.content))
        status, body = self.responses.pop(0) if len(self.responses) > 1 else self.responses[0]
        return httpx.Response(status, json=body)


def client_for(fake, **overrides) -> TestClient:
    settings = Settings(
        openrouter_api_key=overrides.pop("key", "test-key"),
        openrouter_model="test/vision-model",
        max_retries=0,
        ws_min_interval_s=0,
        **overrides,
    )
    return TestClient(create_app(settings, transport=httpx.MockTransport(fake)))


def upload(client, data: bytes, name="photo.jpg", ctype="image/jpeg"):
    return client.post("/analyze", files={"file": (name, data, ctype)})


def test_analyze_returns_merged_objects():
    fake = FakeOpenRouter([(200, completion(GOOD))])
    with client_for(fake) as c:
        r = upload(c, make_image())
    assert r.status_code == 200, r.text
    body = r.json()
    assert [o["name"] for o in body["objects"]] == ["table", "chair"]
    chair = body["objects"][1]
    assert chair["quantity"] == 3 and chair["confidence"] == 0.9
    assert body["model"] == "test/vision-model"
    assert body["image"]["format"] == "jpeg" and body["cached"] is False

    sent = fake.requests[0]
    assert sent["model"] == "test/vision-model"
    assert sent["response_format"]["type"] == "json_schema"
    image_part = sent["messages"][1]["content"][1]
    assert image_part["image_url"]["url"].startswith("data:image/jpeg;base64,")


def test_png_upload_and_fenced_json():
    text = 'Here you go:\n```json\n{"objects": [{"name": "lamp"}, "sofa"]}\n```'
    fake = FakeOpenRouter([(200, completion(text))])
    with client_for(fake) as c:
        r = upload(c, make_image("PNG"), "room.png", "image/png")
    assert r.status_code == 200, r.text
    assert sorted(o["name"] for o in r.json()["objects"]) == ["lamp", "sofa"]


def test_identical_image_is_cached():
    fake = FakeOpenRouter([(200, completion(GOOD))])
    img = make_image()
    with client_for(fake) as c:
        assert upload(c, img).json()["cached"] is False
        assert upload(c, img).json()["cached"] is True
    assert len(fake.requests) == 1


def test_large_image_is_downscaled():
    fake = FakeOpenRouter([(200, completion(GOOD))])
    with client_for(fake, max_image_side=100) as c:
        r = upload(c, make_image(size=(400, 200)))
    assert r.json()["image"]["width"] == 100 and r.json()["image"]["height"] == 50


def test_falls_back_when_model_rejects_structured_output():
    fake = FakeOpenRouter([
        (400, {"error": {"message": "response_format not supported"}}),
        (200, completion('{"objects": [{"name": "desk"}]}')),
    ])
    with client_for(fake) as c:
        r = upload(c, make_image())
    assert r.status_code == 200, r.text
    assert "response_format" in fake.requests[0] and "response_format" not in fake.requests[1]


@pytest.mark.parametrize("data,status", [(b"", 400), (b"GIF89a....", 415), (b"\xff\xd8\xffnot-a-jpeg", 400)])
def test_rejects_bad_files(data, status):
    fake = FakeOpenRouter([(200, completion(GOOD))])
    with client_for(fake) as c:
        r = upload(c, data)
    assert r.status_code == status
    assert fake.requests == []


def test_too_large_upload():
    fake = FakeOpenRouter([(200, completion(GOOD))])
    with client_for(fake, max_upload_mb=0.001) as c:
        r = upload(c, make_image(size=(400, 400), color=(1, 2, 3)) + b"\0" * 2048)
    assert r.status_code == 413


def test_missing_api_key_returns_503():
    fake = FakeOpenRouter([(200, completion(GOOD))])
    with client_for(fake, key="") as c:
        r = upload(c, make_image())
        assert c.get("/health").json()["api_key_configured"] is False
    assert r.status_code == 503


@pytest.mark.parametrize("upstream,expected", [(401, 502), (429, 429), (500, 502)])
def test_upstream_errors_are_mapped(upstream, expected):
    fake = FakeOpenRouter([(upstream, {"error": {"message": "nope"}})])
    with client_for(fake) as c:
        r = upload(c, make_image())
    assert r.status_code == expected
    assert "nope" in r.json()["detail"]


def test_invalid_model_output_returns_502():
    fake = FakeOpenRouter([(200, completion("I see a chair and a table."))])
    with client_for(fake) as c:
        r = upload(c, make_image())
    assert r.status_code == 502


def test_openapi_schema_documents_analyze():
    with client_for(FakeOpenRouter([(200, completion(GOOD))])) as c:
        spec = c.get("/openapi.json").json()
        assert c.get("/docs").status_code == 200
        assert c.get("/live").status_code == 200
    op = spec["paths"]["/analyze"]["post"]
    assert "multipart/form-data" in op["requestBody"]["content"]
    assert "objects" in spec["components"]["schemas"]["AnalyzeResponse"]["properties"]


def test_websocket_streams_results_and_changes():
    fake = FakeOpenRouter([
        (200, completion('{"objects": [{"name": "chair", "quantity": 2}]}')),
        (200, completion('{"objects": [{"name": "chair", "quantity": 3}, {"name": "lamp"}]}')),
    ])
    with client_for(fake) as c, c.websocket_connect("/ws/analyze") as ws:
        assert ws.receive_json()["type"] == "ready"

        ws.send_bytes(make_image(color=(10, 10, 10)))
        assert ws.receive_json()["type"] == "processing"
        first = ws.receive_json()
        assert first["type"] == "result" and first["changes"]["added"] == ["chair"]

        ws.send_bytes(make_image(color=(20, 20, 20)))
        assert ws.receive_json()["type"] == "processing"
        second = ws.receive_json()
        assert second["changes"] == {
            "added": ["lamp"], "removed": [], "changed": [{"name": "chair", "from": 2, "to": 3}],
        }

        ws.send_text(json.dumps({"type": "ping"}))
        assert ws.receive_json()["type"] == "pong"

        ws.send_bytes(b"not an image")
        assert ws.receive_json()["type"] == "processing"
        err = ws.receive_json()
        assert err["type"] == "error" and err["status"] == 415
