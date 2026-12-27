"""Photo storage.

Files go to object storage; PostgreSQL keeps only keys and metadata. ``LocalStorage``
writes under MEDIA_ROOT for development. A production deployment can provide an
S3-compatible class with the same ``save``/``delete``/``url`` methods.
"""

from __future__ import annotations

import asyncio
import io
import mimetypes
import threading
import time
import uuid
from collections import deque
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps

from .config import get_settings

VARIANT_WIDTHS = (480, 960, 1600)
MAX_UPLOAD_BYTES = 15 * 1024 * 1024
# Refuse "decompression bombs": tiny files that expand to enormous images in memory.
MAX_PIXELS = 50_000_000
# Only JPEG can be read at a smaller size. A 160 KB PNG of one colour can be 49 megapixels and need 560 MB.
MAX_PIXELS_OTHER = 16_000_000
MAX_DECODED = 20_000_000
MAX_SHAPE = 8  # longest side to shortest: beyond that it's no photo, and WebP can't hold it
Image.MAX_IMAGE_PIXELS = MAX_PIXELS
ALLOWED_FORMATS = {"JPEG", "PNG", "WEBP", "GIF", "MPO", "HEIF", "AVIF"}


class LocalStorage:
    def __init__(self, root: Path, base_url: str):
        self.root = root
        self.base_url = base_url.rstrip("/")

    def save(self, key: str, data: bytes) -> None:
        path = self.root / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)

    def delete(self, key: str) -> None:
        (self.root / key).unlink(missing_ok=True)

    def read(self, key: str) -> bytes:
        return (self.root / key).read_bytes()

    def exists(self, key: str) -> bool:
        return (self.root / key).is_file()

    def url(self, key: str) -> str:
        return f"{self.base_url}/{key}"


class S3Storage:
    """Any S3-compatible bucket (AWS S3, Cloudflare R2, DigitalOcean Spaces, Backblaze B2).
    Credentials come from the standard AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY variables."""

    def __init__(self, bucket: str, public_url: str, endpoint_url: str | None = None, region: str | None = None):
        import boto3

        self.bucket = bucket
        self.base_url = public_url.rstrip("/")
        self.client = boto3.client("s3", endpoint_url=endpoint_url or None, region_name=region or None)

    def save(self, key: str, data: bytes) -> None:
        content_type = mimetypes.guess_type(key)[0] or "application/octet-stream"
        # Keys are unique per upload, so files can be cached for a year.
        self.client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type,
                               CacheControl="public, max-age=31536000, immutable")

    def delete(self, key: str) -> None:
        self.client.delete_object(Bucket=self.bucket, Key=key)

    def read(self, key: str) -> bytes:
        return self.client.get_object(Bucket=self.bucket, Key=key)["Body"].read()

    def exists(self, key: str) -> bool:
        from botocore.exceptions import ClientError

        try:
            self.client.head_object(Bucket=self.bucket, Key=key)
            return True
        except ClientError:
            return False

    def url(self, key: str) -> str:
        return f"{self.base_url}/{key}"


@lru_cache
def get_storage() -> LocalStorage | S3Storage:
    s = get_settings()
    if s.storage_backend == "s3":
        if not (s.s3_bucket and s.s3_public_url):
            raise RuntimeError("Set S3_BUCKET and S3_PUBLIC_URL to use S3 storage.")
        return S3Storage(s.s3_bucket, s.s3_public_url, s.s3_endpoint_url, s.s3_region)
    return LocalStorage(s.media_root, s.media_url)


@dataclass
class ProcessedImage:
    storage_key: str
    width: int
    height: int
    variants: list[dict]


# One picture at a time: a large one needs up to 150 MB while it is resized, and the server has 512 MB.
_one_at_a_time = threading.Lock()
_queue = 0
MAX_QUEUE = 4
_line: deque[object] = deque()  # contest photos waiting for their turn
MAX_LINE = 40
MAX_WAIT = 45  # seconds; phones give up after about 100


def busy() -> HTTPException:
    return HTTPException(503, "Many photos are being added right now. Please try again in a minute.", headers={"Retry-After": "60"})


async def process_photo(data: bytes) -> ProcessedImage:
    """process_upload for request handlers: off the main loop, so the site keeps answering while a photo is resized."""
    global _queue
    if _queue >= MAX_QUEUE:
        raise busy()
    _queue += 1
    try:
        return await asyncio.to_thread(process_upload, data, get_storage())
    finally:
        _queue -= 1


async def process_in_turn(file: UploadFile) -> ProcessedImage:
    """process_photo for a day when a whole town sends photos together: wait in line instead of being turned away.
    The photo stays on disk until its turn, so a long line needs no memory. The caller must not hold a database
    connection meanwhile."""
    if len(_line) >= MAX_LINE:
        raise busy()
    me, until = object(), time.monotonic() + MAX_WAIT
    _line.append(me)
    try:
        while _line[0] is not me or _queue >= 2:
            if time.monotonic() > until:
                raise busy()
            await asyncio.sleep(0.1)
        data = await file.read()
        work = asyncio.ensure_future(process_photo(data))
        await asyncio.sleep(0)  # it has taken its place before the next in line looks
    finally:
        _line.remove(me)
    return await work


def _decode(data: bytes) -> tuple[Image.Image, int, int]:
    """The picture upright, in RGB and no wider than needed, with its real width and height."""
    Image.init()
    img = Image.open(io.BytesIO(data), formats=[f for f in ALLOWED_FORMATS if f in Image.OPEN])
    jpeg = img.format in ("JPEG", "MPO")
    if img.width * img.height > (MAX_PIXELS if jpeg else MAX_PIXELS_OTHER):
        raise ValueError("too many pixels")
    turned = img.getexif().get(0x0112) in (5, 6, 7, 8)
    width, height = (img.height, img.width) if turned else img.size
    if max(width, height) > MAX_SHAPE * min(width, height):
        raise ValueError("too long and thin")
    if jpeg:  # read it at 1/2, 1/4 or 1/8 size straight away, when that is still as wide as our largest copy
        h = max(1, VARIANT_WIDTHS[-1] * height // width)
        img.draft("RGB", (h, VARIANT_WIDTHS[-1]) if turned else (VARIANT_WIDTHS[-1], h))
    if img.width * img.height > MAX_DECODED:
        raise ValueError("too many pixels")
    img = ImageOps.exif_transpose(img).convert("RGB")
    if img.width > VARIANT_WIDTHS[-1]:
        img = img.resize((VARIANT_WIDTHS[-1], round(height * VARIANT_WIDTHS[-1] / width)), Image.LANCZOS)
    return img, width, height


def process_upload(data: bytes, storage: LocalStorage | S3Storage) -> ProcessedImage:
    """Normalise orientation, strip metadata and write responsive WebP sizes."""
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValueError("Photo is larger than 15 MB.")
    stem = f"photos/{uuid.uuid4().hex}"
    files: list[tuple[str, bytes]] = []
    variants: list[dict] = []
    with _one_at_a_time:
        try:
            img, width, height = _decode(data)
        except Exception as exc:  # noqa: BLE001 - Pillow raises many types
            raise ValueError("File is not a readable image, or it is too large. Try a smaller photo.") from exc
        for w in sorted({w for w in VARIANT_WIDTHS if w < width} | {min(width, VARIANT_WIDTHS[-1])}):
            h = max(1, round(height * w / width))
            buf = io.BytesIO()
            (img if img.size == (w, h) else img.resize((w, h), Image.LANCZOS)).save(buf, "WEBP", quality=82)
            files.append((f"{stem}-{w}.webp", buf.getvalue()))
            variants.append({"width": w, "height": h, "key": files[-1][0]})
        # 1200x630 JPEG for WhatsApp/Facebook link previews (they handle JPEG most reliably).
        buf = io.BytesIO()
        ImageOps.fit(img, (1200, 630), Image.LANCZOS).save(buf, "JPEG", quality=82, optimize=True, progressive=True)
        files.append((og_key(stem), buf.getvalue()))
    for key, body in files:
        storage.save(key, body)
    return ProcessedImage(storage_key=variants[-1]["key"], width=width, height=height, variants=variants)


def og_key(stem_or_key: str) -> str:
    """photos/abc or photos/abc-1600.webp -> photos/abc-og.jpg"""
    stem = stem_or_key.rsplit("-", 1)[0] if stem_or_key.endswith(".webp") else stem_or_key
    return f"{stem}-og.jpg"
