import runpy
from pathlib import Path

import pytest

checks = runpy.run_path(str(Path(__file__).resolve().parents[2] / "android" / "check_release.py"))


def test_release_identity_and_certificate_rotation():
    package, code = checks["project"]()
    assert package == "com.mana_ooru.app" and code > 0
    verify = checks["verify"]
    cert = ":".join(["AA"] * 32)
    row = {"relation": [checks["RELATION"]], "target": {"namespace": "android_app", "package_name": package,
           "sha256_cert_fingerprints": [":".join(["BB"] * 32), cert]}}
    verify([row], package, cert.lower())
    for rows, name, expected in [([], package, cert), ([row], package+".debug", cert),
                                 ([row], package, cert.replace("A", "C")), ([row], package, ""),
                                 ([{**row, "relation": []}], package, cert)]:
        with pytest.raises(ValueError):
            verify(rows, name, expected)


@pytest.mark.parametrize("version,domain,ok", [
    (4, "mana-ooru.com: verified", True),
    (40, "mana-ooru.com: verified", False),
    (4, "other.mana-ooru.com: verified", False),
    (4, "mana-ooru.com: legacy_failure", False),
    (4, "mana-ooru.com: approved", False),
])
def test_device_release(monkeypatch, version, domain, ok):
    import subprocess

    def fake_adb(cmd, **kwargs):
        assert cmd[:2] == ["adb", "shell"] and cmd[-1] == "com.mana_ooru.app"
        output = {("dumpsys", "package"): f"  versionCode={version} minSdk=23",
                  ("pm", "get-app-links"): f"Domain verification state:\n    {domain}\n"}
        return subprocess.CompletedProcess(cmd, 0, output[tuple(cmd[2:4])])

    monkeypatch.setattr(subprocess, "run", fake_adb)
    if ok:
        checks["check_device"]("com.mana_ooru.app", 4)
    else:
        with pytest.raises(ValueError):
            checks["check_device"]("com.mana_ooru.app", 4)


def test_malformed_certificate_container_is_not_a_match():
    package, _ = checks["project"]()
    cert = ":".join(["AA"] * 32)
    for value in ({cert: True}, None, cert, []):
        row = {"relation": [checks["RELATION"]], "target": {"namespace": "android_app",
               "package_name": package, "sha256_cert_fingerprints": value}}
        with pytest.raises(ValueError, match="list of signing fingerprints"):
            checks["verify"]([row], package, cert)


def test_directory_rejects_site_wide_filter(tmp_path, monkeypatch):
    import shutil
    original = checks["project"].__globals__["ROOT"]
    shutil.copyfile(original / "build.gradle", tmp_path / "build.gradle")
    target = tmp_path / "src/main/AndroidManifest.xml"
    target.parent.mkdir(parents=True)
    source = (original / "src/main/AndroidManifest.xml").read_text()
    target.write_text(source.replace('android:path="/shops"', 'android:pathPrefix="/"'))
    monkeypatch.setitem(checks["project"].__globals__, "ROOT", tmp_path)
    with pytest.raises(ValueError, match="public /shops"):
        checks["project"]()


def test_store_does_not_send_legacy_screenshots(tmp_path, monkeypatch):
    api = runpy.run_path(str(Path(__file__).resolve().parents[2] / "android" / "play_upload.py"))
    send = api["send_store"]
    calls = []
    monkeypatch.setitem(send.__globals__, "STORE", tmp_path)
    monkeypatch.setitem(send.__globals__, "call", lambda *args: calls.append(args))
    for lang in api["LANGS"]:
        folder = tmp_path / lang
        folder.mkdir()
        for key in api["LIMITS"]:
            (folder / f"{key}.txt").write_text("Sample")
        (folder / "old.jpg").write_bytes(b"legacy")
    with pytest.raises(api["PlayError"], match="native directory"):
        send("edit", "test")
    assert not calls
    for lang in api["LANGS"]:
        native = tmp_path / lang / "directory-v6"
        native.mkdir()
        for i in (1, 2):
            (native / f"{i}.jpg").write_bytes(b"native")
    (tmp_path / "graphics").mkdir()
    for name in ("icon-512.png", "feature-1024x500.png"):
        (tmp_path / "graphics" / name).touch()
    send("edit", "test")
    photos = [c[3] for c in calls if c[0] == "POST" and "phoneScreenshots" in c[1]]
    assert photos == [b"native"] * 6
