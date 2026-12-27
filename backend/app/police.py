"""A police station's own page: its number once an editor has called it, its address, the way there, and the other stations
of the town. The numbers live in Admin → Numbers (essential_numbers), as drafts until somebody has called them; publishing
one puts it on its station's page by itself, and taking it back removes it from there too."""

import html
import re
from urllib.parse import quote

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import locations
from . import services as svc
from .models import Category, EssentialNumber, Place

CATEGORY = "police"


def is_station(place: Place) -> bool:
    return place.category.slug == CATEGORY


def _key(name: str) -> frozenset[str]:
    """The words that tell one office of a town from another: "Police Commissioner's Office, Vijayawada" and "Office of
    the Police Commissioner, Vijayawada City" are the same one, "I Town" and "II Town" are not."""
    drop = {"the", "of", "s", "city", "police", "station", "office", *locations.here().name_en.lower().split()}
    return frozenset(re.findall(r"[a-z0-9]+", name.lower())) - drop


def number(db: Session, place: Place) -> EssentialNumber | None:
    """The published number of this station. The country's own numbers (100, 112) are nobody's station number."""
    want = _key(place.name_en)
    if not want:
        return None
    rows = db.scalars(select(EssentialNumber).where(EssentialNumber.status == "published", EssentialNumber.scope != "national",
                                                    EssentialNumber.is_emergency.is_(False), EssentialNumber.label_en.ilike("%police%"))
                      .order_by(EssentialNumber.sort_order, EssentialNumber.id)).all()
    return next((n for n in rows if _key(n.label_en) == want), None)


def others(db: Session, place: Place) -> list[Place]:
    return list(db.scalars(svc.public_places_query().where(Category.slug == CATEGORY, Place.id != place.id, Place.is_fictional.is_(False))
                           .order_by(Place.name_en)).all())


def route_url(place: Place) -> str | None:
    """The district websites give an address but no point on the map, so the map app is asked for the name and address."""
    if url := svc.directions_url(place):
        return url
    if not place.address:
        return None
    return "https://www.google.com/maps/dir/?api=1&destination=" + quote(f"{place.name_en}, {place.address}")


def _short(place: Place, lang: str) -> str:
    """The name as short as it goes in a title: "Police Commissioner's Office, Vijayawada"."""
    if lang == "te" and place.name_te:
        return place.name_te
    found = re.fullmatch(r"Office of the Police Commissioner, (.+?)(?: City)?", place.name_en)
    return f"Police Commissioner's Office, {found[1]}" if found else place.name_en


def title(place: Place, phone: str | None, lang: str) -> str:
    name = _short(place, lang)
    if lang == "te":
        return f"{name}: " + ("ఫోన్ నంబర్, చిరునామా" if phone else "చిరునామా, దారి")
    return f"{name}: " + ("phone number, address" if phone else "address and route")


def description(place: Place, phone: str | None, checked: bool, lang: str) -> str:
    town = locations.here()
    if lang == "te":
        bits = [f"కాల్ చేయండి: {phone}." if phone else "", f"{place.address}." if place.address else "",
                "ఫోన్ చేసి సరిచూసిన నంబర్." if phone and checked else "",
                "" if phone else f"{town.name_te}లో ఇతర పోలీస్ స్టేషన్లు.", "ప్రమాదంలో ఉంటే 112 కు కాల్ చేయండి."]
    else:
        bits = [f"Call {phone}." if phone else "", f"{place.address}." if place.address else "",
                "Number checked by phone." if phone and checked else "",
                "" if phone else f"Other police stations in {town.name_en}.", "In danger, call 112."]
    return " ".join(b for b in bits if b)


def body(db: Session, place: Place, phone: str | None, lang: str) -> str:
    """The same page as text, for search engines and before the app starts."""
    e, te = html.escape, lang == "te"
    town = locations.here()
    rows = [("ఫోన్" if te else "Phone", phone), ("చిరునామా" if te else "Address", place.address),
            ("అత్యవసరం" if te else "In danger", "112")]
    out = "<dl>" + "".join(f"<dt>{e(k)}</dt><dd>{e(v)}</dd>" for k, v in rows if v) + "</dl>"
    if not phone:
        out += "<p>" + e("ఈ స్టేషన్‌కు సరిచూసిన నంబర్ మా దగ్గర ఇంకా లేదు." if te else "We don't have a checked number for this station yet.") + "</p>"
    if rest := others(db, place):
        out += f"<h2>{e(f'{town.name_te}లో ఇతర పోలీస్ స్టేషన్లు' if te else f'Other police stations in {town.name_en}')}</h2><ul>"
        for p in rest:
            href = locations.path(svc.place_path(p)) + ("?lang=te" if te else "")
            out += f'<li><a href="{e(href)}">{e((p.name_te if te else None) or p.name_en)}</a></li>'
        out += "</ul>"
    return out
