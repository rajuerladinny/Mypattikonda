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
