"""Many visitors at the same moment: share answers, and never lock up.

On 23 December 2026 twelve pages opened together just after a release and the site stopped for half a minute, although
the database and the server were mostly idle. Every request keeps a database connection until it is finished, and needs a
free worker to finish. All 40 workers were waiting for one of the 15 connections, and the requests that held those were
waiting for a worker. Two things prevent that:

* ``SharedAnswers``: public answers that are the same for everybody are worked out once and given to all who ask within
  ``KEEP_S`` seconds. A hundred people opening one page cost as much as one.
* ``OneLine``: at most ``AT_ONCE`` requests use the database at a time, fewer than there are connections. The rest wait in
  line without holding anything, and after ``WAIT_S`` seconds get "503, try again shortly".
"""

from __future__ import annotations

import asyncio
import gzip
import re
import time
from collections import OrderedDict
from contextlib import asynccontextmanager
from dataclasses import dataclass
from hashlib import blake2s

from starlette.datastructures import Headers, MutableHeaders
from starlette.exceptions import HTTPException

from . import locations
from .busy import BusyGate

AT_ONCE = 10  # below the connections in db.py, which leaves room for the health check and background work
WAIT_S = 20
MAX_WAITING = 500
KEEP_S = 15
MOST_BYTES = 1_000_000  # one answer
ALL_BYTES = 16_000_000  # everything kept
FREE = ("/assets/", "/media/", "/api/health")  # files and the health check don't wait in line

# Answers that depend only on the town and the address. Anything about one phone, member, owner or editor, anything that
# counts a view stays out. (Ads change places every KEEP_S seconds instead of at every visit.)
SHARED_API = re.compile(
    r"^/api/(?:live|news|notices|towns|locations|history|sections|site-config|weather|ticker|slides|categories|places|market-prices"
    r"|market-prices/(?:summary|week|page)|trains/page|property/summary|bus-routes|buses/(?:board|status|tips)|nearby|nearby/(?:summary|close)|ads|brand/[a-z0-9-]+/[a-z0-9.-]+)$")
REVALIDATE = {"/api/market-prices", "/api/market-prices/page", "/api/market-prices/week",
              "/api/market-prices/summary", "/api/places", "/api/categories", "/api/nearby"}
PRIVATE_PAGE = re.compile(r"^/(?:admin|owner|society|clinic-token|ad-report|search)(?:/|$)")
PAGE = re.compile(r"^/[^.]*$")  # files (sw.js, robots.txt, sitemaps) have a dot
PERSONAL = {b"authorization", b"range"}


def _low_data(headers) -> bool:
    """As pages.wants_low_data: the only thing about the visitor that changes a page."""
    from starlette.requests import Request

    from .routers.pages import wants_low_data
    return wants_low_data(Request({"type": "http", "headers": headers}))


@dataclass(frozen=True, slots=True)
class Answer:
    status: int
    headers: list
    body: bytes
    small: bytes | None  # the same, compressed once for everybody

    @property
    def size(self) -> int:
        return len(self.body) + len(self.small or b"")


async def _answer(messages: list) -> Answer:
    start, body = messages[0], b"".join(m.get("body", b"") for m in messages[1:])
    kind = Headers(raw=start["headers"]).get("content-type", "")
    small = None
    if len(body) >= 1024 and kind.startswith(("text/", "application/json")) and not any(k == b"content-encoding" for k, _ in start["headers"]):
        small = await asyncio.to_thread(gzip.compress, body, 6, mtime=0)
    return Answer(start["status"], start["headers"], body, small)


class SharedAnswers:
    def __init__(self, app, keep_s: float | None = None):
        self.app, self.keep_s = app, keep_s
        self.kept: OrderedDict[tuple, tuple[float, Answer]] = OrderedDict()
        self.bytes = 0
        self.coming: dict[tuple, asyncio.Future] = {}
        self.writes = 0

    def _key(self, scope):
        if scope["method"] != "GET":
            return None
        path = scope["path"]
        page = not path.startswith("/api/")
        if not (PAGE.match(path) and not PRIVATE_PAGE.match(path) and not path.startswith(FREE) if page else SHARED_API.match(path)):
            return None
        if any(name in PERSONAL or name.startswith(b"x-") and name.endswith(b"-key") for name, _ in scope["headers"]):
            return None
        here = locations.current_location.get()
        return here.slug if here else "", path, scope.get("query_string", b""), page and _low_data(scope["headers"])

    def forget(self):
        """Something was saved: nobody gets an answer from before it."""
        self.writes += 1
        self.kept.clear()
        self.coming.clear()  # those already waiting get the older answer; whoever asks from now on gets a new one
        self.bytes = 0

    def _keep(self, key, answer):
        if len(answer.body) > MOST_BYTES:
            return
        self._drop(key)
        self.kept[key] = (time.monotonic(), answer)
        self.bytes += answer.size
        while self.bytes > ALL_BYTES:
            self._drop(next(iter(self.kept)))

    def _drop(self, key):
        old = self.kept.pop(key, None)
        if old:
            self.bytes -= old[1].size

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        keep_s = KEEP_S if self.keep_s is None else self.keep_s
        from .page_data import COUNTERS

        if scope["method"] not in ("GET", "HEAD", "OPTIONS"):
            try:
                return await self.app(scope, receive, send)
            finally:
                if not scope["path"].startswith(COUNTERS):
                    self.forget()
        key = self._key(scope) if keep_s else None
        if key is None:
            return await self.app(scope, receive, send)
        while True:
            kept = self.kept.get(key)
            if kept and time.monotonic() - kept[0] < keep_s:
                return await self._give(kept[1], scope, send)
            coming = self.coming.get(key)
            if coming is None:
                break
            answer = await asyncio.shield(coming)
            if answer is not None:
                return await self._give(answer, scope, send)
            # The first one failed or left. One of those waiting tries next.
        mine = self.coming[key] = asyncio.get_running_loop().create_future()
        writes, messages, answer, shared = self.writes, [], None, None

        async def note(message):
            messages.append(message)

        try:
            await self.app(scope, receive, note)
            answer = await _answer(messages)
            if answer.status in (200, 404) and not any(
                    n == b"set-cookie" or n == b"cache-control" and (b"no-store" in v.lower() or b"private" in v.lower()) for n, v in answer.headers):
                if answer.status == 200 and scope["path"] in REVALIDATE:
                    headers = MutableHeaders(raw=answer.headers)
                    if (headers.get("content-type", "").startswith("application/json")
                            and "cache-control" not in headers and "etag" not in headers):
                        # Same representation across gzip and identity. Recheck before reuse, even after a write.
                        headers["ETag"] = f'W/"{blake2s(answer.body, digest_size=16).hexdigest()}"'
                        headers["Cache-Control"] = "private, no-cache"
                shared = answer
                if answer.status == 200 and writes == self.writes:
                    self._keep(key, answer)
        finally:
            if self.coming.get(key) is mine:
                del self.coming[key]
            mine.set_result(shared)
        await self._give(answer, scope, send)

    @staticmethod
    async def _give(answer, scope, send):
        start = {"type": "http.response.start", "status": answer.status, "headers": list(answer.headers)}
        body = answer.body
        if answer.small is not None:
            headers = MutableHeaders(raw=start["headers"])
            headers.add_vary_header("Accept-Encoding")
            if "gzip" in Headers(scope=scope).get("accept-encoding", ""):
                body = answer.small
                headers["Content-Encoding"] = "gzip"
                headers["Content-Length"] = str(len(body))
        if answer.status == 200 and scope["path"] in REVALIDATE:
            headers = MutableHeaders(raw=start["headers"])
            tag = headers.get("etag")
            candidates = Headers(scope=scope).get("if-none-match", "").split(",")
            if tag and any(t.strip().removeprefix("W/") in ("*", tag.removeprefix("W/")) for t in candidates):
                start["status"], body = 304, b""
                del headers["content-length"]
                del headers["content-encoding"]
        await send(start)
        await send({"type": "http.response.body", "body": body})


@asynccontextmanager
async def outside_the_line(request):
    """For a long job that needs no database (photos wait for each other): others may use this request's place. The
    caller must have given its connection back. It takes a place again before it goes on."""
    step_out, step_in = request.scope.get("line", (None, None))
    if step_out:
        step_out()
    yield
    if step_in:
        await step_in()


class OneLine:
    def __init__(self, app, at_once: int = AT_ONCE, wait_s: float = WAIT_S, max_waiting: int = MAX_WAITING):
        self.app, self.wait_s, self.max_waiting = app, wait_s, max_waiting
        self.slots = asyncio.Semaphore(at_once)
        self.waiting = 0

    async def _enter(self) -> bool:
        if self.waiting >= self.max_waiting:
            return False
        self.waiting += 1
        try:
            await asyncio.wait_for(self.slots.acquire(), self.wait_s)
            return True
        except TimeoutError:
            return False
        finally:
            self.waiting -= 1

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["path"].startswith(FREE):
            return await self.app(scope, receive, send)
        held = False
        headers = dict(scope["headers"])
        sends_body = headers.get(b"content-length", b"0") != b"0" or b"transfer-encoding" in headers
        if not sends_body:
            held = await self._enter()
            if not held:
                return await BusyGate._busy(scope, receive, send)

        async def step_in():
            nonlocal held
            if not held:
                held = await self._enter()
                if not held:
                    raise HTTPException(503, "The site is busy. Please try again in a moment.", headers={"Retry-After": "30"})

        def step_out():
            nonlocal held
            if held:
                held = False
                self.slots.release()

        scope["line"] = (step_out, step_in)

        async def receive_then_enter():
            """A photo sent over a slow line takes its place in line only once it has arrived."""
            message = await receive()
            if message["type"] == "http.request" and not message.get("more_body"):
                await step_in()
            return message

        try:
            await self.app(scope, receive_then_enter if sends_body else receive, send)
        finally:
            if held:
                self.slots.release()
