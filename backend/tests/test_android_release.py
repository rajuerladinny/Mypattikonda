import runpy
from pathlib import Path

import pytest

checks = runpy.run_path(str(Path(__file__).resolve().parents[2] / "android" / "check_release.py"))


def test_release_identity_and_certificate_rotation():
    package, code = checks["project"]()
    assert package == "com.manaooru.app" and code > 0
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
