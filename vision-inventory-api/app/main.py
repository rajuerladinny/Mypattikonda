"""Vision Inventory API: image in, structured list of detected objects out."""

import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
from fastapi import Depends, FastAPI, File, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse

from .config import Settings, get_settings
from .errors import VisionError
from .openrouter import OpenRouterClient
from .schemas import AnalyzeResponse, ErrorResponse, HealthResponse
from .service import Analyzer, diff_inventory

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("vision_inventory")

STATIC_DIR = Path(__file__).parent / "static"

DESCRIPTION = """
Upload a photo and get back a structured inventory of the objects in it,
detected by a vision model through [OpenRouter](https://openrouter.ai).

* **`POST /analyze`**: upload one JPEG or PNG, get JSON back. Try it below.
* **`WS /ws/analyze`**: real-time stream. Send image frames, receive results plus
  what was added, removed or changed since the previous frame.
* **`GET /live`**: a browser demo that streams your webcam to the WebSocket.
"""

ERROR_RESPONSES = {
    code: {"model": ErrorResponse, "description": desc}
    for code, desc in {
        400: "The file is empty or cannot be decoded.",
        413: "The image is too large.",
        415: "The file is not a JPEG or PNG.",
        429: "Rate limited by OpenRouter.",
        502: "OpenRouter or the model returned an error or unusable output.",
        503: "OPENROUTER_API_KEY is not configured.",
        504: "The model timed out.",
    }.items()
}


def create_app(settings: Settings | None = None, transport: httpx.AsyncBaseTransport | None = None) -> FastAPI:
    settings = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        client = OpenRouterClient(settings, transport=transport)
        app.state.analyzer = Analyzer(settings, client)
        if not settings.openrouter_api_key:
            log.warning("OPENROUTER_API_KEY is not set; /analyze will return 503.")
        log.info("Using model %s", settings.openrouter_model)
        yield
        await client.aclose()

    app = FastAPI(
        title="Vision Inventory API",
        version="1.0.0",
        description=DESCRIPTION,
        lifespan=lifespan,
    )

    @app.exception_handler(VisionError)
    async def vision_error_handler(_: Request, exc: VisionError):
        return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})

    def get_analyzer(request: Request) -> Analyzer:
        return request.app.state.analyzer

    @app.get("/", include_in_schema=False)
    async def root():
        return RedirectResponse("/docs")

    @app.get("/health", response_model=HealthResponse, tags=["system"])
    async def health():
        return HealthResponse(
            status="ok",
            model=settings.openrouter_model,
            api_key_configured=bool(settings.openrouter_api_key),
        )

    @app.post(
        "/analyze",
        response_model=AnalyzeResponse,
        responses=ERROR_RESPONSES,
        tags=["analyze"],
        summary="Detect the objects in an image",
    )
    async def analyze(
        file: UploadFile = File(..., description="A JPEG or PNG image."),
        analyzer: Analyzer = Depends(get_analyzer),
    ) -> AnalyzeResponse:
        """Upload a JPEG or PNG and receive the objects the vision model detected.

        Each entry has a `name` (e.g. `chair`, `table`), plus `quantity`,
        `confidence` and `category`. Identical images are served from cache.
        """
        data = await file.read(analyzer.max_bytes + 1)
        result = await analyzer.analyze(data)
        log.info(
            "analyze file=%s objects=%d cached=%s ms=%d",
            file.filename, len(result.objects), result.cached, result.processing_ms,
        )
        return result

    @app.get("/live", include_in_schema=False)
    async def live():
        return FileResponse(STATIC_DIR / "live.html")

    @app.websocket("/ws/analyze")
    async def ws_analyze(ws: WebSocket):
        """Real-time analysis.

        Client -> server: binary messages, each a JPEG/PNG frame; or text JSON
        `{"type": "ping"}` / `{"type": "reset"}`.
        Server -> client: JSON `ready`, `processing`, `result` (with `changes`
        and `skipped_frames`), `error`, `pong`.

        Only the newest frame is analysed: frames that arrive while the model is
        busy replace each other, so the stream never builds up a backlog.
        """
        analyzer: Analyzer = ws.app.state.analyzer
        await ws.accept()
        send_lock = asyncio.Lock()

        async def send(msg: dict) -> None:
            async with send_lock:
                await ws.send_json(msg)

        slot: dict = {"id": 0, "data": None}
        state = {"skipped": 0, "previous": {}}
        frame_ready = asyncio.Event()

        async def worker() -> None:
            last_run = 0.0
            while True:
                await frame_ready.wait()
                wait = settings.ws_min_interval_s - (time.monotonic() - last_run)
                if wait > 0:
                    await asyncio.sleep(wait)
                frame_ready.clear()
                frame_id, data = slot["id"], slot["data"]
                slot["data"] = None
                if data is None:
                    continue
                skipped, state["skipped"] = state["skipped"], 0
                last_run = time.monotonic()
                await send({"type": "processing", "frame": frame_id})
                try:
                    result = await analyzer.analyze(data)
                except VisionError as exc:
                    await send({"type": "error", "frame": frame_id, "status": exc.status_code, "detail": exc.message})
                    continue
                changes = diff_inventory(state["previous"], result.objects)
                state["previous"] = {o.name: o.quantity for o in result.objects}
                await send({
                    "type": "result",
                    "frame": frame_id,
                    "skipped_frames": skipped,
                    "changes": changes,
                    **result.model_dump(),
                })

        await send({
            "type": "ready",
            "model": settings.openrouter_model,
            "min_interval_s": settings.ws_min_interval_s,
            "max_upload_mb": settings.max_upload_mb,
        })
        task = asyncio.create_task(worker())
        try:
            while True:
                msg = await ws.receive()
                if msg["type"] == "websocket.disconnect":
                    break
                if task.done():
                    break
                if msg.get("bytes") is not None:
                    if slot["data"] is not None:
                        state["skipped"] += 1
                    slot["id"] += 1
                    slot["data"] = msg["bytes"]
                    frame_ready.set()
                elif msg.get("text"):
                    try:
                        cmd = json.loads(msg["text"]).get("type")
                    except (ValueError, AttributeError):
                        cmd = None
                    if cmd == "ping":
                        await send({"type": "pong"})
                    elif cmd == "reset":
                        state["previous"] = {}
                        await send({"type": "reset"})
                    else:
                        await send({"type": "error", "status": 400, "detail": "Send image frames as binary messages."})
        except WebSocketDisconnect:
            pass
        finally:
            task.cancel()
            try:
                await task
            except (asyncio.CancelledError, Exception):
                pass

    return app


app = create_app()
