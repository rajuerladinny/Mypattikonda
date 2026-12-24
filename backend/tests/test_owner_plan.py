"""M11: the owner asks for a plan or to stop it, says what they would pay, and paid places never look verified."""

from datetime import timedelta

from app.models import Category, Payment, Place, ShopPlan, ShopPlanAsk
from app.services import local_now, local_today
from sqlalchemy import func, select


def _place(db, slug, **kw):
    cat = db.scalar(select(Category).where(Category.slug == "kirana"))
    if not cat:
        cat = Category(slug="kirana", group_key="shops", name_en="Kirana", status="published")
        db.add(cat)
        db.flush()
    p = Place(**{"slug": slug, "name_en": slug.title(), "category_id": cat.id, "status": "published", "phone": "9000000001",
                 "verified_at": local_now(), **kw})
    db.add(p)
    db.commit()
    return p


def _owner(client, editor, slug):
    url = client.post(f"/api/admin/places/{slug}/owner-link", headers=editor).json()["url"]
    return {"X-Owner-Key": url.split("#", 1)[1]}


def _card(client, slug):
    return next(p for p in client.get("/api/places?limit=100").json()["items"] if p["slug"] == slug)


def test_an_owner_asks_and_an_editor_starts_the_plan(client, db, editor):
    _place(db, "ask-shop")
    me = _owner(client, editor, "ask-shop")
    v = client.get("/api/owner/plan", headers=me).json()
    assert v["plan"] is None and v["ask"] is None and v["prices"] == {"plus": 299, "premium": 599}
    assert client.put("/api/owner/plan/ask", headers=me, json={"want": "stop"}).status_code == 422
    assert client.put("/api/owner/plan/ask", headers=me, json={"want": "gold"}).status_code == 422
    assert client.put("/api/owner/plan/ask", headers=me, json={"want": "plus", "months": 13}).status_code == 422
    client.put("/api/owner/plan/ask", headers=me, json={"want": "plus", "months": 1})
    v = client.put("/api/owner/plan/ask", headers=me, json={"want": "premium", "months": 3}).json()
    assert (v["ask"]["want"], v["ask"]["months"]) == ("premium", 3)
    # Asking starts nothing and records no money.
    assert v["plan"] is None and not db.scalar(select(func.count()).select_from(ShopPlan)) and not db.scalar(select(func.count()).select_from(Payment))
    rows = client.get("/api/admin/plan-asks", headers=editor).json()
    assert [(r["place"]["slug"], r["want"]) for r in rows] == [("ask-shop", "premium")]
    today = client.get("/api/admin/today", headers=editor).json()
    assert next(t for t in today["tasks"] if t["key"] == "plan_asks")["count"] == 1
    client.post("/api/admin/plans", headers=editor, json={"place_slug": "ask-shop", "plan": "premium", "months": 3, "amount_rupees": 1797})
    v = client.get("/api/owner/plan", headers=me).json()
    assert v["ask"] is None and v["plan"]["plan"] == "premium" and v["paid_until"]


def test_stopping_a_plan_takes_the_shop_off_the_top(client, db, editor):
    p = _place(db, "stop-shop")
    me = _owner(client, editor, "stop-shop")
    client.post("/api/admin/plans", headers=editor, json={"place_slug": "stop-shop", "plan": "plus", "months": 1})
    client.put("/api/owner/plan/ask", headers=me, json={"want": "stop"})
    assert _card(client, "stop-shop")["featured"] is True  # nothing changes until the editor acts
    pid = db.scalar(select(ShopPlan.id))
    client.post(f"/api/admin/plans/{pid}/stop", headers=editor)
    assert _card(client, "stop-shop")["featured"] is False
    assert db.scalar(select(func.count()).select_from(ShopPlanAsk)) == 0
    # A featured period bought separately, and longer, is kept.
    client.post("/api/admin/plans", headers=editor, json={"place_slug": "stop-shop", "plan": "plus", "months": 1})
    later = local_today() + timedelta(days=300)
    db.refresh(p)
    p.featured_until = later
    db.commit()
    pid = db.scalar(select(ShopPlan.id).where(ShopPlan.status == "published"))
    client.post(f"/api/admin/plans/{pid}/stop", headers=editor)
    db.refresh(p)
    assert p.featured_until == later


def test_a_plan_never_verifies_a_shop(client, db, editor):
    _place(db, "unchecked", verified_at=None)
    client.post("/api/admin/plans", headers=editor, json={"place_slug": "unchecked", "plan": "premium", "months": 1})
    assert _card(client, "unchecked")["featured"] is True
    assert "unchecked" not in [p["slug"] for p in client.get("/api/places?verified=true&limit=100").json()["items"]]


def test_price_answers_are_totals_only(client, db, editor):
    _place(db, "price-a"), _place(db, "price-b"), _place(db, "price-demo", is_fictional=True)
    a, b, demo = (_owner(client, editor, s) for s in ("price-a", "price-b", "price-demo"))
    assert client.put("/api/owner/price-answer", headers=a, json={"rupees": 250}).status_code == 422
    client.put("/api/owner/price-answer", headers=a, json={"rupees": 999})
    assert client.put("/api/owner/price-answer", headers=a, json={"rupees": 199}).json()["answer"] == 199
    client.put("/api/owner/price-answer", headers=b, json={"rupees": 0})
    client.put("/api/owner/price-answer", headers=demo, json={"rupees": 499})
    r = client.get("/api/admin/price-trial", headers=editor).json()
    assert {t["rupees"]: t["shops"] for t in r["tiers"]} == {0: 1, 199: 1, 499: 0, 999: 0}
    assert (r["owners"], r["answers"], r["enough"]) == (2, 2, False)
    assert "price-a" not in str(r)


def test_the_plan_pages_need_the_right_key(client, db, editor):
    assert client.get("/api/owner/plan").status_code in (401, 403, 404)
    assert client.put("/api/owner/price-answer", json={"rupees": 199}, headers={"X-Owner-Key": "nope"}).status_code in (401, 403, 404)
    for path in ("/api/admin/plan-asks", "/api/admin/price-trial"):
        assert client.get(path).status_code in (401, 403)


def test_trial_needs_ten_distinct_non_demo_shops(client, db, editor):
    def answer(slug, amount):
        key = _owner(client, editor, slug)
        response = client.put("/api/owner/price-answer", headers=key, json={"rupees": amount})
        assert response.json()["answer"] == amount

    def totals():
        return client.get("/api/admin/price-trial", headers=editor).json()

    for index in range(9):
        slug = f"trial-shop-{index}"
        _place(db, slug)
        answer(slug, 199)
    _place(db, "trial-demo", is_fictional=True)
    answer("trial-demo", 999)
    answer("trial-shop-0", 0)
    before = totals()
    assert (before["answers"], before["enough"]) == (9, False)
    _place(db, "trial-final")
    answer("trial-final", 499)
    after = totals()
    assert (after["answers"], after["enough"]) == (10, True)
    assert {t["rupees"]: t["shops"] for t in after["tiers"]} == {0: 1, 199: 8, 499: 1, 999: 0}
