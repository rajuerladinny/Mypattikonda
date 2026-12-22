"""Stops a request that sends more than its address needs.

The declared size is checked first, then the bytes are counted as they arrive: a sender can leave the size out or lie
about it. Files and editors' imports get the full allowance (settings.max_body_mb); everything else a visitor sends is
a short form.
"""
from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse

FORM_MB = 2  # the longest is a neighbour's item for sale, with its small photo inside
TOO_BIG = "That upload is too large."


class BodyLimit:
    def __init__(self, app, max_mb: int):
        self.app, self.max_mb = app, max_mb

    def allowed(self, scope, headers: dict[bytes, bytes]) -> int:
        files = headers.get(b"content-type", b"").lower().startswith(b"multipart/form-data")
        return (self.max_mb if files or scope["path"].startswith("/api/admin/") else min(FORM_MB, self.max_mb)) * 1024 * 1024

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] in ("GET", "HEAD", "OPTIONS"):
            return await self.app(scope, receive, send)
        headers = dict(scope["headers"])
        most = self.allowed(scope, headers)
        try:
            too_big = int(headers.get(b"content-length", b"0")) > most
        except ValueError:
            too_big = True
        if too_big:
            return await JSONResponse({"detail": TOO_BIG}, status_code=413)(scope, receive, send)
        seen = 0

        async def counted():
            nonlocal seen
            message = await receive()
            seen += len(message.get("body", b""))
            if seen > most:
                raise HTTPException(413, TOO_BIG)
            return message

        await self.app(scope, counted, send)
