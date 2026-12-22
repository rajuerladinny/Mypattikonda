"""Town launch kit: Adoni's sourced banks and facts, bulk import for editors, readiness links."""

ADONI = {"X-Location": "adoni"}

SHOPS = """Name EN,name_te,category,area,phone,opening_hours,latitude,longitude,extra
Sri Venkateswara Medicals,శ్రీ వెంకటేశ్వర మెడికల్స్,pharmacies,,08512 252000,Mon-Sat 09:00-21:00,15.63,77.28,x
Sri Venkateswara Medicals,,pharmacies,,,,,,
Bad Category Shop,,no-such-category,,,,,,
,,pharmacies,,,,,,
Half Located,,pharmacies,,,,15.6,,
Wrong Phone,,pharmacies,,call me,,,,
Bad Hours,,pharmacies,,,whenever,,,
"""


def test_adoni_banks_and_facts_from_rbi(client):
    d = client.get("/api/banks", headers=ADONI).json()
    ifsc = {b["ifsc"] for b in d["branches"]}
    assert {"SBIN0000801", "HDFC0001933", "CNRB0000601", "ICIC0000687"} <= ifsc
    # Doubtful codes stay hidden: addresses outside Adoni, APGB codes listed under Union Bank.
    assert not ifsc & {"BARB0VJADON", "UTIB0SPUCB1", "UBIN0CG5685", "SBIN0061434"}
    assert d["in_town"] >= 25 and all(b["area"] == "Adoni" for b in d["branches"])
    facts = {f["key"]: f for f in client.get("/api/directory", headers=ADONI).json()["facts"]}
    assert facts["pin"]["value"] == "518301" and facts["std"]["value"] == "08512" and "RBI" in facts["pin"]["source"]
    # Pattikonda's banks are untouched.
    assert "SBIN0000801" not in {b["ifsc"] for b in client.get("/api/banks").json()["branches"]}


def test_bulk_import_of_shops_checks_first_then_adds_drafts(client, editor):
    hdr = {**editor, **ADONI}
    check = client.post("/api/admin/import/places", headers=hdr, json={"csv": SHOPS}).json()
    assert check["dry_run"] is True and [a["slug"] for a in check["added"]] == ["sri-venkateswara-medicals", "sri-venkateswara-medicals-2"]
    problems = {p["line"]: p["problem"] for p in check["problems"]}
    assert "unknown category" in problems[4] and "name_en is empty" in problems[5]
    assert "latitude and longitude" in problems[6] and "phone" in problems[7] and 8 in problems
    assert client.get("/api/admin/places/sri-venkateswara-medicals", headers=hdr).status_code == 404  # nothing saved by the check
    done = client.post("/api/admin/import/places", headers=hdr, json={"csv": SHOPS, "dry_run": False}).json()
    assert len(done["added"]) == 2
    # Drafts: not public until an editor checks and publishes them; and only in Adoni.
    assert [p for p in client.get("/api/places?limit=50", headers=ADONI).json()["items"] if p["category"]["group"] != "visit"] == []
    admin = client.get("/api/admin/places/sri-venkateswara-medicals", headers=hdr).json()
    assert admin["status"] == "draft" and admin["public"]["opening_hours_spec"]
    assert client.get("/api/admin/places/sri-venkateswara-medicals", headers=editor).status_code == 404


def test_bulk_import_of_numbers(client, editor):
    hdr = {**editor, **ADONI}
    sheet = "label_en,label_te,number,scope,is_emergency\nAdoni police station,ఆదోని పోలీస్ స్టేషన్,08512 252100,local,yes\nDuplicate,,08512-252100,local,no\nOdd scope,,100,city,no\n"
    r = client.post("/api/admin/import/numbers", headers=hdr, json={"csv": sheet, "dry_run": False}).json()
    assert [a["name"] for a in r["added"]] == ["Adoni police station"]
    assert {p["line"]: p["problem"] for p in r["problems"]} == {3: "already listed", 4: "unknown scope 'city' (use local, state or national)"}
    assert client.post("/api/admin/import/numbers", headers=hdr, json={"csv": "label,phone\nx,1\n"}).status_code == 422
    assert client.post("/api/admin/import/numbers", json={"csv": sheet}).status_code == 401


def test_readiness_items_link_to_their_tab(client, editor):
    adoni = next(t for t in client.get("/api/admin/locations", headers=editor).json() if t["slug"] == "adoni")
    by = {c["key"]: c for c in adoni["readiness"]}
    assert by["pin"]["ok"] is True and by["numbers"]["tab"] == "Numbers" and by["places"]["tab"] == "Listings"


def test_kannada_alerts_for_kannada_phones(db, monkeypatch):
    from app import locations, morning, push

    got = []
    monkeypatch.setattr(push, "_deliver", lambda sub, vapid, subject, payload, ttl=0: got.append(payload["title"]) or "sent")
    with locations.using("bengaluru"):
        for lang, end in (("kn", "a"), ("te", "b"), ("en", "c")):
            db.add(push.PushSubscription(endpoint=f"https://fcm.googleapis.com/{end}", p256dh="k", auth="a", topics=["notices"], lang=lang))
        db.commit()
        # A Bengaluru notice: its local field holds Kannada.
        push.send_topic(db, "notices", {"en": "Water cut", "te": "ನೀರು ಸರಬರಾಜು ಸ್ಥಗಿತ"}, {"en": "10-2"})
        # Telugu text never reaches a Kannada phone.
        push.send_topic(db, "notices", {"en": "Power cut", "te": "కరెంట్ కోత"}, {"en": "x"})
        title, _ = morning.build(db)
    assert got == ["ನೀರು ಸರಬರಾಜು ಸ್ಥಗಿತ", "ನೀರು ಸರಬರಾಜು ಸ್ಥಗಿತ", "Water cut", "Power cut", "Power cut", "Power cut"]
    assert push.text_for(title, "kn") == "☀️ ಶುಭೋದಯ ಬೆಂಗಳೂರು"


def test_prices_and_upi_per_town_fall_back_to_shared(client, editor):
    prices = {"offer_week": 99, "sponsor_day": 149, "sponsor_week": 699, "featured_year": 499}
    client.put("/api/admin/site/payments", headers=editor, json={"upi_id": "shared@okaxis", "payee": "Mana Ooru", "price_rupees": 99})
    assert client.get("/api/site/prices", headers=ADONI).json()["upi_id"] == "shared@okaxis"  # shared until Adoni has its own
    blr = {**editor, "X-Location": "bengaluru"}
    client.put("/api/admin/site/payments?scope=town", headers=blr, json={"upi_id": "blr@okhdfc", "payee": "Mana Ooru Bengaluru", "price_rupees": 149})
    r = client.put("/api/admin/site/prices?scope=town", headers=blr, json={**prices, "featured_year": 1999})
    assert r.json()["featured_year"] == 1999 and r.json()["upi_id"] == "blr@okhdfc" and r.json()["town_own_prices"] is True
    pattikonda = client.get("/api/site/prices").json()
    assert pattikonda["featured_year"] == 499 and pattikonda["upi_id"] == "shared@okaxis" and pattikonda["town_own_prices"] is False
    # Back to the shared ones.
    client.delete("/api/admin/site/prices/town", headers=blr)
    client.delete("/api/admin/site/payments/town", headers=blr)
    back = client.get("/api/site/prices", headers={"X-Location": "bengaluru"}).json()
    assert back["featured_year"] == 499 and back["upi_id"] == "shared@okaxis"
    assert client.put("/api/admin/site/prices?scope=town", headers={"X-Location": "bengaluru"}, json=prices).status_code == 401
