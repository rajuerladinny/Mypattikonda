"""Prepare repository photos before committing them.

    backend/.venv/bin/python scripts/prepare_photos.py

1. Any image in frontend/public/assets/photos that isn't listed in photos.json is added with
   blank fields for you to fill in (it stays hidden until "permission" is filled in).
2. For every listed photo, phone- and tablet-sized WebP copies (480, 960, 1600 px wide) are written
   to _sized/, and the photo's size and copies are recorded in photos.json.
Run it again after adding or replacing photos, then commit the folder.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1] / "frontend" / "public" / "assets" / "photos"
SIZED = "_sized"
QUALITY = 82  # a very detailed photo can ask for less with its own "quality" in photos.json, to keep the home page light
WIDTHS = (480, 960, 1600)
IMAGE_EXT = {".jpg", ".jpeg", ".png", ".webp"}
BLANK = {"place": "", "kind": "landmark", "alt": "", "caption": "", "credit": "", "permission": "",
         "taken": None, "focal": [0.5, 0.5]}


def main(root: Path = ROOT) -> int:
    manifest_path = root / "photos.json"
    data = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {"photos": []}
    listed = {e["file"] for e in data["photos"]}
    for path in sorted(root.rglob("*")):
        rel = path.relative_to(root).as_posix()
        if path.suffix.lower() in IMAGE_EXT and not rel.startswith(SIZED + "/") and rel not in listed:
            data["photos"].append({"file": rel, **BLANK})
            print(f"added {rel} to photos.json: fill in place, alt, credit and permission")
    for e in data["photos"]:
        src = root / e["file"]
        if not src.is_file():
            print(f"missing file: {e['file']}", file=sys.stderr)
            continue
        with Image.open(src) as raw:
            img = ImageOps.exif_transpose(raw).convert("RGB")
        w, h = img.size
        variants = []
        for target in sorted({x for x in WIDTHS if x < w} | {min(w, WIDTHS[-1])}):
            rel = f"{SIZED}/{Path(e['file']).with_suffix('').as_posix()}-{target}.webp"
            out = root / rel
            out.parent.mkdir(parents=True, exist_ok=True)
            th = round(h * target / w)
            img.resize((target, th), Image.LANCZOS).save(out, "WEBP", quality=e.get("quality", QUALITY), method=6 if "quality" in e else 4)
            variants.append({"width": target, "height": th, "file": rel})
        e["width"], e["height"], e["variants"] = w, h, variants
        print(f"prepared {e['file']}: {w}x{h}, {len(variants)} sizes")
    manifest_path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
