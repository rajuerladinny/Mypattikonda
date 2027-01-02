import asyncio
import logging
import re
from contextlib import asynccontextmanager
from time import monotonic

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import Headers, MutableHeaders

from .config import get_settings
from .locations import LocationMiddleware
from .security import content_security_policy
from .body_limit import BodyLimit
from .busy import BusyGate
from .crowd import OneLine, SharedAnswers
from .runtime_health import ApiTiming, monitor
from .transfer import BodyMeter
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
from .routers import trip_places as trip_places_routes
from .routers import positions as positions_routes
from .routers import retail_quotes, collective
from .routers import area_updates as area_updates_routes
from .routers import volunteer as volunteer_routes
from .routers import data_requests as data_request_routes
from .routers import invites as invite_routes
from .routers import safety as safety_routes
from .routers import city_transit
from .routers import earnings, confirm, league, quiz, contest, ask, banks, games, deadlines, messages, brand, campaigns, clinic, digest, growth, holidays, imports, ooru, bot, directory, buses, community2, income, live, m4, local, merchant, metro, search_index, owner, panchang, site, societies, tirumala, trains, wishes

from . import page_data
from .found import CrawlerReads

settings = get_settings()
if settings.sentry_dsn:
    import sentry_sdk

    # Errors only (no performance tracing), and never visitors' personal data.
    sentry_sdk.init(dsn=settings.sentry_dsn, environment=settings.environment, send_default_pii=False, traces_sample_rate=0)
if settings.environment == "production" and settings.secret_key == "dev-only-secret-change-me":
    raise RuntimeError("Set SECRET_KEY to a long random value before running in production.")

WARM_S = 25  # visitors wait for a new server no longer than this
_warm_until = 0.0


async def _warm_home_pages():
    """Opens each live town's home page once. The first page after a start takes seconds on the small server, so a new one
    says "not ready" (see health) until this is done, and the old one goes on serving meanwhile."""
    global _warm_until
    import httpx

    from . import locations
    try:
        await asyncio.to_thread(locations.refresh)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://warm-up") as me:
            for town in locations.published():
                await me.get("/" if town.slug == locations.DEFAULT_SLUG else f"/{town.slug}/")
    except Exception:  # noqa: BLE001  (the first visitors wait a little longer instead)
        logging.getLogger("uvicorn.error").exception("Home pages could not be prepared at start-up")
    finally:
        _warm_until = 0.0


async def _warm():
    await _warm_home_pages()
    await _warm_area_pages()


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
    global _warm_until
    if settings.environment == "production" and settings.frontend_dist:
        _warm_until = monotonic() + WARM_S
    tasks = [asyncio.create_task(_warm() if settings.frontend_dist else _warm_area_pages())]
    from . import retention
    from . import health_history
    tasks.append(asyncio.create_task(health_history.loop()))
    tasks.append(asyncio.create_task(retention.loop()))  # always: deleting data on time is not optional
    from . import tell_bing
    if tell_bing.on():
        tasks.append(asyncio.create_task(tell_bing.loop()))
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
        from . import auto_alerts, game_reminder, week_page
        tasks.append(asyncio.create_task(auto_alerts.loop()))
        tasks.append(asyncio.create_task(game_reminder.loop()))
        tasks.append(asyncio.create_task(week_page.loop()))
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
# These see addresses without the town. A shared answer needs no place in either line, and a heavy page waits for its turn
# among the heavy ones before it joins the general line.
app.add_middleware(OneLine)
app.add_middleware(BusyGate)
app.add_middleware(SharedAnswers)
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


class SecurityHeaders:
    """Pure ASGI: BaseHTTPMiddleware started extra tasks for every request, a cost that shows when many visitors come at once."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path = scope["path"]

        async def with_headers(message):
            if message["type"] == "http.response.start":
                page_data.written(scope["method"], path)
                _security_headers(MutableHeaders(scope=message), path, message["status"])
            await send(message)

        await self.app(scope, receive, with_headers)


def _security_headers(headers: MutableHeaders, path: str, status: int) -> None:
    kind = headers.get("content-type", "")
    if _FINGERPRINTED.match(path) and status == 200:
        # Vite names build files by their content hash, so a name never changes meaning: cache for a year.
        headers["Cache-Control"] = "public, max-age=31536000, immutable"
    elif path.startswith("/api/"):
        if path.startswith("/api/admin") or path.startswith("/api/owner") or path.startswith("/api/push"):
            headers.setdefault("Cache-Control", "no-store")
        # Search engines may read the data the pages load (so they see the page as people do), but the
        # data itself should never show up in search results. Pictures (share cards, photos) stay indexable.
        if "json" in kind:
            headers.setdefault("X-Robots-Tag", "noindex")
    elif "text/html" in kind:
        headers.setdefault("Content-Security-Policy", _CSP)
    for name, value in _EVERY_ANSWER:
        headers.setdefault(name, value)


_EVERY_ANSWER = [
    ("Cross-Origin-Opener-Policy", "same-origin"),
    ("X-Permitted-Cross-Domain-Policies", "none"),
    ("X-Content-Type-Options", "nosniff"),
    ("Referrer-Policy", "strict-origin-when-cross-origin"),
    ("X-Frame-Options", "DENY"),
    ("Permissions-Policy", "camera=(), microphone=(self), geolocation=(self), payment=(), usb=()"),
]
if settings.environment == "production":
    _EVERY_ANSWER.append(("Strict-Transport-Security", "max-age=31536000; includeSubDomains"))

app.add_middleware(SecurityHeaders)

app.include_router(send_timings_routes.router)
app.include_router(autofill_routes.router)  # before public: /api/buses/tips is not a route slug
app.include_router(journeys_routes.router)
app.include_router(trip_places_routes.router)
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
app.include_router(messages.router)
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
    """For uptime monitors: 200 only when the database answers too. A new server also prepares its first pages first."""
    if monotonic() < _warm_until:
        return JSONResponse({"ok": False, "starting": True}, status_code=503)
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


@app.get("/app-review", include_in_schema=False)
def app_review_entry():
    """Fixed destination for the verified Android App Link. Never collect credentials here."""
    return HTMLResponse("""<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>App review · Mana Ooru</title>
<style>
body{background:#edf5f0;color:#16372b;font:17px/1.55 system-ui;margin:0;padding:clamp(16px,6vw,64px)}
main{max-width:31rem;margin:5vh auto;background:white;padding:clamp(18px,5vw,40px);border-radius:20px}
h1{font-size:1.65rem;line-height:1.2}a{color:#145a3e}small{overflow-wrap:anywhere}
.cta{display:block;background:#145a3e;color:white;padding:14px;border-radius:10px;text-align:center;font-weight:600}
a:focus-visible{outline:3px solid #af5300;outline-offset:4px}
</style></head><body><main><strong>Mana Ooru</strong>
<h1>Open the review environment</h1>
<p>Use the live app for public browsing. To try a private role, continue to the separate demo and use the review password supplied in Play Console.</p>
<p>Use fictional details only. Changes reset when the demo restarts. The first visit may take a few minutes.</p>
<a class="cta" rel="noreferrer" href="https://mana-ooru-play-review.onrender.com/review">Continue to the demo</a>
<small>mana-ooru-play-review.onrender.com</small>
<p><a href="/?source=android-link">Return to Mana Ooru</a></p></main></body></html>""",
        headers={"X-Robots-Tag": "noindex, nofollow", "Cache-Control": "no-store",
                 "Referrer-Policy": "no-referrer"})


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
app.add_middleware(BodyMeter, record=monitor.record_transfer)
app.add_middleware(ApiTiming)
app.add_middleware(CrawlerReads)  # outermost: sees the address as asked, with the town in it
