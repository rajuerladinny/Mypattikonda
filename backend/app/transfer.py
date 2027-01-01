"""Count outbound HTTP bodies by fixed group, outside compression. No addresses or identities."""
from __future__ import annotations

# Persistent layout: alternating responses and bytes. Only append new groups.
GROUPS = ("pages", "images", "assets", "market", "directory", "search", "other_api", "other",
          "market_pages", "bus_pages", "directory_pages")
SIZE = 2 * len(GROUPS)


def group(path: str, content_type: str) -> str:
    if content_type.startswith("image/"):
        return "images"
    if path.startswith("/assets/"):
        return "assets"
    if path.startswith("/api/market-prices"):
        return "market"
    if path.startswith(("/api/places", "/api/nearby", "/api/categories")):
        return "directory"
    if path.startswith("/api/search"):
        return "search"
    if path.startswith("/api/"):
        return "other_api"
    if not content_type.startswith("text/html"):
        return "other"
    # Town prefixes vary. Never retain the actual URL or arbitrary slugs.
    parts = path.split("/", 3)[1:3]
    if "market-prices" in parts:
        return "market_pages"
    if "buses" in parts:
        return "bus_pages"
    if any(p in ("places", "shops", "near", "nearby") for p in parts):
        return "directory_pages"
    return "pages"


def breakdown(values):
    if not values:
        return None
    return {name: {"count": n, "bytes": size} for name, n, size in zip(GROUPS, values[::2], values[1::2]) if n}


class BodyMeter:
    def __init__(self, app, record):
        self.app, self.record = app, record

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"].startswith("/api/health"):
            return await self.app(scope, receive, send)
        bucket, size, has_body = None, 0, False

        async def measure(message):
            nonlocal bucket, size, has_body
            await send(message)
            if message["type"] == "http.response.start":
                kind = next((v.decode("latin1") for k, v in message.get("headers", ()) if k == b"content-type"), "")
                bucket = GROUPS.index(group(scope["path"], kind))
                has_body = scope["method"] != "HEAD" and message["status"] not in (204, 304)
            elif has_body and message["type"] == "http.response.body":
                size += len(message.get("body", b""))

        try:
            await self.app(scope, receive, measure)
        finally:
            if bucket is not None:
                self.record(bucket, size)
