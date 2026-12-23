import asyncio
import logging
import re
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import Headers

from .config import get_settings
from .locations import LocationMiddleware
from .security import content_security_policy
from .body_limit import BodyLimit
from .busy import BusyGate
from .runtime_health import ApiTiming, monitor
from . import audit  # noqa: F401  (registers the activity-log hook)
from . import mandi, news
from .routers import listing_quality
from .routers import admin, admin_extra, ads, community, gold, pages, property as property_routes, public
from .routers import instagram as instagram_routes
from .routers import nineties as nineties_routes
from .routers import home_services as home_services_routes
from .routers import stock as stock_routes
from .routers import stock_alerts as stock_alert_routes
from .routers import temple_plan as temple_plan_routes
from .routers import civic as civic_routes
from .routers import pilot as pilot_routes
from .routers import society_space as society_space_routes
from .routers import pilot_field as pilot_field_routes
from .routers import feedback as feedback_routes
from .routers import push as push_routes
from .routers import autofill as autofill_routes
from .routers import send_timings as send_timings_routes
from .routers import journeys as journeys_routes
from .routers import positions as positions_routes
from .routers import retail_quotes, collective
from .routers import area_updates as area_updates_routes
from .routers import volunteer as volunteer_routes
from .routers import data_requests as data_request_routes
from .routers import invites as invite_routes
from .routers import safety as safety_routes
from .routers import city_transit
from .routers import earnings, confirm, league, quiz, contest, ask, banks, games, deadlines, brand, campaigns, clinic, digest, growth, holidays, imports, ooru, bot, directory, buses, community2, income, live, m4, local, merchant, metro, search_index, owner, panchang, site, societies, tirumala, trains, wishes

from . import page_data
from .found import CrawlerReads

settings = get_settings()
if settings.sentry_dsn:
    import sentry_sdk

    # Errors only (no performance tracing), and never visitors' personal data.
    sentry_sdk.init(dsn=settings.sentry_dsn, environment=settings.environment, send_default_pii=False, traces_sample_rate=0)
if settings.environment == "production" and settings.secret_key == "dev-only-secret-change-me":
    raise RuntimeError("Set SECRET_KEY to a long random value before running in production.")

async def _warm_area_pages():
    from . import area_places
    from .db import SessionLocal

    def names():
        with SessionLocal() as db:
            area_places.load_names(db)
    try:
        await asyncio.to_thread(names)
        await asyncio.to_thread(area_places.warm_near_pages)
    except Exception:  # noqa: BLE001  (the first visitor builds the list instead)
        logging.getLogger("uvicorn.error").exception("Area pages could not be prepared at start-up")


@asynccontextmanager
async def lifespan(_: FastAPI):
    tasks = [asyncio.create_task(_warm_area_pages())]
    from . import retention
    from . import health_history
    tasks.append(asyncio.create_task(health_history.loop()))
    tasks.append(asyncio.create_task(retention.loop()))  # always: deleting data on time is not optional
    if settings.news_auto_refresh:
        tasks.append(asyncio.create_task(news.refresh_loop(settings.news_refresh_minutes)))
        tasks.append(asyncio.create_task(tirumala.watch_loop()))
    if settings.data_gov_api_key:
        tasks.append(asyncio.create_task(mandi.refresh_loop()))
    if settings.morning_push:
        from . import morning
        tasks.append(asyncio.create_task(morning.loop()))
        tasks.append(asyncio.create_task(tirumala.loop()))
        tasks.append(asyncio.create_task(deadlines.loop()))
        from . import auto_alerts, game_reminder
        tasks.append(asyncio.create_task(auto_alerts.loop()))
        tasks.append(asyncio.create_task(game_reminder.loop()))
    if settings.town_autofill:
        from . import autofill
        tasks.append(asyncio.create_task(autofill.loop()))
    yield
    for task in tasks:
        task.cancel()
    await asyncio.to_thread(health_history.save_at_stop)


_docs = settings.api_docs and settings.environment != "production"
app = FastAPI(title="Mana Ooru API", version="0.1.0", lifespan=lifespan,
              docs_url="/docs" if _docs else None, redoc_url=None, openapi_url="/openapi.json" if _docs else None)
# Innermost first: the town is chosen for every request; responses over 1 KB are compressed (JSON lists
# and server-rendered pages shrink 70-85%, which matters on rural mobile data); CORS wraps both so even an
# "unknown town" error carries the CORS headers the browser needs to read it.
app.add_middleware(BodyLimit, max_mb=settings.max_body_mb)
app.add_middleware(BusyGate)  # inside LocationMiddleware, so it sees addresses without the town
app.add_middleware(LocationMiddleware)
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=6)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type", "X-Location", "X-Owner-Key", "X-Organiser-Key"],
)

_FINGERPRINTED = re.compile(r"^/assets/[^/]+-[A-Za-z0-9_-]{8}\.(?:js|css|woff2?|wasm)$")
_CSP = content_security_policy(https=settings.site_url.startswith("https://"))


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path
    page_data.written(request.method, path)
    if _FINGERPRINTED.match(path) and response.status_code == 200:
        # Vite names build files by their content hash, so a name never changes meaning: cache for a year.
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif path.startswith("/api/"):
        if path.startswith("/api/admin") or path.startswith("/api/owner") or path.startswith("/api/push"):
            response.headers.setdefault("Cache-Control", "no-store")
        # Search engines may read the data the pages load (so they see the page as people do), but the
        # data itself should never show up in search results. Pictures (share cards, photos) stay indexable.
        if "json" in response.headers.get("content-type", ""):
            response.headers.setdefault("X-Robots-Tag", "noindex")
    elif "text/html" in response.headers.get("content-type", ""):
        response.headers.setdefault("Content-Security-Policy", _CSP)
    response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
    response.headers.setdefault("X-Permitted-Cross-Domain-Policies", "none")
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(self), geolocation=(self), payment=(), usb=()")
    if settings.environment == "production":
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response


app.include_router(send_timings_routes.router)
app.include_router(autofill_routes.router)  # before public: /api/buses/tips is not a route slug
app.include_router(journeys_routes.router)
app.include_router(positions_routes.router)
app.include_router(retail_quotes.router)
app.include_router(collective.router)
app.include_router(volunteer_routes.router)
app.include_router(invite_routes.router)
app.include_router(data_request_routes.router)
app.include_router(safety_routes.router)
app.include_router(city_transit.router)
app.include_router(public.router)
app.include_router(admin.router)
app.include_router(listing_quality.router)
app.include_router(community.router)
app.include_router(area_updates_routes.router)
app.include_router(admin_extra.router)
app.include_router(ads.router)
app.include_router(push_routes.router)
app.include_router(local.router)
app.include_router(local.admin_router)
app.include_router(owner.router)
app.include_router(bot.router)
app.include_router(live.router)
app.include_router(buses.router)
app.include_router(site.router)
app.include_router(wishes.router)
app.include_router(community2.router)
app.include_router(income.router)
app.include_router(m4.router)
app.include_router(banks.router)
app.include_router(directory.router)
app.include_router(ask.router)
app.include_router(growth.router)
app.include_router(merchant.router)
app.include_router(merchant.admin)
app.include_router(ooru.router)
app.include_router(imports.router)
app.include_router(campaigns.router)
app.include_router(holidays.router)
app.include_router(brand.router)
app.include_router(clinic.router)
app.include_router(digest.router)
app.include_router(trains.router)
app.include_router(tirumala.router)
app.include_router(deadlines.router)
app.include_router(panchang.router)
app.include_router(metro.router)
app.include_router(games.router)
app.include_router(contest.router)
app.include_router(quiz.router)
app.include_router(league.router)
app.include_router(confirm.router)
app.include_router(earnings.router)
app.include_router(search_index.router)
app.include_router(societies.router)

settings.media_root.mkdir(parents=True, exist_ok=True)
app.mount(settings.media_url, StaticFiles(directory=settings.media_root), name="media")


@app.get("/api/health")
def health():
    """For uptime monitors: 200 only when the database answers too."""
    from sqlalchemy import text

    from .db import SessionLocal
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        return JSONResponse({"ok": False, "database": False}, status_code=503)
    return {"ok": True}


@app.get("/api/health/status")
def health_status():
    """Database size against the plan's disk, and how old the last backup is. Read by the outage alarm."""
    from . import freshness, ops
    from .db import SessionLocal

    with SessionLocal() as db:
        return {**ops.status(db), "runtime_alerts": monitor.snapshot(db)["alerts"], "late_sources": freshness.late(freshness.sources(db))}


# Must be last: catch-all that serves the built frontend with share-preview tags.
class BuiltFiles(StaticFiles):
    """The built site. Scripts and styles have a ready-made Brotli copy beside them (vite.config.ts), sent to every
    browser that reads it instead of compressing the file again for each visitor."""

    async def get_response(self, path, scope):
        accepts = Headers(scope=scope).get("accept-encoding", "")
        if path.endswith((".js", ".css", ".wasm")):
            if re.search(r"\bbr\b(?!\s*;\s*q=0(?:\.0*)?\s*(?:,|$))", accepts):
                full, stat = self.lookup_path(path + ".br")
                if stat:
                    kind = {"js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8", "wasm": "application/wasm"}[path.rsplit(".", 1)[1]]
                    return FileResponse(
                        full, stat_result=stat, media_type=kind, headers={"Content-Encoding": "br", "Vary": "Accept-Encoding"})
            response = await super().get_response(path, scope)
            response.headers["Vary"] = "Accept-Encoding"
            return response
        return await super().get_response(path, scope)


if settings.frontend_dist:
    app.mount("/assets", BuiltFiles(directory=settings.frontend_dist / "assets"), name="assets")
app.include_router(gold.router)
app.include_router(property_routes.router)
app.include_router(instagram_routes.router)
app.include_router(nineties_routes.router)
app.include_router(home_services_routes.router)
app.include_router(stock_routes.router)
app.include_router(stock_alert_routes.router)
app.include_router(temple_plan_routes.router)
app.include_router(civic_routes.router)
app.include_router(pilot_routes.router)
app.include_router(society_space_routes.router)
app.include_router(pilot_field_routes.router)
app.include_router(feedback_routes.router)
app.include_router(pages.router)


class HeadAsGet:
    """Answer HEAD for pages, robots.txt and the sitemap the way GET would, without the body.
    Crawlers and sitemap checkers send HEAD first; a 405 there can make them skip the page.
    API paths are left alone (a GET there may count a view)."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "HEAD" or scope["path"].startswith("/api/"):
            return await self.app(scope, receive, send)

        async def no_body(message):
            if message["type"] == "http.response.body":
                if message.get("more_body"):
                    return
                message = {"type": "http.response.body", "body": b"", "more_body": False}
            await send(message)

        await self.app(dict(scope, method="GET"), receive, no_body)


app.add_middleware(HeadAsGet)
app.add_middleware(ApiTiming)
app.add_middleware(CrawlerReads)  # outermost: sees the address as asked, with the town in it
