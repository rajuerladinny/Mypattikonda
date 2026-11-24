"""Seed data.

    python -m app.seed                      # categories, demo shop, starter drafts
    python -m app.seed --admin EMAIL NAME   # also create an editor (prompts for password)
    python -m app.seed --dev-sample         # LOCAL DEVELOPMENT ONLY: publish placeholder
                                            # photos and fictional sample listings

Starter landmarks are imported as *drafts* with no contact details: an editor must
check each against a local source, then verify and publish it in the admin.
"""

from __future__ import annotations

import argparse
import getpass
import io
from datetime import timedelta

from PIL import Image, ImageDraw, ImageFont
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import services as svc
from .auth import hash_password
from .db import SessionLocal
from .models import AdminUser, BusRoute, Category, Photo, Place, Screening, Slide
from .storage import get_storage, process_upload

CATEGORIES = [
    ("mobile-shops", "shops", "Mobile shops", "మొబైల్ షాపులు", 10),
    ("clothing", "shops", "Clothing shops", "బట్టల దుకాణాలు", 20),
    ("other-retailers", "shops", "Other retailers", "ఇతర దుకాణాలు", 30),
    ("schools", "education", "Schools", "పాఠశాలలు", 10),
    ("colleges", "education", "Colleges", "కళాశాలలు", 20),
    ("cinemas", "movies", "Cinemas", "సినిమా థియేటర్లు", 10),
    ("landmarks", "landmarks", "Markets and landmarks", "మార్కెట్లు, ప్రదేశాలు", 10),
]

DEMO_SHOP = dict(
    slug="demo",
    category="clothing",
    name_en="Malli Sarees and Dress Materials",
    name_te="మల్లి చీరలు & డ్రెస్ మెటీరియల్స్",
    summary="A fictional example of a paid shop page. Every detail here is sample content.",
    description=(
        "This demo shows what a shop owner receives: a shareable page with their storefront, "
        "product photos, opening hours, nearby landmark and contact buttons. A mobile shop uses the "
        "same layout with handset brands, accessories and repairs."
    ),
    landmark="Sample landmark — near the main bus stand",
    locality="Sample locality",
    address="Sample address, Pattikonda (fictional)",
    hours=[
        {"label": "Monday – Saturday", "value": "9:30 am – 8:30 pm (sample)"},
        {"label": "Sunday", "value": "10:00 am – 2:00 pm (sample)"},
    ],
    offerings=[
        {"title": "Cotton sarees", "description": "Everyday handloom and printed cotton.",
         "items": ["Handloom cotton", "Printed cotton", "Mangalagiri-style borders"]},
        {"title": "Festive sarees", "description": "Silk and silk-blend sarees for weddings and festivals.",
         "items": ["Silk", "Silk blends", "Bridal selections"]},
        {"title": "Dress materials", "description": "Unstitched sets and fabric by the metre.",
         "items": ["Cotton sets", "Churidar materials", "Dupattas"]},
    ],
    source="Fictional demo created by the Pattikonda Local team",
    is_fictional=True,
)

STARTER_DRAFTS = [
    dict(slug="pattikonda-tomato-market", category="landmarks", name_en="Pattikonda Tomato Market",
         name_te="పత్తికొండ టమాటా మార్కెట్", alt_names=["Pathikonda tomato market", "Tomato market yard"],
         summary="The town's wholesale tomato market.", locality="Pattikonda"),
    dict(slug="lakshmi-theatre", category="cinemas", name_en="Lakshmi Theatre", name_te="లక్ష్మి థియేటర్",
         alt_names=["Laxmi Theatre", "Lakshmi Talkies"], summary="Cinema hall.", locality="Pattikonda"),
    dict(slug="government-degree-college-pattikonda", category="colleges",
         name_en="Government Degree College, Pattikonda", name_te="ప్రభుత్వ డిగ్రీ కళాశాల, పత్తికొండ",
         alt_names=["GDC Pattikonda", "Govt Degree College Pathikonda"], summary="Government degree college.",
         locality="Pattikonda"),
]

STARTER_ROUTES = [
    dict(slug="pattikonda-to-kurnool", destination="Kurnool", destination_te="కర్నూలు",
         boarding_point="Pattikonda bus station (confirm platform locally)", operator="APSRTC",
         booking_url="https://www.apsrtconline.in/"),
    dict(slug="pattikonda-to-hyderabad", destination="Hyderabad", destination_te="హైదరాబాద్",
         boarding_point="Pattikonda bus station (confirm locally)", operator="APSRTC",
         booking_url="https://www.apsrtconline.in/"),
]


def _upsert_categories(db: Session) -> dict[str, Category]:
    out = {}
    for slug, group, en, te, order in CATEGORIES:
        c = db.scalar(select(Category).where(Category.slug == slug))
        if not c:
            c = Category(slug=slug, group_key=group, name_en=en, name_te=te, sort_order=order, status="published")
            db.add(c)
        out[slug] = c
    db.flush()
    return out


def _upsert_place(db: Session, cats: dict[str, Category], data: dict, status: str) -> Place:
    data = dict(data)
    category = cats[data.pop("category")]
    place = db.scalar(select(Place).where(Place.slug == data["slug"]))
    if place:
        return place
    place = Place(category=category, status=status, **data)
    db.add(place)
    db.flush()
    return place


def seed(db: Session) -> None:
    cats = _upsert_categories(db)
    _upsert_place(db, cats, DEMO_SHOP, "published")
    for d in STARTER_DRAFTS:
        _upsert_place(db, cats, {**d, "source": "Prototype starter entry — check against a local source"}, "draft")
    for r in STARTER_ROUTES:
        if not db.scalar(select(BusRoute).where(BusRoute.slug == r["slug"])):
            db.add(BusRoute(origin="Pattikonda", status="draft", **r))
    db.commit()


# ---------- development sample ----------


def _placeholder(label: str, sub: str, colors: tuple[str, str], size=(1600, 1000)) -> bytes:
    img = Image.new("RGB", size, colors[0])
    draw = ImageDraw.Draw(img)
    w, h = size
    for y in range(h):
        t = y / h
        c0 = Image.new("RGB", (1, 1), colors[0]).getpixel((0, 0))
        c1 = Image.new("RGB", (1, 1), colors[1]).getpixel((0, 0))
        draw.line([(0, y), (w, y)], fill=tuple(round(a + (b - a) * t) for a, b in zip(c0, c1)))
    try:
        big = ImageFont.truetype("DejaVuSans-Bold.ttf", 72)
        small = ImageFont.truetype("DejaVuSans.ttf", 36)
    except OSError:
        big = small = ImageFont.load_default()
    draw.text((80, h - 260), label, font=big, fill="white")
    draw.text((80, h - 160), sub, font=small, fill=(255, 255, 255, 200))
    draw.text((80, 70), "PLACEHOLDER — replace with a permission-cleared photo", font=small, fill="white")
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return buf.getvalue()


def _add_photo(db: Session, place: Place, label: str, sub: str, colors, kind: str, alt: str, order=0) -> Photo:
    processed = process_upload(_placeholder(label, sub, colors), get_storage())
    p = Photo(place=place, kind=kind, storage_key=processed.storage_key, variants=processed.variants,
              width=processed.width, height=processed.height, alt_text=alt, caption=sub,
              credit="Placeholder image (development only)", permission_note="Generated placeholder",
              permission_recorded=True, status="published", sort_order=order)
    db.add(p)
    return p


def dev_sample(db: Session) -> None:
    cats = _upsert_categories(db)
    today = svc.local_today()
    if db.scalar(select(Slide.id)):
        print("Sample slides already exist; skipping dev sample.")
        return
    slides = [
        ("pattikonda-tomato-market", "Tomato market yard", ("#B5321F", "#E0782B"), "View market",
         "Morning trade at the wholesale market yard."),
        ("lakshmi-theatre", "Theatre entrance and sign", ("#1D2C5B", "#174AC6"), "View theatre",
         "The theatre entrance with its sign."),
        ("government-degree-college-pattikonda", "College gate", ("#25603F", "#6E9B3A"), "View college",
         "The college gate on the main road."),
    ]
    for i, (slug, sub, colors, action, caption) in enumerate(slides):
        place = db.scalar(select(Place).where(Place.slug == slug))
        place.status = "published"
        place.landmark = place.landmark or "Sample landmark (unverified)"
        photo = _add_photo(db, place, place.name_en, sub, colors, "landmark", f"Placeholder for {place.name_en}")
        db.flush()
        db.add(Slide(photo=photo, place=place, title_en=place.name_en, title_te=place.name_te, caption=caption,
                     action_label=action, sort_order=i, status="published"))

    demo = db.scalar(select(Place).where(Place.slug == "demo"))
    _add_photo(db, demo, "Malli Sarees", "Storefront (fictional)", ("#7A1F4B", "#C2477A"), "storefront",
               "Fictional storefront with saree displays", 0)
    for i, (t, c) in enumerate([("Cotton sarees", ("#2E6B8A", "#7DB3C9")), ("Festive sarees", ("#8A4B12", "#D9A441")),
                                ("Dress materials", ("#4B3A8A", "#8C7BD1"))], start=1):
        _add_photo(db, demo, t, "Product close-up (fictional)", c, "product", f"Fictional close-up of {t.lower()}", i)

    samples = [
        ("sample-mobile-centre", "mobile-shops", "Sample Mobile Centre", "శాంపిల్ మొబైల్ సెంటర్",
         "Ambedkar Circle (sample)", "Handsets, accessories and repairs."),
        ("sample-cell-world-and-accessories-with-a-very-long-name", "mobile-shops",
         "Sample Cell World, Accessories, Repairs and Recharge Point", "శాంపిల్ సెల్ వరల్డ్ యాక్సెసరీస్ మరియు రిపేర్ సెంటర్",
         "Opposite the bus stand (sample)", "Long-name layout check."),
        ("sample-general-stores", "other-retailers", "Sample General Stores", "శాంపిల్ జనరల్ స్టోర్స్",
         "Near Ambedkar Circle (sample)", "Groceries and household items."),
        ("sample-zilla-parishad-high-school", "schools", "Sample Zilla Parishad High School",
         "శాంపిల్ జిల్లా పరిషత్ ఉన్నత పాఠశాల", "Main road (sample)", "Fictional school listing."),
    ]
    for slug, cat, en, te, landmark, summary in samples:
        _upsert_place(db, cats, dict(slug=slug, category=cat, name_en=en, name_te=te, landmark=landmark,
                                     summary=summary, is_fictional=True, source="Development sample",
                                     alt_names=["Pathikonda"]), "published")

    theatre = db.scalar(select(Place).where(Place.slug == "lakshmi-theatre"))
    for days, hour, title, lang in [(0, 21, "Sample Film One", "Telugu"), (1, 14, "Sample Film One", "Telugu"),
                                    (1, 18, "Sample Film Two", "Tamil")]:
        start = svc.local_now().replace(hour=hour, minute=0, second=0, microsecond=0) + timedelta(days=days)
        db.add(Screening(theatre=theatre, film_title=title, language=lang, starts_at=start, source="Development sample"))
    for r in db.scalars(select(BusRoute)).all():
        r.status = "published"
        r.last_checked = today
    db.commit()
    print("Development sample published. Do not run --dev-sample against production.")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--admin", nargs=2, metavar=("EMAIL", "NAME"))
    parser.add_argument("--password", help="Editor password (prompted if omitted)")
    parser.add_argument("--dev-sample", action="store_true")
    args = parser.parse_args()
    with SessionLocal() as db:
        seed(db)
        print("Seeded categories, demo shop and starter drafts.")
        if args.admin:
            email, name = args.admin
            if db.scalar(select(AdminUser).where(AdminUser.email == email)):
                print(f"Editor {email} already exists.")
            else:
                password = args.password or getpass.getpass("Password: ")
                db.add(AdminUser(email=email, name=name, password_hash=hash_password(password)))
                db.commit()
                print(f"Created editor {email}.")
        if args.dev_sample:
            dev_sample(db)


if __name__ == "__main__":
    main()
