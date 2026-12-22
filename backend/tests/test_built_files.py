"""Built scripts and styles go out as the ready-made Brotli copy; browsers without Brotli get gzip as before."""

from fastapi import FastAPI
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.testclient import TestClient

from app.main import BuiltFiles


def test_ready_made_copy_is_served_when_the_browser_reads_it(tmp_path):
    (tmp_path / "a.js").write_text("let a = 1;" * 300)
    (tmp_path / "a.js.br").write_bytes(b"\x8b\x02\x80let a\x03")  # any bytes: only checked for being passed on untouched
    (tmp_path / "b.css").write_text("p{}" * 600)
    (tmp_path / "c.webp").write_bytes(b"picture")
    app = FastAPI()
    app.add_middleware(GZipMiddleware, minimum_size=1024)
    app.mount("/assets", BuiltFiles(directory=tmp_path))
    c = TestClient(app)

    def get(path, accept):
        with c.stream("GET", "/assets/" + path, headers={"Accept-Encoding": accept}) as r:
            return r.status_code, r.headers, b"".join(r.iter_raw())

    status, head, body = get("a.js", "gzip, deflate, br, zstd")
    assert (status, head["content-encoding"], body) == (200, "br", (tmp_path / "a.js.br").read_bytes())
    assert head["content-type"].startswith("text/javascript") and "Accept-Encoding" in head["vary"]
    for accept in ("gzip", "gzip, br;q=0"):
        assert get("a.js", accept)[1]["content-encoding"] == "gzip"
    assert "content-encoding" not in get("a.js", "identity")[1]
    assert get("b.css", "br, gzip")[1]["content-encoding"] == "gzip"  # no ready-made copy
    assert get("c.webp", "br, gzip")[2] == b"picture"
    assert get("missing.js", "br")[0] == 404 and get("../a.js", "br")[0] == 404
