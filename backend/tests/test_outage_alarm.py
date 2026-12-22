"""The outage alarm's own steps, run as GitHub runs them, against a pretend site."""
import json
import os
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest
import yaml

STEPS = yaml.safe_load((Path(__file__).parents[2] / ".github/workflows/uptime.yml").read_text())["jobs"]["check"]["steps"]


def step(name):
    return next(s for s in STEPS if s["name"].startswith(name))


@pytest.fixture
def site():
    answers = {"/api/health": (200, {"ok": True}), "/api/health/status": (200, {})}

    class Site(BaseHTTPRequestHandler):
        def do_GET(self):
            code, body = answers[self.path]
            self.send_response(code)
            self.end_headers()
            self.wfile.write(json.dumps(body).encode())

        def log_message(self, *args):
            pass

    server = HTTPServer(("127.0.0.1", 0), Site)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}", answers
    server.shutdown()
    server.server_close()


def run(name, url):
    script = "sleep() { :; }\n" + step(name)["run"]  # the waits between tries are not what is tested
    done = subprocess.run(["bash", "-e", "-c", script], capture_output=True, text=True, timeout=60,
                          env={"PATH": os.environ["PATH"], "SITE": url, "NO_PROXY": "127.0.0.1"})
    return done.returncode, done.stdout + done.stderr


def test_the_site_check_fails_in_an_outage_and_passes_after_it(site):
    url, answers = site
    assert run("Site and database", url)[0] == 0
    answers["/api/health"] = (503, {"ok": False})
    code, said = run("Site and database", url)
    assert code == 1 and "is down" in said and said.count("try ") == 5
    answers["/api/health"] = (200, {"ok": True})
    assert run("Site and database", url)[0] == 0


def test_only_our_own_warnings_raise_the_alarm(site):
    url, answers = site
    answers["/api/health/status"] = (200, {"runtime_alerts": [], "late_sources": ["news"]})
    assert run("Check runtime", url)[0] == 0
    answers["/api/health/status"] = (200, {"runtime_alerts": ["jobs"]})
    assert run("Check runtime", url)[0] == 1


def test_a_quiet_source_is_noted_in_the_morning(site):
    url, answers = site
    answers["/api/health/status"] = (200, {"backup_ok": True, "size_ok": True, "late_sources": ["news", "maps"]})
    said = run("Backup, database", url)[1].split("https://www.")[0]  # what follows looks at the real address
    assert "::warning::Nothing new for too long from: news, maps." in said and "::error::" not in said


def test_the_alarm_test_fails_on_purpose_and_only_when_asked(site):
    code, said = run("Test of the alarm", site[0])
    assert code == 1 and "only a test" in said
    assert STEPS[0]["name"].startswith("Test of the alarm") and "inputs.test_alarm" in STEPS[0]["if"]
    assert "!inputs.test_alarm" in step("Backup, database")["if"]  # so a test never mixes in a real warning
