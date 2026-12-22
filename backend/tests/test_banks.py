"""Banks in Pattikonda with IFSC codes."""

from app.bank_data import BRANCHES
from app.models import BankBranch
from tests.sitemaps import whole_sitemap


def _load(db):
    for b in BRANCHES:
        db.add(BankBranch(**b))
    db.commit()


def test_bank_data_codes_are_well_formed():
    from app.routers.banks import IFSC_RE
    assert len({b["ifsc"] for b in BRANCHES}) == len(BRANCHES)
    for b in BRANCHES:
        assert IFSC_RE.match(b["ifsc"]), b["ifsc"]
        assert not b.get("micr") or (len(b["micr"]) == 9 and b["micr"].isdigit())
    # Codes we couldn't tie to an address start hidden.
    assert all(b["status"] == "draft" for b in BRANCHES if b["ifsc"].startswith("UBIN0CG"))


def test_public_list_and_branch_page(client, db):
    _load(db)
    d = client.get("/api/banks").json()
    assert d["in_town"] == 4 and d["banks_in_town"] == 4
    assert [b["ifsc"] for b in d["branches"]][:4] == ["SBIN0000981", "UBIN0819492", "HDFC0008786", "APBL0013017"]
    assert "UBIN0CG5703" not in {b["ifsc"] for b in d["branches"]}  # draft
    assert d["branches"][-1]["area"] != "Pattikonda"  # nearby ones last
    sbi = client.get("/api/banks/sbin0000981").json()
    assert sbi["micr"] == "518002582" and sbi["bank_te"].startswith("స్టేట్")
    assert client.get("/api/banks/UBIN0CG5703").status_code == 404
    assert client.get("/api/sections").json()["banks"] == 7
    from app import seo
    from app.db import SessionLocal
    with SessionLocal() as s:
        page = seo.build("/banks/SBIN0000981", s, "en")
    assert page.found and "SBIN0000981" in page.title and "518002582" in page.description
    assert "/banks/HDFC0008786" in whole_sitemap(client)


def test_editors_add_check_and_publish(client, editor):
    bad = client.post("/api/admin/banks", headers=editor, json={"ifsc": "SBI123", "bank": "State Bank of India", "branch": "X"})
    assert bad.status_code == 422 and "11 characters" in bad.text
    assert client.post("/api/admin/banks", json={"ifsc": "CNRB0001234", "bank": "Canara Bank", "branch": "Pattikonda"}).status_code == 401
    r = client.post("/api/admin/banks", headers=editor, json={"ifsc": "cnrb0001234", "bank": "Canara Bank", "branch": "Pattikonda",
                                                              "micr": "518015000", "has_atm": True})
    assert r.status_code == 201 and r.json()["ifsc"] == "CNRB0001234" and r.json()["status"] == "draft"
    assert client.post("/api/admin/banks", headers=editor, json={"ifsc": "CNRB0001234", "bank": "Canara", "branch": "Other"}).status_code == 409
    assert client.get("/api/banks").json()["branches"] == []
    client.post(f"/api/admin/banks/{r.json()['id']}/status/published", headers=editor)
    assert client.get("/api/banks").json()["branches"][0]["has_atm"] is True


def test_bot_answers_ifsc(db):
    from app.whatsapp import reply_for
    _load(db)
    assert "SBIN0000981" in reply_for(db, "sbi ifsc")
    assert "HDFC0008786" not in reply_for(db, "sbi ifsc")
    assert "HDFC0008786" in reply_for(db, "ifsc code")  # no bank named: list them all
    assert "/banks" in reply_for(db, "బ్యాంక్")
