"""Read-only Android release checks. Use --live with the Play signing SHA-256."""
import argparse
import json
import os
import re
import subprocess
import sys
import urllib.request
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent
SITE = "https://mana-ooru.com"
URL = SITE + "/.well-known/assetlinks.json"
RELATION = "delegate_permission/common.handle_all_urls"
ANDROID = "{http://schemas.android.com/apk/res/android}"


def project():
    gradle = (ROOT / "build.gradle").read_text()
    package = re.search(r"applicationId\s+'([^']+)'", gradle)
    code = re.search(r"versionCode\s+(\d+)", gradle)
    if not package or not code:
        raise ValueError("Cannot read application ID or version code")
    manifest = ET.parse(ROOT / "src/main/AndroidManifest.xml")
    filters = manifest.findall(".//activity/intent-filter")
    if not any(f.get(ANDROID + "autoVerify") == "true" and
               any(d.get(ANDROID + "scheme") == "https" and d.get(ANDROID + "host") == SITE[8:]
                   for d in f.findall("data")) for f in filters):
        raise ValueError("Missing verified HTTPS intent filter")
    if int(code[1]) >= 6:
        # A wildcard here would capture clinic and private role URLs as well.
        routes = [f for f in filters if any(a.get(ANDROID + "name") == "android.intent.action.VIEW"
                                             for a in f.findall("action"))]
        expected = {ANDROID + "scheme": "https", ANDROID + "host": SITE[8:], ANDROID + "path": "/shops"}
        if len(routes) != 1 or [d.attrib for d in routes[0].findall("data")] != [expected]:
            raise ValueError("The Android directory accepts only the public /shops app link")
    strings = ET.parse(ROOT / "src/main/res/values/strings.xml")
    raw = strings.findtext(".//string[@name='asset_statements']", "")
    links = json.loads(raw.replace('\\"', '"'))
    if not any(RELATION in x["relation"] and x["target"] == {"namespace": "web", "site": SITE} for x in links):
        raise ValueError("Website is missing from app asset statements")
    return package[1], int(code[1])


def fingerprint(value):
    if not isinstance(value, str) or not re.fullmatch(r"(?:[0-9a-fA-F]{2}:){31}[0-9a-fA-F]{2}", value):
        raise ValueError("Expected a colon-separated SHA-256 Play signing fingerprint")
    return value.upper()


def verify(rows, package, expected):
    if not isinstance(rows, list):
        raise ValueError("Expected an array of Digital Asset Links")
    found = set()
    for row in rows:
        if not isinstance(row, dict) or not isinstance(row.get("target", {}), dict):
            raise ValueError("Invalid Digital Asset Links statement or target")
        target = row.get("target", {})
        if (target.get("namespace") == "android_app" and target.get("package_name") == package
                and isinstance(row.get("relation"), list) and RELATION in row["relation"]):
            certificates = target.get("sha256_cert_fingerprints")
            if not isinstance(certificates, list) or not certificates:
                raise ValueError("Expected a non-empty list of signing fingerprints")
            found.update(fingerprint(v) for v in certificates)
    if not found:
        raise ValueError(f"No live app link for {package}")
    if fingerprint(expected) not in found:
        raise ValueError("The Play signing certificate does not match the website")


def check_device(package, code):
    """Read Android 12+ verification state without resetting user preferences."""
    def shell(*args):
        result = subprocess.run(["adb", "shell", *args], capture_output=True, text=True, timeout=15)
        if result.returncode:
            raise ValueError("Check adb and connect one authorized Android 12+ device")
        return result.stdout

    installed = shell("dumpsys", "package", package)
    if not re.search(rf"(?m)^[ \t]*versionCode={code}\b", installed):
        raise ValueError(f"Install {package} versionCode {code} before testing links")
    links = shell("pm", "get-app-links", package)
    if not re.search(rf"(?m)^[ \t]*{re.escape(SITE[8:])}:[ \t]+verified[ \t]*$", links):
        raise ValueError("Android has not verified mana-ooru.com for the installed app")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--device", action="store_true", help="Check installed version and App Links via adb")
    cli.add_argument("--live", action="store_true")
    cli.add_argument("--previous-code", type=int)
    args = cli.parse_args()
    package, code = project()
    if args.previous_code is not None and code <= args.previous_code:
        raise ValueError("Increase versionCode before uploading a new build")
    print(f"Local app links OK for {package} (versionCode {code})")
    if args.device:
        check_device(package, code)
        print("Installed version and Android domain verification OK")
    if args.live:
        with urllib.request.urlopen(URL, timeout=15) as response:
            if response.url != URL or response.status != 200 or response.headers.get_content_type() != "application/json":
                raise ValueError("Expected a direct HTTP 200 JSON response at " + URL)
            verify(json.load(response), package, os.environ.get("PLAY_CERT_SHA256", ""))
        print("Website matches the supplied Play signing certificate")


if __name__ == "__main__":
    try:
        main()
    except (subprocess.TimeoutExpired, OSError, ValueError, KeyError, TypeError, AttributeError, ET.ParseError) as exc:
        sys.exit(f"Android release check failed: {exc}")
