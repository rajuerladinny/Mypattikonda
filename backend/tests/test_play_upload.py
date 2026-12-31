"""android/play_upload.py and android/play_setup.sh, against stand-ins for Google: nothing leaves this machine."""
import importlib.util
import base64
import os
import shutil
import subprocess
from pathlib import Path

import pytest

ANDROID = Path(__file__).resolve().parents[2] / "android"
spec = importlib.util.spec_from_file_location("play_upload", ANDROID / "play_upload.py")
play = importlib.util.module_from_spec(spec)
spec.loader.exec_module(play)


class Google:
    def __init__(self, draft_app=False, turned_down=False):
        self.calls, self.draft_app, self.status, self.turned_down = [], draft_app, None, turned_down

    def __call__(self, method, url, token=None, body=None, kind=None):
        self.calls.append((method, url.replace(play.HOST, "")))
        if url.endswith("/edits"):
            return {"id": "E1"}
        if url.endswith("/bundles"):
            return {"bundles": [{"versionCode": 5}, {"versionCode": 6}]}
        if "/bundles" in url:
            return {"versionCode": 7}
        if "/tracks/" in url and method == "GET":
            return {"releases": self.releases}
        if "/tracks/" in url:
            self.releases = body["releases"]
            self.status = body["releases"][0]["status"]
        if url.endswith(":commit") and self.draft_app and self.status == "completed":
            raise play.PlayError("400: Only releases with status draft may be created on draft app.")
        if url.endswith(":commit") and self.turned_down:
            raise play.PlayError("400: Changes cannot be sent for review automatically. Please set the query parameter changesNotSentForReview to true.")
        if "generatedApks" in url:
            return {"generatedApks": [{"certificateSha256Hash": "ab" * 32}, {"certificateSha256Hash": "AB" * 32}]}
        return {}


@pytest.fixture
def bundle(tmp_path):
    f = tmp_path / "x.aab"
    f.write_bytes(b"app")
    return f


@pytest.mark.parametrize("replacement", ["", "https://example.org/", "http://nta.ac.in/", "https://nta.ac.in/\nhttps://nta.ac.in/"])
def test_store_rejects_changed_missing_or_duplicate_source(replacement):
    original = play.words("kn-IN", "full")
    with pytest.raises(play.PlayError, match="kn-IN/full.txt"):
        play.check_sources("kn-IN", original.replace("https://nta.ac.in/", replacement))


def test_store_files_fit_plays_limits():
    play.check_store()


@pytest.mark.parametrize("draft_app, status", [(False, "completed"), (True, "draft")])
def test_a_version_goes_to_a_test_track(monkeypatch, bundle, draft_app, status, capsys):
    google = Google(draft_app)
    monkeypatch.setattr(play, "call", google)
    assert play.send("t", bundle, "closed") == 7
    assert google.status == status and google.calls[-1][1].endswith("E1:commit")
    assert any(u.endswith("/tracks/alpha") for _, u in google.calls) and not any("production" in u for _, u in google.calls)
    assert ("DRAFT" in capsys.readouterr().out) == draft_app


@pytest.mark.parametrize("store", [False, True])
def test_after_a_rejection_changes_are_saved_for_the_owner_to_send(monkeypatch, bundle, store, capsys):
    google = Google(turned_down=True)
    monkeypatch.setattr(play, "call", google)
    play.send("t", store=True) if store else play.send("t", bundle, "internal")
    assert google.calls[-1][1].endswith("E1:commit?changesNotSentForReview=true")
    assert "SAVED, NOT SENT" in capsys.readouterr().out


def test_a_saved_version_moves_to_the_closed_test_without_an_upload(monkeypatch, capsys):
    google = Google(turned_down=True)
    monkeypatch.setattr(play, "call", google)
    play.move("t", 6, "closed")
    assert [r["versionCodes"] for r in google.releases] == [["6"]]
    assert not any("/upload" in u or "production" in u for _, u in google.calls)
    out = capsys.readouterr().out
    assert "SAVED, NOT SENT" in out and "version 6 (completed)" in out
    with pytest.raises(play.PlayError, match="Version 9 is not in Play Console"):
        play.move("t", 9, "closed")


def test_another_refusal_is_not_hidden(monkeypatch, bundle):
    def no(method, url, *a, **k):
        if url.endswith(":commit"):
            raise play.PlayError("403: no permission")
        return {"id": "E1", "versionCode": 7}

    monkeypatch.setattr(play, "call", no)
    with pytest.raises(play.PlayError, match="no permission"):
        play.send("t", bundle, "internal")


def test_store_page_and_signing_certificate(monkeypatch):
    google = Google()
    monkeypatch.setattr(play, "call", google)
    play.send("t", store=True)
    assert sum(m == "PUT" and "/listings/" in u for m, u in google.calls) == 3
    assert sum("phoneScreenshots?" in u for _, u in google.calls) == 14
    assert play.signing_key("t", 7) == [":".join(["AB"] * 32)]


def test_nobody_can_go_public_from_here(monkeypatch):
    monkeypatch.setattr("sys.argv", ["play_upload.py", "--bundle", "x", "--track", "production"])
    with pytest.raises(SystemExit):
        play.main()


@pytest.mark.skipif(not shutil.which("keytool"), reason="needs Java")
def test_setup_makes_a_working_key_once_and_prints_no_secret(tmp_path):
    fake = tmp_path / "bin"
    fake.mkdir()
    (fake / "gcloud").write_text(f"""#!/bin/bash
echo "$*" >> {tmp_path}/gcloud.log
case "$*" in *projectNumber*) echo 12345;; *describe*) exit 1;; esac
""")
    (fake / "cloudshell").write_text("#!/bin/bash\ntrue\n")
    for f in fake.iterdir():
        f.chmod(0o755)
    env = {**os.environ, "PATH": f"{fake}:{os.environ['PATH']}", "MANA_DIR": str(tmp_path / "m"), "WAIT": "0"}
    run = lambda: subprocess.run(["bash", str(ANDROID / "play_setup.sh")], env=env, capture_output=True, text=True, check=True).stdout  # noqa: E731
    out = run()
    password = (tmp_path / "m/password.txt").read_text()
    made = (tmp_path / "m/mana-ooru-github-secrets.txt").read_text()
    lines = made.splitlines()
    key = tmp_path / "again.keystore"
    key.write_bytes(base64.b64decode(lines[lines.index("Value (one long line):") + 1]))
    listed = subprocess.run(["keytool", "-list", "-keystore", str(key), "-storepass", password, "-alias", "mana-ooru"], capture_output=True, text=True)
    assert listed.returncode == 0, listed.stdout
    assert password not in out and password in lines
    access = next(x for x in lines if x.startswith("projects/12345/"))
    assert access.split(" ")[1].startswith("play-upload@mana-ooru-play-") and access.split(" ")[1] in out
    log = (tmp_path / "gcloud.log").read_text()
    assert "repository_id == '1469806647' && assertion.ref == 'refs/heads/main'" in log
    run()  # a second run keeps the same key
    assert (tmp_path / "m/password.txt").read_text() == password and (tmp_path / "m/mana-ooru-github-secrets.txt").read_text() == made
