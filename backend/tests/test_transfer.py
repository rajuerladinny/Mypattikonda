"""Meter only the bytes sent, without logging request data."""
import asyncio

from app.transfer import BodyMeter, GROUPS, group


def test_fixed_groups_and_streamed_bytes():
    recorded = []

    async def send(message):
        pass

    async def serve(scope, receive, send):
        await send({"type": "http.response.start", "status": scope["status"],
                    "headers": [(b"content-type", scope["mime"])]})
        for part in (b"abc", b"de"):
            await send({"type": "http.response.body", "body": part, "more_body": part == b"abc"})

    meter = BodyMeter(serve, lambda index, n: recorded.append((GROUPS[index], n)))

    def call(path, mime, method="GET", status=200):
        asyncio.run(meter({"type": "http", "path": path, "mime": mime, "method": method, "status": status}, None, send))

    call("/town/market-prices", b"text/html")
    call("/media/example", b"image/webp")
    call("/api/market-prices/page", b"application/json", status=304)
    call("/api/search", b"application/json", method="HEAD")
    call("/api/health", b"application/json")
    call("/unknown/example", b"text/html")
    assert recorded == [("market_pages", 5), ("images", 5), ("market", 0), ("search", 0), ("pages", 5)]


def test_directory_details_and_town_prefixes():
    for path in ("/shops/sample", "/example/near/area", "/places/example", "/example/shops"):
        assert group(path, "text/html") == "directory_pages"
    assert group("/api/places", "application/json") == "directory"
