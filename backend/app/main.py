from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from .routers import admin, pages, public

settings = get_settings()

app = FastAPI(title="Pattikonda API", version="0.1.0")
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
