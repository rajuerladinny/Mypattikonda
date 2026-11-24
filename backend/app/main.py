import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from . import news
from .routers import admin, pages, public

settings = get_settings()

@asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(news.refresh_loop(settings.news_refresh_minutes)) if settings.news_auto_refresh else None
    yield
    if task:
        task.cancel()


app = FastAPI(title="Pattikonda API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(public.router)
app.include_router(admin.router)

settings.media_root.mkdir(parents=True, exist_ok=True)
app.mount(settings.media_url, StaticFiles(directory=settings.media_root), name="media")


@app.get("/api/health")
def health():
    return {"ok": True}


# Must be last: catch-all that serves the built frontend with share-preview tags.
if settings.frontend_dist:
    app.mount("/assets", StaticFiles(directory=settings.frontend_dist / "assets"), name="assets")
app.include_router(pages.router)
