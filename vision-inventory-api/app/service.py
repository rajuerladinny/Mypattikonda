"""The analysis pipeline shared by the HTTP and WebSocket endpoints."""

import time

from starlette.concurrency import run_in_threadpool

from .cache import LRUCache
from .config import Settings
from .errors import VisionError
from .images import prepare_image
from .openrouter import OpenRouterClient
from .schemas import AnalyzeResponse, DetectedObject, ImageInfo


class Analyzer:
    def __init__(self, settings: Settings, client: OpenRouterClient):
        self.settings = settings
        self.client = client
        self.cache: LRUCache[list[DetectedObject]] = LRUCache(settings.cache_size)

    @property
    def max_bytes(self) -> int:
        return int(self.settings.max_upload_mb * 1024 * 1024)

    async def analyze(self, raw: bytes) -> AnalyzeResponse:
        started = time.perf_counter()
        if len(raw) > self.max_bytes:
            raise VisionError(413, f"Image is larger than {self.settings.max_upload_mb:g} MB.")

        # Decoding/resizing is CPU work; keep it off the event loop.
        img = await run_in_threadpool(prepare_image, raw, self.settings.max_image_side)

        key = f"{self.settings.openrouter_model}:{img.sha256}"
        objects = self.cache.get(key)
        cached = objects is not None
        if objects is None:
            objects = await self.client.detect_objects(img.data, img.mime)
            self.cache.set(key, objects)

        return AnalyzeResponse(
            objects=[o.model_copy() for o in objects],
            model=self.settings.openrouter_model,
            image=ImageInfo(format=img.format, width=img.width, height=img.height, sha256=img.sha256),
            processing_ms=round((time.perf_counter() - started) * 1000),
            cached=cached,
        )


def diff_inventory(previous: dict[str, int], objects: list[DetectedObject]) -> dict:
    """Compare two snapshots: what appeared, disappeared, or changed count."""
    current = {o.name: o.quantity for o in objects}
    return {
        "added": sorted(n for n in current if n not in previous),
        "removed": sorted(n for n in previous if n not in current),
        "changed": [
            {"name": n, "from": previous[n], "to": current[n]}
            for n in sorted(current)
            if n in previous and previous[n] != current[n]
        ],
    }
