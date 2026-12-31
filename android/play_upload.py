"""Send a signed bundle, or the store page's words and pictures, to Google Play. Runs in .github/workflows/android-release.yml.

Everything goes in one "edit", which Play applies as a whole or not at all. Only the two test tracks are possible here:
going public is a button the owner presses in Play Console.
"""
import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
STORE = ROOT / "store"
PACKAGE = "com.mana_ooru.app"
HOST = "https://androidpublisher.googleapis.com"
APP = f"/androidpublisher/v3/applications/{PACKAGE}"
TRACKS = {"internal": "internal", "closed": "alpha"}
LANGS = ("en-IN", "te-IN", "kn-IN")
LIMITS = {"title": 30, "short": 80, "full": 4000, "whatsnew": 500}


class PlayError(Exception):
    pass


def call(method, url, token=None, body=None, kind="application/json"):
    data = body if body is None or isinstance(body, bytes) else json.dumps(body).encode()
    head = {"Accept": "application/json"}
    if data is not None:
        head["Content-Type"] = kind
    elif method == "POST":
        data = b""
    if token:
        head["Authorization"] = f"Bearer {token}"
    try:
        with urllib.request.urlopen(urllib.request.Request(url, data, head, method=method), timeout=300) as r:
            raw = r.read()
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors="replace")
        try:
            raw = json.loads(raw)["error"]["message"]
        except (ValueError, KeyError, TypeError):
            raw = raw[:300]
        raise PlayError(f"{e.code} from {urllib.parse.urlsplit(url).netloc}: {raw}") from None
    return json.loads(raw) if raw else {}


def sign_in():
    """GitHub vouches for this run, Google swaps that for a pass that lasts minutes. No Google key is stored."""
    provider, _, mail = os.environ.get("PLAY_ACCESS", "").strip().partition(" ")
    if not provider.startswith("projects/") or "@" not in mail:
        raise PlayError("Add the PLAY_ACCESS secret first (docs/PLAY_SETUP.md)")
    audience = f"//iam.googleapis.com/{provider}"
    ask = os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"] + "&audience=" + urllib.parse.quote("https:" + audience, safe="")
    github = call("GET", ask, os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"])["value"]
    google = call("POST", "https://sts.googleapis.com/v1/token", body={
        "grantType": "urn:ietf:params:oauth:grant-type:token-exchange", "audience": audience,
        "scope": "https://www.googleapis.com/auth/cloud-platform",
        "requestedTokenType": "urn:ietf:params:oauth:token-type:access_token",
        "subjectTokenType": "urn:ietf:params:oauth:token-type:jwt", "subjectToken": github})["access_token"]
    token = call("POST", f"https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/{mail}:generateAccessToken", google,
                 {"scope": ["https://www.googleapis.com/auth/androidpublisher"], "lifetime": "1800s"})["accessToken"]
    print(f"::add-mask::{token}")
    return token


def words(lang, name):
    text = (STORE / lang / f"{name}.txt").read_text(encoding="utf-8").strip()
    if not text or len(text) > LIMITS[name]:
        raise PlayError(f"store/{lang}/{name}.txt has {len(text)} characters; Play allows 1 to {LIMITS[name]}")
    return text


def pictures(lang):
    shots = sorted((STORE / lang).glob("*.jpg"))
    if not 2 <= len(shots) <= 8:
        raise PlayError(f"store/{lang} has {len(shots)} screenshots; Play wants 2 to 8")
    return {"phoneScreenshots": shots, "icon": [STORE / "graphics/icon-512.png"], "featureGraphic": [STORE / "graphics/feature-1024x500.png"]}


# Recheck destinations on a phone before updating this list. This offline check only catches drift.
REVIEWED_SOURCES = (
    "https://sspensions.ap.gov.in/ssp/home/about",
    "https://scholarships.gov.in/Students",
    "https://www.pmuy.gov.in/",
    "https://nrega.dord.gov.in/",
    "https://www.mha.gov.in/emergency-response-support-system-erss/",
    "https://nta.ac.in/",
    "https://www.indianrail.gov.in/enquiry/StaticPages/StaticEnquiry.jsp?StaticPage=index.html",
    "https://www.data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi",
)


def check_sources(lang, description):
    links = re.findall(r"https?://\S+", description, re.IGNORECASE)
    if sorted(links) != sorted(REVIEWED_SOURCES):
        raise PlayError(f"store/{lang}/full.txt must list each reviewed official link exactly once")


def check_store():
    for lang in LANGS:
        for name in LIMITS:
            value = words(lang, name)
            if name == "full":
                check_sources(lang, value)
        for files in pictures(lang).values():
            for f in files:
                if not f.is_file():
                    raise PlayError(f"Missing {f.relative_to(ROOT)}")


def send_store(edit, token):
    for lang in LANGS:
        call("PUT", f"{HOST}{edit}/listings/{lang}", token, {
            "language": lang, "title": words(lang, "title"), "shortDescription": words(lang, "short"), "fullDescription": words(lang, "full")})
        for kind, files in pictures(lang).items():
            call("DELETE", f"{HOST}{edit}/listings/{lang}/{kind}", token)
            for f in files:
                call("POST", f"{HOST}/upload{edit}/listings/{lang}/{kind}?uploadType=media", token, f.read_bytes(),
                     "image/png" if f.suffix == ".png" else "image/jpeg")
        print(f"Store page ready: {lang}")


def set_track(edit, token, track, code, status):
    call("PUT", f"{HOST}{edit}/tracks/{track}", token, {"track": track, "releases": [{
        "versionCodes": [str(code)], "status": status, "releaseNotes": [{"language": x, "text": words(x, "whatsnew")} for x in LANGS]}]})


def commit(edit, token):
    """Saves the edit. After Google turns a version down it no longer takes changes for review by itself: they wait in Play
    Console until the owner sends them, which is also the moment to check the forms."""
    try:
        call("POST", f"{HOST}{edit}:commit", token)
    except PlayError as e:
        if "changesNotSentForReview" not in str(e):
            raise
        call("POST", f"{HOST}{edit}:commit?changesNotSentForReview=true", token)
        print("SAVED, NOT SENT: Google wants a person to send these changes for review, in Play Console, Publishing overview.")


def send(token, bundle=None, track=None, store=False):
    edit = f"{APP}/edits/" + call("POST", f"{HOST}{APP}/edits", token, {})["id"]
    if store:
        send_store(edit, token)
    if not bundle:
        commit(edit, token)
        print("Store page sent.")
        return None
    code = call("POST", f"{HOST}/upload{edit}/bundles?uploadType=media", token, bundle.read_bytes(), "application/octet-stream")["versionCode"]
    for status in ("completed", "draft"):
        try:
            set_track(edit, token, TRACKS[track], code, status)
            commit(edit, token)
            break
        except PlayError as e:  # until the app has been through Google's review once, only drafts can come from here
            if status == "draft" or "draft app" not in str(e).lower():
                raise
    if status == "draft":
        print(f"Version {code} is in Play Console as a DRAFT on the {track} test. A person has to press Start rollout there.")
    else:
        print(f"Version {code} sent to the {track} test.")
    return code


def move(token, code, track):
    """Puts a version Play already has on a test track, in place of the one there. The same version can't be uploaded twice."""
    edit = f"{APP}/edits/" + call("POST", f"{HOST}{APP}/edits", token, {})["id"]
    have = [b["versionCode"] for b in call("GET", f"{HOST}{edit}/bundles", token).get("bundles", [])]
    if code not in have:
        raise PlayError(f"Version {code} is not in Play Console; it has {have or 'none'}")
    set_track(edit, token, TRACKS[track], code, "completed")
    now = call("GET", f"{HOST}{edit}/tracks/{TRACKS[track]}", token).get("releases", [])
    commit(edit, token)
    print(f"Closed test now holds: {', '.join('version ' + '+'.join(r.get('versionCodes', [])) + ' (' + r['status'] + ')' for r in now)}")


def signing_key(token, code):
    """The SHA-256 of the key Google signs the app with: public, and what ANDROID_CERT_SHA256 on the server must hold."""
    found = call("GET", f"{HOST}{APP}/generatedApks/{code}", token).get("generatedApks", [])
    plain = {re.sub("[^0-9A-F]", "", x.get("certificateSha256Hash", "").upper()) for x in found}
    return sorted(":".join(re.findall("..", x)) for x in plain if len(x) == 64)


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument("--bundle", type=Path)
    a.add_argument("--track", choices=sorted(TRACKS))
    a.add_argument("--store", action="store_true", help="send the words and pictures in store/")
    a.add_argument("--move", type=int, metavar="VERSION", help="put a version Play already has on the closed test")
    a.add_argument("--signing-key", type=int, metavar="VERSION", help="only print Google's signing certificate for this version")
    a.add_argument("--check", action="store_true", help="only check the files in store/, without signing in")
    o = a.parse_args()
    if bool(o.bundle) != bool(o.track):
        a.error("--bundle and --track go together")
    try:
        check_store()
        if o.check:
            print("Store words and pictures fit Play's limits.")
        elif o.signing_key:
            print("Google's signing certificate (SHA-256):", *signing_key(sign_in(), o.signing_key) or ["none yet"])
        elif o.move:
            move(sign_in(), o.move, "closed")
        elif o.bundle or o.store:
            send(sign_in(), o.bundle, o.track, o.store)
        else:
            a.error("nothing to do")
    except PlayError as e:
        sys.exit(f"Play: {e}")


if __name__ == "__main__":
    main()
