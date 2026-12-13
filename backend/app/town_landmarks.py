"""Each town's own famous places, so its home slider and "places to visit" show that town and nothing
else (Bengaluru shows Vidhana Soudha, never Pattikonda's temples).

Facts come from each place's English Wikipedia article (linked in `source`), in our own words;
coordinates are Wikipedia's where it gives them, otherwise left empty rather than guessed. Photos are in
frontend/public/assets/photos/<town>/ with their Wikimedia Commons credit and licence in photos.json.
Editors should still check each entry before the town is published.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from .pilot import PILOT

from .visit_content import DESTINATIONS, FORTS

WP = "Wikipedia: "


def _from(items: list[dict], slug: str) -> dict:
    """A checked entry already written for Pattikonda's "places to visit", reused in its own town."""
    return dict(next(d for d in items if d["slug"] == slug))


LANDMARKS: dict[str, list[dict]] = {
    "bengaluru": [
        dict(category="landmarks", slug="vidhana-soudha", name_en="Vidhana Soudha", name_te="ವಿಧಾನ ಸೌಧ",
             summary="The granite seat of Karnataka's legislature, facing Cubbon Park.",
             description="Vidhana Soudha houses the Karnataka Legislative Assembly and Council. Completed in 1956, "
                         "it is one of Bengaluru's best-known buildings.",
             locality="Ambedkar Veedhi", latitude=12.9796, longitude=77.5906,
             source=WP + "https://en.wikipedia.org/wiki/Vidhana_Soudha"),
        dict(category="landmarks", slug="lalbagh", name_en="Lalbagh Botanical Garden", name_te="ಲಾಲ್‌ಬಾಗ್ ಸಸ್ಯೋದ್ಯಾನ",
             alt_names=["Lal Bagh", "Lalbagh", "Glass House"],
             summary="Botanical garden begun by Hyder Ali in 1760, known for its glass house and flower shows.",
             description="Lalbagh, the 'red garden', was laid out by Hyder Ali in 1760 and extended under Tipu Sultan. "
                         "Its glass house hosts the city's flower shows.",
             locality="Lalbagh", latitude=12.95, longitude=77.59,
             source=WP + "https://en.wikipedia.org/wiki/Lal_Bagh"),
        dict(category="forts-heritage", slug="bengaluru-palace", name_en="Bengaluru Palace", name_te="ಬೆಂಗಳೂರು ಅರಮನೆ",
             alt_names=["Bangalore Palace"],
             summary="A 19th-century palace of the Maharajas of Mysore, completed in 1874.",
             description="Bengaluru Palace was commissioned by the Maharaja of Mysore and completed in 1874. "
                         "Its grounds are also used for concerts and exhibitions.",
             locality="Palace Road", source=WP + "https://en.wikipedia.org/wiki/Bengaluru_Palace"),
        dict(category="forts-heritage", slug="tipu-sultan-summer-palace", name_en="Tipu Sultan's Summer Palace",
             name_te="ಟಿಪ್ಪು ಸುಲ್ತಾನರ ಬೇಸಿಗೆ ಅರಮನೆ",
             summary="Teak palace begun by Hyder Ali in 1781 inside the old Bangalore Fort, finished under Tipu Sultan.",
             description="The summer residence of Tipu Sultan, built in the Indo-Islamic style within the walls of the "
                         "Bangalore Fort. Hyder Ali began it in 1781 and it was completed in Tipu Sultan's reign.",
             locality="Chamarajpet", latitude=12.9595, longitude=77.5736,
             source=WP + "https://en.wikipedia.org/wiki/Tipu_Sultan%27s_Summer_Palace"),
        dict(category="temples", slug="dodda-basavana-gudi", name_en="Dodda Basavana Gudi (Bull Temple)",
             name_te="ದೊಡ್ಡ ಬಸವನ ಗುಡಿ", alt_names=["Bull Temple", "Nandi Temple", "Basavanagudi"],
             summary="The Nandi temple on Bull Temple Road, inside the Bugle Rock park in Basavanagudi.",
             description="Dodda Basavana Gudi is a Hindu temple to Nandi, the bull, in Basavanagudi, South Bengaluru. "
                         "It stands in a park called Bugle Rock.",
             locality="Basavanagudi", latitude=12.9429, longitude=77.5682,
             source=WP + "https://en.wikipedia.org/wiki/Dodda_Basavana_Gudi"),
        dict(category="landmarks", slug="cubbon-park", name_en="Cubbon Park (Sri Chamarajendra Park)",
             name_te="ಕಬ್ಬನ್ ಉದ್ಯಾನ", alt_names=["Cubbon Park", "Sri Chamarajendra Park"],
             summary="The green heart of the city, laid out in 1870 in the Central Business District.",
             description="Sri Chamarajendra Park, long known as Cubbon Park, was created in 1870 under Major General "
                         "Richard Sankey and sits in the middle of the city.",
             locality="Kasturba Road", latitude=12.975, longitude=77.5933,
             source=WP + "https://en.wikipedia.org/wiki/Cubbon_Park"),
    ],
    "kurnool": [
        dict(category="forts-heritage", slug="konda-reddy-fort", name_en="Konda Reddy Fort (Kondareddy Buruju)",
             name_te="కొండారెడ్డి బురుజు", alt_names=["Kondareddy Buruju", "Konda Reddy Buruju"],
             summary="The old fort tower in the middle of Kurnool, about 2 km from the railway station.",
             description="Konda Reddy Fort, also known as Kondareddy Buruju, is a fort in the city of Kurnool, "
                         "about 2 km from Kurnool railway station.",
             locality="Kurnool", source=WP + "https://en.wikipedia.org/wiki/Konda_Reddy_Fort"),
    ],
    # Adoni's Wikipedia article names these landmarks but gives no details or locations, so they start as
    # drafts for Adoni's editors to complete (summary, location, timings) before they are shown.
    "adoni": [
        dict(category="forts-heritage", slug="adoni-fort", name_en="Adoni Fort", name_te="ఆదోని కోట",
             summary="The historic hill fort of Adoni.", locality="Adoni", draft=True,
             source=WP + "https://en.wikipedia.org/wiki/Adoni (Landmarks); details to be checked locally"),
        dict(category="temples", slug="ranamandala-konda", name_en="Sri Ranamandala Konda", name_te="శ్రీ రణమండల కొండ",
             summary="The historic Ranamandala hill temple at Adoni.", locality="Adoni", draft=True,
             source=WP + "https://en.wikipedia.org/wiki/Adoni (Landmarks); details to be checked locally"),
        dict(category="landmarks", slug="shahi-jamia-masjid-adoni", name_en="Shahi Jamia Masjid", name_te="షాహీ జామియా మసీదు",
             summary="The Shahi Jamia Masjid of Adoni.", locality="Adoni", draft=True,
             source=WP + "https://en.wikipedia.org/wiki/Adoni (Landmarks); details to be checked locally"),
    ],
    # Known from its Wikimedia Commons category (photos below); a draft until Anantapur's editors add the details.
    "anantapur": [
        dict(category="landmarks", slug="anantapur-clock-tower", name_en="Clock Tower", name_te="క్లాక్ టవర్",
             alt_names=["Tower Clock", "Anantapur Clock Tower"], summary="The clock tower in the middle of Anantapur.",
             locality="Anantapur", draft=True,
             source="Wikimedia Commons: https://commons.wikimedia.org/wiki/Category:Anantapur_clock_tower; details to be checked locally"),
    ],
    "gooty": [{**_from(FORTS, "gooty-fort"), "category": "forts-heritage"}],
    "guntakal": [
        {**_from(DESTINATIONS, "kasapuram"), "category": "temples"},
        dict(category="landmarks", slug="guntakal-junction", name_en="Guntakal Junction railway station",
             name_te="గుంతకల్లు జంక్షన్ రైల్వే స్టేషన్", alt_names=["Guntakal railway station", "GTL"],
             summary="The town's railway junction (station code GTL), headquarters of a South Central Railway division.",
             description="Guntakal Junction serves Guntakal in Anantapur district. Lines towards Bengaluru, Hyderabad, "
                         "Chennai and Mumbai meet here.",
             locality="Guntakal", source=WP + "https://en.wikipedia.org/wiki/Guntakal_Junction_railway_station"),
    ],
}


def seed(db: Session) -> None:
    """Add each town's landmarks if they're missing (never overwrites editors' changes)."""
    from . import locations
    from .models import Category, Place

    cats = {c.slug: c for c in db.scalars(select(Category)).all()}
    for slug, items in LANDMARKS.items():
        town = locations.get(slug)
        if town is None:
            continue
        with locations.using(town):
            for data in items:
                data = dict(data)
                category = cats.get(data.pop("category"))
                if category is None or db.scalar(select(Place.id).where(Place.slug == data["slug"])):
                    continue
                data.setdefault("source", "Checked by the editors")
                status = "draft" if data.pop("draft", False) else "published"
                db.add(Place(category=category, status=status, **data))
            db.flush()
    db.commit()


# Areas of a city (Town rows of kind "area"): shops, notices and board posts can belong to one, and
# visitors can filter by area or let the phone find theirs. Names and centres are from each area's
# English Wikipedia article; where the article gives no coordinates the centre is left empty (the
# area still works as a filter, it just isn't suggested by "Find my area").
_W = "Wikipedia: https://en.wikipedia.org/wiki/"
AREAS: dict[str, list[tuple[str, str, str, float | None, float | None, str]]] = {
    # slug, English, Kannada, latitude, longitude, Wikipedia page
    "bengaluru": [
        ("whitefield", "Whitefield", "ವೈಟ್‌ಫೀಲ್ಡ್", 12.97, 77.715, "Whitefield,_Bengaluru"),
        ("koramangala", "Koramangala", "ಕೋರಮಂಗಲ", 12.9259, 77.6229, "Koramangala"),
        ("hsr-layout", "HSR Layout", "ಎಚ್‌ಎಸ್‌ಆರ್ ಲೇಔಟ್", 12.91, 77.64, "HSR_Layout"),
        ("electronic-city", "Electronic City", "ಎಲೆಕ್ಟ್ರಾನಿಕ್ ಸಿಟಿ", 12.85, 77.67, "Electronic_City"),
        ("malleshwaram", "Malleshwaram", "ಮಲ್ಲೇಶ್ವರಂ", 13.0031, 77.5643, "Malleshwaram"),
        ("basavanagudi", "Basavanagudi", "ಬಸವನಗುಡಿ", 12.94, 77.57, "Basavanagudi"),
        ("rajajinagar", "Rajajinagar", "ರಾಜಾಜಿನಗರ", 12.97, 77.57, "Rajajinagar"),
        ("vijayanagar", "Vijayanagar", "ವಿಜಯನಗರ", 12.96, 77.54, "Vijayanagar,_Bengaluru"),
        ("yelahanka", "Yelahanka", "ಯಲಹಂಕ", 13.1139, 77.5983, "Yelahanka"),
        ("kr-puram", "Krishnarajapuram (K R Puram)", "ಕೃಷ್ಣರಾಜಪುರ", 12.995, 77.68, "Krishnarajapuram"),
        ("jayanagar", "Jayanagar", "ಜಯನಗರ", 12.925, 77.595, "Jayanagar,_Bangalore"),
        ("btm-layout", "BTM Layout", "ಬಿಟಿಎಂ ಲೇಔಟ್", 12.925, 77.60861, "BTM_Layout"),
        ("banashankari", "Banashankari", "ಬನಶಂಕರಿ", 12.9373, 77.5543, "Banashankari"),
        ("bellandur", "Bellandur", "ಬೆಳ್ಳಂದೂರು", 12.926088, 77.675778, "Bellandur"),
        ("hebbal", "Hebbal", "ಹೆಬ್ಬಾಳ", 13.04, 77.59, "Hebbal,_Bengaluru"),
        ("marathahalli", "Marathahalli", "ಮಾರತ್ತಹಳ್ಳಿ", 12.956194, 77.701943, "Marathahalli"),
        ("indiranagar", "Indiranagar", "ಇಂದಿರಾನಗರ", 12.9699, 77.6499, "Indiranagar,_Bengaluru"),
        ("sarjapur-road", "Sarjapur Road", "ಸರ್ಜಾಪುರ ರಸ್ತೆ", 12.9116541, 77.6826639,
         "https://www.geocords.com/place/sarjapur-main-rd-kaikondrahalli-bengaluru-karnataka-india-242675/"),
        (PILOT["area"], "Kodigehalli (KR Puram)", "ಕೊಡಿಗೇಹಳ್ಳಿ (ಕೆಆರ್ ಪುರಂ)", PILOT["lat"], PILOT["lng"],
         "https://houssed.com/bangalore/sowmya-builders/sowmya-sankalp-100600"),
    ],
}


def seed_areas(db: Session) -> None:
    """Add each city's areas if they're missing (never overwrites editors' changes)."""
    from . import locations
    from .models import Town

    for slug, rows in AREAS.items():
        town = locations.get(slug)
        if town is None:
            continue
        with locations.using(town):
            for order, (area, en, local, lat, lng, page) in enumerate(rows):
                source = page if page.startswith("https://") else _W + page
                existing = db.scalar(select(Town).where(Town.slug == area))
                if existing:
                    # Upgrade only the original lake seed. Preserve custom area pins and sources.
                    if (slug == "bengaluru" and area == PILOT["area"] and existing.kind == "area"
                            and (existing.latitude, existing.longitude) == (13.00308333, 77.72952778)
                            and (existing.source or "").endswith("1319334b-2855-4afa-bc40-3854347d4e9c.pdf#page=224")):
                        existing.latitude, existing.longitude, existing.source = lat, lng, source
                    elif (existing.kind == "area" and existing.latitude is None and existing.longitude is None
                            and (existing.source or "").startswith(_W)):
                        existing.latitude, existing.longitude, existing.source = lat, lng, source
                    continue
                db.add(Town(slug=area, name_en=en, name_te=local, kind="area", latitude=lat, longitude=lng,
                            source=source, sort_order=order, status="published"))
            db.flush()  # while this city is selected, so the rows are saved as its own
    db.commit()
