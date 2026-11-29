"""Image validation and preprocessing."""

import hashlib
import io
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError

from .errors import VisionError

# Magic numbers: we check the actual bytes, not just the client's Content-Type.
_SIGNATURES = {
    b"\xff\xd8\xff": "jpeg",
    b"\x89PNG\r\n\x1a\n": "png",
}

Image.MAX_IMAGE_PIXELS = 50_000_000  # guard against decompression bombs


@dataclass(frozen=True)
class PreparedImage:
    data: bytes
    mime: str
    format: str
    width: int
    height: int
    sha256: str


def sniff_format(data: bytes) -> str | None:
    for sig, fmt in _SIGNATURES.items():
        if data.startswith(sig):
            return fmt
    return None


def prepare_image(data: bytes, max_side: int) -> PreparedImage:
    """Validate a JPEG/PNG, fix EXIF rotation, downscale, and return upload-ready bytes."""
    if not data:
        raise VisionError(400, "The uploaded file is empty.")
    fmt = sniff_format(data)
    if fmt is None:
        raise VisionError(415, "Unsupported file type. Upload a JPEG or PNG image.")

    try:
        img = Image.open(io.BytesIO(data))
        img.load()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise VisionError(400, f"The image could not be decoded: {exc}") from exc

    # A phone photo may be stored sideways with an EXIF "orientation" tag; the model
    # sees raw pixels, so apply the rotation and re-encode.
    changed = img.getexif().get(0x0112, 1) != 1
    img = ImageOps.exif_transpose(img)
    if max(img.size) > max_side:
        img.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        changed = True

    if changed:
        # Re-encode. PNGs with transparency stay PNG; everything else becomes JPEG.
        buf = io.BytesIO()
        if fmt == "png" and img.mode in ("RGBA", "LA", "P"):
            img.save(buf, format="PNG", optimize=True)
        else:
            img.convert("RGB").save(buf, format="JPEG", quality=88)
            fmt = "jpeg"
        data = buf.getvalue()

    return PreparedImage(
        data=data,
        mime=f"image/{fmt}",
        format=fmt,
        width=img.width,
        height=img.height,
        sha256=hashlib.sha256(data).hexdigest(),
    )
