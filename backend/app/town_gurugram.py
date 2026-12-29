"""Gurugram: codes, office numbers and the plan for two days, each from an official source (pages stay in English).

Facts and numbers: the district's own website (gurugram.gov.in), read on 29 Dec 2026. Its helpline page was last changed in
2023, so only the national short numbers are shown at once (112 and the helplines every town has, plus the three below);
every office number starts hidden (a draft in the Numbers tab) until someone has called it. Left out: officers' names and
mobile numbers. The site gives no number for police stations, the electricity company or the Civil Hospital.
"""

from sqlalchemy import select
from sqlalchemy.orm import Session

SITE = "https://gurugram.gov.in"

FACTS = [
    {"key": "pin", "label_en": "PIN codes", "label_te": None, "value": "122001 to 122011, 122015 to 122018, 122051, 122052, 122101 to 122105",
     "source": f"Gurugram district website ({SITE}/std-pin-codes/): the codes of the city and the places around it"},
    {"key": "std", "label_en": "Phone (STD) code", "label_te": None, "value": "0124", "source": f"Gurugram district website ({SITE}/std-pin-codes/)"},
    {"key": "district", "label_en": "District", "label_te": None, "value": "Gurugram", "source": f"Gurugram district website ({SITE})"},
    {"key": "state", "label_en": "State", "label_te": None, "value": "Haryana", "source": f"Gurugram district website ({SITE})"},
]
PLACES: list[dict] = []
BANKS: list[dict] = []

# National short numbers that the district's helpline page lists and other towns do not have here.
HELPLINES = [("Women in distress", "1091"), ("Report a crime (Crime Stopper)", "1090"), ("Rescue and relief", "1070")]


def _number(label: str, number: str, page: str = "telephone-directory/") -> dict:
    return {"label_en": label, "label_te": None, "number": number,
            "note_en": f"Draft: call to confirm before publishing. Source: gurugram.gov.in/{page}"}


NUMBERS = [
    _number("Municipal Corporation of Gurugram", "1800-180-1817", "helpline/"),
    _number("Deputy Commissioner's office, Mini Secretariat", "0124-2321144"),
    _number("Additional Deputy Commissioner's office, Vikas Sadan", "0124-2322211"),
    _number("SDM office, Gurugram", "0124-2321808"),
    _number("SDM office, Badshahpur", "0124-2570029"),
    _number("SDM office, South Gurugram (Sohna)", "0124-2395042"),
    _number("SDM office, Pataudi", "0124-2672900"),
    _number("District Revenue Officer", "0124-2321650"),
    _number("District Education Officer", "0124-2322081"),
    _number("Civil Surgeon's office", "0124-2322412"),
]


def seed(db: Session) -> None:
    """The three helplines (published) and the two-day trip, if they are missing. Editors' changes stay."""
    from . import city_days, locations
    from .models import EssentialNumber, Place, TripPlan

    if (town := locations.get("gurugram")) is None:
        return
    with locations.using(town):
        have = set(db.scalars(select(EssentialNumber.number)).all())
        for i, (label, number) in enumerate(HELPLINES):
            if number not in have:
                db.add(EssentialNumber(label_en=label, number=number, note_en="From the Gurugram district website.", scope="national",
                                       is_emergency=False, sort_order=61 + i, status="published"))
        plan = city_days.of("gurugram")
        stops = city_days.stops(plan)
        there = set(db.scalars(select(Place.slug).where(Place.slug.in_(stops))))
        if there == set(stops) and not db.scalar(select(TripPlan.id).where(TripPlan.slug == plan["trip"])):
            db.add(TripPlan(slug=plan["trip"], title_en="Two days in Gurugram",
                            summary_en="One day in the city, one day among birds, old Farrukhnagar and vintage cars.",
                            notes_en="Not on a Monday: both museums are closed.", days=2, stops=stops, sort_order=1, status="published"))
        db.flush()
    db.commit()
