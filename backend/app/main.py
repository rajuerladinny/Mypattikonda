import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .config import get_settings
from . import audit  # noqa: F401  (registers the activity-log hook)
from . import mandi, news
from .routers import admin, admin_extra, ads, community, pages, public
from .routers import push as push_routes

settings = get_settings()
if settings.environment == "production" and settings.secret_key == "dev-only-secret-change-me":
    raise RuntimeError("Set SECRET_KEY to a long random value before running in production.")

@asynccontextmanager
async def lifespan(_: FastAPI):
    tasks = []
    if settings.news_auto_refresh:
        tasks.append(asyncio.create_task(news.refresh_loop(settings.news_refresh_minutes)))
    if settings.data_gov_api_key:
        tasks.append(asyncio.create_task(mandi.refresh_loop()))
    yield
    for task in tasks:
        task.cancel()


app = FastAPI(title="Pattikonda API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)")
    if settings.environment == "production":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response


app.include_router(public.router)
app.include_router(admin.router)
app.include_router(community.router)
app.include_router(admin_extra.router)
app.include_router(ads.router)
app.include_router(push_routes.router)

settings.media_root.mkdir(parents=True, exist_ok=True)
app.mount(settings.media_url, StaticFiles(directory=settings.media_root), name="media")


@app.get("/api/health")
def health():
    return {"ok": True}


# Must be last: catch-all that serves the built frontend with share-preview tags.
if settings.frontend_dist:
    app.mount("/assets", StaticFiles(directory=settings.frontend_dist / "assets"), name="assets")
app.include_router(pages.router)
