"""Kodigehalli pilot: coverage report, owner claims and questions to the directory in four languages."""
import pytest

from app import locations
from app import services as svc
from app.directory_ask import parse
from app.models import Category, Place, Town
from app.pilot import GROUPS, PILOT

BLR = {"X-Location": "bengaluru"}
LAT, LNG = PILOT["lat"], PILOT["lng"]


def _add(db, slug, cat, km_north=0.0, **extra):
    """A published, checked place `km_north` km north of the pilot centre (1 degree of latitude ≈ 111 km)."""
    with locations.using("bengaluru"):
        c = db.query(Category).filter_by(slug=cat).one()
        p = Place(slug=slug, name_en=slug.replace("-", " ").title(), category=c, status="published",
                  verified_at=svc.local_today(), latitude=LAT + km_north / 111.0, longitude=LNG, **extra)
        db.add(p)
        db.commit()
        return p


def test_every_pilot_group_has_categories_that_exist(db):
    slugs = {c.slug for c in db.query(Category).all()}
    assert len(GROUPS) == 18
    for key, *_, cats in GROUPS:
        assert set(cats) <= slugs, key


def test_coverage_counts_core_extended_and_ignores_outside_and_unchecked(client, editor, db):
    _add(db, "lake-view-apartments", "apartments", 1)
    _add(db, "kodigehalli-kirana", "kirana", 2)
    _add(db, "far-kirana", "kirana", 4)
    _add(db, "outside-kirana", "kirana", 8)
    _add(db, "draft-salon", "salons", 1, is_fictional=True)
    data = client.get("/api/admin/pilot/coverage", headers={**editor, **BLR}).json()
    groups = {g["key"]: g for g in data["groups"]}
    assert data["area_found"] is True
    assert (groups["groceries"]["core"], groups["groceries"]["extended"]) == (1, 1)
    assert groups["residential"]["core"] == 1 and groups["personal-care"]["core"] == 0
    have = {m["key"]: m["have"] for m in data["milestones"]}
    assert have["M2"] == 1 and have["M3"] == 2 and have["M6"] == 2
    assert "personal-care" in data["missing"]
    assert client.get("/api/admin/pilot/coverage", headers=BLR).status_code == 401


def test_owner_claim_needs_editor_and_makes_owner_link(client, editor, db):
    _add(db, "sri-ganesh-bakery", "bakeries", 1)
    url = "/api/places/sri-ganesh-bakery/claim"
    body = {"name": "Ganesh", "role": "owner", "phone": "98450 12345", "note": "I run it since 2019."}
    assert client.post(url, json={**body, "phone": "12345"}, headers=BLR).status_code == 422
    assert client.post(url, json=body, headers=BLR).status_code == 201
    assert client.post(url, json=body, headers=BLR).status_code == 201  # asking twice adds nothing
    assert client.post(url, json={**body, "name": "Other", "phone": "9845099999"}, headers=BLR).status_code == 201
    claims = client.get("/api/admin/claims", headers={**editor, **BLR}).json()
    assert len(claims) == 2 and {c["phone"] for c in claims} == {"9845012345", "9845099999"}
    assert "9845012345" not in client.get("/api/places/sri-ganesh-bakery", headers=BLR).text  # never public
    mine = next(c for c in claims if c["name"] == "Ganesh")
    r = client.post(f"/api/admin/claims/{mine['id']}", json={"approve": True}, headers={**editor, **BLR}).json()
    assert r["status"] == "approved" and "/owner#" in r["owner_url"]
    assert client.post(f"/api/admin/claims/{mine['id']}", json={"approve": False}, headers={**editor, **BLR}).status_code == 409
    assert client.get("/api/admin/claims", headers={**editor, **BLR}).json() == []  # the other claim was closed
    key = r["owner_url"].split("#", 1)[1]
    assert client.get("/api/owner/me", headers={**BLR, "X-Owner-Key": key}).status_code == 200


def test_claim_honeypot_and_unknown_listing(client, db):
    assert client.post("/api/places/nope/claim", json={"name": "A B", "phone": "9845012345"}, headers=BLR).status_code == 404
    _add(db, "x-store", "kirana")
    r = client.post("/api/places/x-store/claim", json={"name": "Bot", "phone": "9845012345", "website": "spam"}, headers=BLR)
    assert r.status_code == 201
    with locations.using("bengaluru"):
        from app.models import PlaceClaim
        assert db.query(PlaceClaim).count() == 0


# The six questions from the pilot brief, in English, Kannada, Telugu and Hindi.
QUESTIONS = {
    "groceries_open": (["kirana"], {"open_now": True, "near": True}, [
        "Which supermarket is open near me?",
        "ನನ್ನ ಹತ್ತಿರ ಯಾವ ಸೂಪರ್ ಮಾರ್ಕೆಟ್ ಈಗ ತೆರೆದಿದೆ?",
        "నా దగ్గర ఏ సూపర్ మార్కెట్ ఇప్పుడు తెరిచి ఉంది?",
        "मेरे पास कौन सा सुपरमार्केट अभी खुला है?",
    ]),
    "mechanic_2km": (["auto-repair"], {"radius_km": 2.0}, [
        "Find a bike mechanic within 2 km.",
        "2 ಕಿಮೀ ಒಳಗೆ ಬೈಕ್ ಮೆಕ್ಯಾನಿಕ್ ಹುಡುಕಿ",
        "2 కిమీ లోపల బైక్ మెకానిక్‌ను చూపించు",
        "२ किमी के अंदर बाइक मैकेनिक ढूंढें",
    ]),
    "schools_near": (["schools"], {"near": True}, [
        "Which schools are near my apartment?",
        "ನನ್ನ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಹತ್ತಿರ ಯಾವ ಶಾಲೆಗಳಿವೆ?",
        "నా అపార్ట్‌మెంట్ దగ్గర ఏ పాఠశాలలు ఉన్నాయి?",
        "मेरे अपार्टमेंट के पास कौन से स्कूल हैं?",
    ]),
    "veg_delivery": (["fruit-veg-flowers"], {"delivers": True}, [
        "Which vegetable shops deliver here?",
        "ಯಾವ ತರಕಾರಿ ಅಂಗಡಿಗಳು ಇಲ್ಲಿಗೆ ಡೆಲಿವರಿ ಮಾಡುತ್ತವೆ?",
        "ఏ కూరగాయల షాపులు ఇక్కడికి డెలివరీ చేస్తాయి?",
        "कौन सी सब्ज़ी की दुकानें यहाँ डिलीवरी करती हैं?",
    ]),
    "flats": ([], {"rent": True, "bedrooms": 2}, [
        "Are there 2 BHK flats near Kodigehalli?",
        "ಕೊಡಿಗೇಹಳ್ಳಿ ಹತ್ತಿರ 2 BHK ಫ್ಲಾಟ್ ಬಾಡಿಗೆಗೆ ಇದೆಯೇ?",
        "కొడిగేహళ్లి దగ్గర 2 BHK ఫ్లాట్ అద్దెకు ఉందా?",
        "कोडिगेहल्ली के पास 2 BHK फ्लैट किराए पर है?",
    ]),
    "walk_dinner": (["restaurants"], {"walk": True, "radius_km": 1.0}, [
        "Where can I walk for dinner?",
        "ಊಟಕ್ಕೆ ನಡೆದು ಎಲ್ಲಿಗೆ ಹೋಗಬಹುದು?",
        "డిన్నర్ కోసం నడిచి ఎక్కడికి వెళ్ళవచ్చు?",
        "डिनर के लिए पैदल कहाँ जा सकते हैं?",
    ]),
}


@pytest.mark.parametrize("case", [(k, i) for k in QUESTIONS for i in range(4)], ids=lambda c: f"{c[0]}-{'en kn te hi'.split()[c[1]]}")
def test_six_questions_in_four_languages(case):
    key, i = case
    cats, expect, questions = QUESTIONS[key]
    p = parse(questions[i])
    assert p.categories == cats, questions[i]
    for attr, value in expect.items():
        assert getattr(p, attr) == value, (questions[i], attr)


def test_short_words_do_not_match_inside_longer_ones():
    assert parse("petrol bunk label").categories == []
    assert parse("pet shop").categories == ["veterinary", "pet-care"]


def test_ask_answers_from_listings_only(client, db):
    with locations.using("bengaluru"):
        area = db.query(Town).filter_by(slug=PILOT["area"]).one()
    _add(db, "open-mart", "kirana", 1, opening_hours=[{"days": list(range(7)), "opens": "00:00", "closes": "23:59"}])
    _add(db, "no-hours-mart", "kirana", 1.5)
    _add(db, "far-mart", "kirana", 4, opening_hours=[{"days": list(range(7)), "opens": "00:00", "closes": "23:59"}])
    veg = _add(db, "green-veg", "fruit-veg-flowers", 2)
    _add(db, "other-veg", "fruit-veg-flowers", 2.5)
    with locations.using("bengaluru"):
        veg = db.merge(veg)
        veg.delivery_areas = [db.merge(area)]
        db.commit()

    r = client.get("/api/ask-directory", params={"q": "Which supermarket is open near me?", "area": PILOT["area"]}, headers=BLR).json()
    assert r["understood"] and "open_now" in r["filters"] and "within_km:3" in r["filters"]
    assert [c["slug"] for c in r["items"]] == ["open-mart"]
    assert [c["slug"] for c in r["unknown_hours"]] == ["no-hours-mart"]  # shown apart, never called open

    r = client.get("/api/ask-directory", params={"q": "कौन सी सब्ज़ी की दुकानें यहाँ डिलीवरी करती हैं?", "area": PILOT["area"]}, headers=BLR).json()
    assert [c["slug"] for c in r["items"]] == ["green-veg"]

    r = client.get("/api/ask-directory", params={"q": "Find a bike mechanic within 2 km", "lat": LAT, "lng": LNG}, headers=BLR).json()
    assert r["items"] == [] and r["wider"]["radius_km"] == 4  # nothing found: offer a wider search, invent nothing

    r = client.get("/api/ask-directory", params={"q": "hello there"}, headers=BLR).json()
    assert r["understood"] is False and r["items"] == []

    r = client.get("/api/ask-directory", params={"q": "schools near me"}, headers=BLR).json()
    assert "no_point" in r["notes"]

    r = client.get("/api/ask-directory", params={"q": "2 BHK flats for rent", "area": PILOT["area"]}, headers=BLR).json()
    assert r["kind"] == "rentals" and r["total"] == 0


def test_spelling_fallback_only_for_strong_directory_matches():
    from app.directory_ask import parse
    assert parse("supermaket near me").categories == ["kirana"]
    assert parse("restauran near me").categories == ["restaurants"]
    assert not parse("somewhere unknown").categories
    assert not parse("2 BHK near supermaket").categories
