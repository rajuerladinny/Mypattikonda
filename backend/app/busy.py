"""A limit on how many heavy pages are built at once.

An area page or a nearby list reads thousands of rows. On 22 December 2026 a crawler opened hundreds of them in a few
minutes: they took every worker and database connection, the health check got no answer, and Render restarted the
site. Now a few are built at a time and the rest wait their turn without holding a worker or a connection. One that
waits too long gets "503, try again shortly", which crawlers understand as "slow down". All other pages are unaffected.
"""
import asyncio
import re

from starlette.responses import JSONResponse

HEAVY = re.compile(r"^/(?:near/[^/]+(?:/[^/]+)?/?|api/near/[^/]+|api/nearby(?:/summary)?)$")
AT_ONCE = 3  # of 15 database connections; the database has a tenth of a processor, so more would not be faster
WAIT_S = 10
MAX_WAITING = 60


class BusyGate:
    def __init__(self, app, at_once: int = AT_ONCE, wait_s: float = WAIT_S, max_waiting: int = MAX_WAITING):
        self.app, self.wait_s, self.max_waiting = app, wait_s, max_waiting
        self.slots = asyncio.Semaphore(at_once)
        self.waiting = 0

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not HEAVY.match(scope["path"]):
            return await self.app(scope, receive, send)
        if self.waiting >= self.max_waiting:
            return await self._busy(scope, receive, send)
        self.waiting += 1
        try:
            await asyncio.wait_for(self.slots.acquire(), self.wait_s)
        except TimeoutError:
            return await self._busy(scope, receive, send)
        finally:
            self.waiting -= 1
        held = True

        async def release_when_built(message):
            nonlocal held
            if held:  # the answer is ready: a visitor on a slow connection doesn't keep the slot
                held = False
                self.slots.release()
            await send(message)

        try:
            await self.app(scope, receive, release_when_built)
        finally:
            if held:
                self.slots.release()

    @staticmethod
    async def _busy(scope, receive, send):
        response = JSONResponse({"detail": "The site is busy. Please try again in a moment."}, status_code=503,
                                headers={"Retry-After": "30", "Cache-Control": "no-store"})
        await response(scope, receive, send)
