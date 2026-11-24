"""Photo storage.

Files go to object storage; PostgreSQL keeps only keys and metadata. ``LocalStorage``
writes under MEDIA_ROOT for development. A production deployment can provide an
S3-compatible class with the same ``save``/``delete``/``url`` methods.
"""

from __future__ import annotations

import io
import uuid
from dataclasses import dataclass
from pathlib import Path

from PIL import Image, ImageOps

from .config import get_settings

VARIANT_WIDTHS = (480, 960, 1600)
MAX_UPLOAD_BYTES = 15 * 1024 * 1024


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

    def exists(self, key: str) -> bool:
        return (self.root / key).is_file()

    def url(self, key: str) -> str:
        return f"{self.base_url}/{key}"


def get_storage() -> LocalStorage:
    s = get_settings()
    return LocalStorage(s.media_root, s.media_url)


@dataclass
class ProcessedImage:
    storage_key: str
    width: int
    height: int
    variants: list[dict]


def process_upload(data: bytes, storage: LocalStorage) -> ProcessedImage:
    """Normalise orientation, strip metadata and write responsive WebP sizes."""
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValueError("Photo is larger than 15 MB.")
    try:
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception as exc:  # noqa: BLE001 - Pillow raises many types
        raise ValueError("File is not a readable image.") from exc

    stem = f"photos/{uuid.uuid4().hex}"
    width, height = img.size
    variants: list[dict] = []
    widths = sorted({w for w in VARIANT_WIDTHS if w < width} | {min(width, VARIANT_WIDTHS[-1])})
    for w in widths:
        h = round(height * w / width)
        buf = io.BytesIO()
        img.resize((w, h), Image.LANCZOS).save(buf, "WEBP", quality=82)
        key = f"{stem}-{w}.webp"
        storage.save(key, buf.getvalue())
        variants.append({"width": w, "height": h, "key": key})
    # 1200x630 JPEG for WhatsApp/Facebook link previews (they handle JPEG most reliably).
    og = ImageOps.fit(img, (1200, 630), Image.LANCZOS)
    buf = io.BytesIO()
    og.save(buf, "JPEG", quality=82, optimize=True, progressive=True)
    storage.save(og_key(stem), buf.getvalue())
    return ProcessedImage(storage_key=variants[-1]["key"], width=width, height=height, variants=variants)


def og_key(stem_or_key: str) -> str:
    """photos/abc or photos/abc-1600.webp -> photos/abc-og.jpg"""
    stem = stem_or_key.rsplit("-", 1)[0] if stem_or_key.endswith(".webp") else stem_or_key
    return f"{stem}-og.jpg"
