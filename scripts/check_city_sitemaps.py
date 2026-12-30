"""Daily public sitemap check. Read the index and child files, never crawl the entire directory."""
import json
import re
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import parse_qs, urlsplit
from urllib.request import urlopen
from xml.etree import ElementTree as ET

SITE = "https://mana-ooru.com"
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"


def fetch(path):
    for attempt in range(3):
        try:
            with urlopen(SITE + path, timeout=40) as result:
                return result.read()
        except OSError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)


def links(path, kind):
    root = ET.fromstring(fetch(path))
    entries = root.findall(f"{NS}{kind}/{NS}loc")
    if not entries:
        raise ValueError(f"Empty {path}")
    for entry in entries:
        if not entry.text or not entry.text.startswith(SITE + "/"):
            raise ValueError(f"Unexpected origin in {path}")
        yield entry.text[len(SITE):]


def check():
    towns = {item["slug"] for item in json.loads(fetch("/api/locations"))}
    children = list(links("/sitemap.xml", "sitemap"))
    missing = {f"/sitemap-{town}.xml" for town in towns} - set(children)
    if missing or len(children) != len(set(children)):
        raise ValueError(f"Duplicate or missing child sitemaps: {sorted(missing)}")
    seen = set()
    with ThreadPoolExecutor(max_workers=3) as pool:
        for file, paths in zip(children, pool.map(lambda path: list(links(path, "url")), children)):
            match = re.fullmatch(r"/sitemap-([a-z0-9-]+)\.xml", file)
            if not match or match[1].removesuffix("-areas") not in towns:
                raise ValueError(f"Unexpected city sitemap {file}")
            city = match[1].removesuffix("-areas")
            counts = Counter()
            for path in paths:
                url = urlsplit(path)
                parts = url.path.strip("/").split("/")
                if city == "pattikonda":
                    if parts[0] in towns:
                        raise ValueError(f"Unexpected city prefix in {file}: {path}")
                elif parts.pop(0) != city:
                    raise ValueError(f"Wrong city in {file}: {path}")
                section = parts[0] if parts and parts[0] else "home"
                if section in {"admin", "owner", "search", "api", "ad-report"} or path in seen:
                    raise ValueError(f"Private or duplicate path in {file}: {path}")
                if file.endswith("-areas.xml") and section != "near":
                    raise ValueError(f"Unexpected area URL in {file}: {path}")
                seen.add(path)
                counts[parse_qs(url.query).get("lang", ["en"])[0], section] += 1
            print(file, len(paths), " ".join(f"{lang}/{page}={n}" for (lang, page), n in sorted(counts.items())))
    print(f"{len(towns)} towns, {len(children)} sitemaps, {len(seen)} unique URLs")


if __name__ == "__main__":
    check()
