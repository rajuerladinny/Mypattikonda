"""The whole sitemap as search engines read it: the index, then every file it lists."""
import re


def whole_sitemap(client) -> str:
    index = client.get("/sitemap.xml").text
    files = re.findall(r"<loc>https?://[^/]+(/sitemap-[^<]+)</loc>", index)
    assert files, index[:300]
    return "\n".join(client.get(f).text for f in files)
