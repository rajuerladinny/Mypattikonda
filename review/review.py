"""Disposable review instance. No production database or delivery integrations."""
import os, secrets, sys, socket, asyncio, httpx
import uvicorn
from sqlalchemy import select
from starlette.requests import Request
from starlette.responses import HTMLResponse, RedirectResponse, PlainTextResponse

if os.environ["DATABASE_URL"] != "postgresql+psycopg://app@/postgres?host=/tmp/review-socket":
    raise RuntimeError("Review requires the private local database")
def local_only(event, args):
    if event == "socket.connect" and args[0].family != socket.AF_UNIX:
        raise PermissionError("Outbound delivery disabled in review")
sys.addaudithook(local_only)

from app.main import app
from app.db import SessionLocal
from app.models import AdminUser, Place, Society, Doctor, SocietyMember
from app.auth import hash_password
from app.security import new_key, key_hash, seal, lookup_hash
from app import locations
from app.seed import seed, dev_sample

password = os.environ.pop("REVIEW_PASSWORD")
os.environ.pop("ADMIN_PASSWORD", None)
if len(password) < 24:
    raise RuntimeError("Set a strong review password")
member = new_key()
session = secrets.token_urlsafe(32)
owner, clinic, society = new_key(), new_key(), new_key()
with SessionLocal() as db:
    seed(db)
    dev_sample(db)
    with locations.using(locations.DEFAULT_SLUG):
        db.add(AdminUser(email="reviewer@example.com", name="Review Editor", role="admin",
                         password_hash=hash_password(password)))
        shop = db.scalar(select(Place).where(Place.slug=="demo-kirana", Place.is_fictional.is_(True)))
        shop.owner_key_hash = key_hash(owner)
        shop.stock_pilot = True
        doctor = db.scalar(select(Doctor).where(Doctor.is_fictional.is_(True)))
        doctor.token_hash = key_hash(clinic)
        building = Society(name="Sample Gardens", contact_name="Review Contact",
                       phone_sealed=seal("0000000000"), status="approved", key_hash=key_hash(society),
                       members_enabled=True)
        db.add(building)
        db.flush()
        db.add(SocietyMember(society_id=building.id, name="Sample Resident",
                             phone_sealed=seal("0000000001"), phone_hash=lookup_hash("0000000001"),
                             key_hash=key_hash(member), status="approved"))
        db.commit()

head = """<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1">
<title>Mana Ooru · App review</title><style>body{font:17px/1.6 system-ui;background:#eff6f4;color:#123839;margin:6vh auto;padding:20px;max-width:540px}main{background:white;border-radius:20px;padding:26px}a,button{display:block;background:#075754;color:white;text-decoration:none;margin:12px 0;padding:12px 16px;border:0;border-radius:10px;font:inherit}input{display:block;box-sizing:border-box;font:inherit;padding:10px;width:100%}small{color:#276561;font-weight:bold}</style><main><small>MANA OORU / APP REVIEW</small>"""
login = head + """<h1>Reviewer sign-in</h1><p>Private test environment. Use fictional data only.</p>
<form method=post action="/review"><label>Review password<input required type=password name=password autocomplete=current-password maxlength=128></label><button>Continue</button></form></main>"""
menu = head + f"""<h1>Choose a role</h1><p>Use fictional details only. Changes reset on restart. Do not contact real people or open external services.</p>
<a href="/?lang=en">Resident</a><a href="/owner#{owner}">Shop owner</a><a href="/clinic-token#{clinic}">Clinic staff</a><a href="/society#{society}">Association</a><a href="/society/space#{member}">Association member</a><a href="/admin">Editor</a>
<p>Editor email: reviewer@example.com<br>Use the same review password. Return to /review to switch roles.</p><form method=post action="/review/logout"><button>End session</button></form></main>"""

async def review(scope, receive, send):
    if scope["type"] == "lifespan":
        return await app(scope, receive, send)
    if scope["type"] != "http":
        return await send({"type":"websocket.close","code":1008})
    req = Request(scope, receive)
    path = scope["path"]
    async def protected(message):
        if message["type"] == "http.response.start":
            message["headers"] = [(k,v) for k,v in message.get("headers",[]) if k.lower()!=b"cache-control"] + [
                (b"x-robots-tag",b"noindex, nofollow"),(b"cache-control",b"no-store"),
                (b"content-security-policy",b"connect-src 'self'; form-action 'self'; frame-ancestors 'none'"),
                (b"referrer-policy", b"no-referrer")]
        await send(message)
    if path == "/review-health":
        response = PlainTextResponse("ready")
    elif path == "/review" and req.method == "POST":
        data = await req.form()
        if secrets.compare_digest(str(data.get("password","")).encode(),password.encode()):
            response = RedirectResponse("/review",303)
            response.set_cookie("__Host-review",session,secure=True,httponly=True,samesite="lax",max_age=28800)
        else:
            response = HTMLResponse(login+"<p>Incorrect password.</p>",403)
    elif path == "/review/logout" and req.method == "POST":
        response = RedirectResponse("/review",303)
        response.delete_cookie("__Host-review",secure=True)
    elif not secrets.compare_digest(req.cookies.get("__Host-review","").encode(),session.encode()):
        response = HTMLResponse(login) if path in ("/","/review","/admin") else PlainTextResponse("Sign in at /review",401)
    elif path == "/review":
        response = HTMLResponse(menu)
    elif "service-worker" in req.headers:
        response = PlainTextResponse("Offline caching disabled in review",404)
    else:
        return await app(scope,receive,protected)
    await response(scope,receive,protected)

async def smoke():
    transport = httpx.ASGITransport(app=review)
    async with httpx.AsyncClient(transport=transport,base_url=os.environ["SITE_URL"]) as client:
        def check(result, status, step):
            if result.status_code != status:
                raise RuntimeError(f"{step}: got {result.status_code}, expected {status}")
        check(await client.get("/api/owner/me"),401,"private gate")
        check(await client.post("/review",data={"password":"invalid"}),403,"reject invalid password")
        check(await client.post("/review",data={"password":password}),303,"review login")
        check(await client.get("/review"),200,"role menu")
        for route,header,key in [("owner/me","owner",owner),("clinic-token","clinic",clinic),
                                 ("society","society",society),("society/space","member",member)]:
            check(await client.get("/api/"+route,headers={"X-"+header+"-Key":key}),200,route)
        result = await client.post("/api/admin/login",json={"email":"reviewer@example.com","password":password})
        check(result,200,"editor")
        if not result.json().get("token"):
            raise RuntimeError("Editor token missing")
        check(await client.get("/?lang=en"),200,"resident")
        check(await client.post("/review/logout"),303,"logout")
        check(await client.get("/api/society"),401,"session ended")
        print("Review smoke passed: gate, six roles, logout")

asyncio.run(smoke())
uvicorn.run(review,host="0.0.0.0",port=int(os.environ["PORT"]),access_log=False)
