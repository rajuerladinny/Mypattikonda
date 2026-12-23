"""Each town's own famous places, so its home slider and "places to visit" show that town and nothing
else (Bengaluru shows Vidhana Soudha, never Pattikonda's temples).

Facts come from district tourism pages or English Wikipedia (linked in `source`), in our own words;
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
    "hyderabad": [
        dict(category="forts-heritage", slug="charminar",
             name_en="Charminar", name_te="చార్మినార్", locality="Hyderabad",
             summary="A four-minaret monument in the Old City.",
             description="Muhammad Quli Qutb Shah built Charminar in 1591. Look for the four arches below its towers.",
             source="https://hyderabad.telangana.gov.in/tourist-place/charminar/"),
        dict(category="forts-heritage", slug="golconda-fort",
             name_en="Golconda Fort", name_te="గోల్కొండ కోట", locality="Hyderabad",
             summary="A hill fortress in western Hyderabad.",
             description="Follow the fortifications up the hill for a view across the city.",
             source="https://hyderabad.telangana.gov.in/tourist-place/golconda-fort/"),
        dict(category="temples", slug="birla-mandir",
             name_en="Birla Mandir", name_te="బిర్లా మందిరం", locality="Hyderabad",
             summary="A hilltop temple dedicated to Venkateswara.",
             description="The temple stands on Kala Pahad, south of Hussain Sagar.",
             source="https://hyderabad.telangana.gov.in/tourist-place/birla-mandir/"),
        dict(category="sightseeing", slug="salarjung-museum",
             name_en="Salar Jung Museum", name_te="సాలార్ జంగ్ మ్యూజియం", locality="Hyderabad",
             summary="An art collection on the south bank of the Musi.",
             description="Look for the Veiled Rebecca, a marble sculpture with a veil carved into the stone.",
             source="https://hyderabad.telangana.gov.in/tourist-place/salarjung-museum/"),
        dict(category="sightseeing", slug="hussain-sagar-lake",
             name_en="Hussain Sagar Lake", name_te="హుస్సేన్ సాగర్ సరస్సు", locality="Hyderabad",
             summary="A lake with a standing Buddha statue.",
             description="Pair a view of the statue with a walk in Lumbini Park by the lake.",
             source="https://hyderabad.telangana.gov.in/tourist-place/hussain-sagar-lake/"),
        dict(category="sightseeing", slug="ntr-gardens",
             name_en="NTR Gardens", name_te="ఎన్టీఆర్ గార్డెన్స్", locality="Hyderabad",
             summary="Gardens near Hussain Sagar.",
             description="The flower beds and play area make this a stop for families on a lake visit.",
             source="https://hyderabad.telangana.gov.in/tourist-place/ntr-gardens/"),
        dict(category="forts-heritage", slug="chowmahalla-palace",
             name_en="Chowmahalla Palace", name_te="చౌమహల్లా ప్యాలెస్", locality="Hyderabad",
             summary="A former seat of the Nizams.",
             description="The southern courtyard brings together four palaces. Allow time for the courtyards as well as the halls.",
             source="https://hyderabad.telangana.gov.in/tourist-place/chowmahalla-palace/"),
        dict(category="sightseeing", slug="nehru-zoological-park",
             name_en="Nehru Zoological Park", name_te="నెహ్రూ జంతు ప్రదర్శనశాల", locality="Hyderabad",
             summary="A wildlife park in Hyderabad.",
             description="Plan a separate outing for the zoo so there is time to explore the animal enclosures.",
             source="https://hyderabad.telangana.gov.in/tourist-place/nehru-zoological-park/"),
    ],
    "visakhapatnam": [
        dict(category="sightseeing", slug="kailasagiri",
             name_en="Kailasagiri", name_te="కైలాసగిరి", locality="Visakhapatnam",
             summary="A hilltop park overlooking the sea.",
             description="Look down from the hill to see the coast curve around the city.",
             source="https://visakhapatnam.ap.gov.in/tourist-place/kailasagiri/"),
        dict(category="sightseeing", slug="vuda-park",
             name_en="VUDA Park", name_te="వుడా పార్క్", locality="Visakhapatnam",
             summary="A green space by the coast.",
             description="Combine a walk through the park with a visit to the seafront.",
             source="https://visakhapatnam.ap.gov.in/tourist-place/vuda-park/"),
        dict(category="sightseeing", slug="ramakrishna-beach",
             name_en="Ramakrishna Beach", name_te="రామకృష్ణ బీచ్", locality="Visakhapatnam",
             summary="A city beach also known as RK Beach.",
             description="Walk along the promenade and look for the museums on the beachfront.",
             source="https://visakhapatnam.ap.gov.in/tourist-place/ramakrishna-beach/"),
        dict(category="sightseeing", slug="tu-142-aircraft-museum",
             name_en="TU-142 Aircraft Museum", name_te="టీయూ-142 విమాన మ్యూజియం", locality="Visakhapatnam",
             summary="A retired naval aircraft on display.",
             description="The museum brings a TU-142M aircraft from the Indian Navy to the seafront.",
             source="https://visakhapatnam.ap.gov.in/tourist-place/aircraft-musuem-tu142-aircraft/"),
        dict(category="sightseeing", slug="submarine-museum",
             name_en="Submarine Museum", name_te="జలాంతర్గామి మ్యూజియం", locality="Visakhapatnam",
             summary="A submarine on RK Beach.",
             description="Explore a real submarine to see how its crew lived and worked at sea.",
             source="https://visakhapatnam.ap.gov.in/tourist-place/sub-marine-museum/"),
    ],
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
    # Vijayawada and its surroundings: English Wikipedia, and the NTR district website's tourism pages where named.
    # The Kanaka Durga Temple is added with the temple trips (temple_circuits.py).
    "vijayawada": [
        dict(category="landmarks", slug="prakasam-barrage", name_en="Prakasam Barrage", name_te="ప్రకాశం బ్యారేజి",
             alt_names=["Krishna Barrage", "Prakasham Barrage"],
             summary="The long barrage across the Krishna, which is also a road bridge to Guntur district.",
             description="Built between 1954 and 1957 in place of an older anicut, the barrage is 1,223.5 metres long. It holds back a "
                         "lake on the Krishna and feeds the three canals that run through the city.",
             locality="Vijayawada", latitude=16.5061, longitude=80.605,
             source=WP + "https://en.wikipedia.org/wiki/Prakasam_Barrage; dates: ntr.ap.gov.in/engineering-tourism"),
        dict(category="landmarks", slug="bhavani-island", name_en="Bhavani Island", name_te="భవాని దీవి", alt_names=["Bhavani Dweepam"],
             summary="A large river island in the Krishna, above the Prakasam Barrage, reached by boat.",
             description="The island covers about 130 acres and is looked after by the state's tourism corporation (APTDC). It has "
                         "gardens, mazes and play areas. Ask about boat timings before you go.",
             locality="Vijayawada", latitude=16.52278, longitude=80.573107,
             source=WP + "https://en.wikipedia.org/wiki/Bhavani_Island; boats and APTDC: ntr.ap.gov.in/eco-tourism"),
        dict(category="landmarks", slug="gandhi-hill-vijayawada", name_en="Gandhi Hill", name_te="గాంధీ కొండ",
             alt_names=["Gandhi Hills", "Gandhi Stupa"],
             summary="A hill in the city with a 52-foot stupa in memory of Mahatma Gandhi.",
             description="The stupa was unveiled on 6 October 1968 by Dr. Zakir Husain, then President of India. The district website "
                         "also lists a library, a planetarium and a toy train; check locally which are open.",
             locality="Vijayawada", latitude=16.5198, longitude=80.6168,
             source="NTR district website: https://ntr.ap.gov.in/eco-tourism/; location: https://en.wikipedia.org/wiki/Gandhi_Hill,_Vijayawada"),
        dict(category="landmarks", slug="bapu-museum", name_en="Bapu Museum", name_te="బాపు మ్యూజియం", alt_names=["Victoria Jubilee Museum"],
             summary="The archaeological museum on M. G. Road, known earlier as the Victoria Jubilee Museum.",
             description="Named after the artist and film director Bapu, the museum keeps Buddhist and Hindu sculptures, paintings and "
                         "other finds in a building more than a hundred years old.",
             locality="M. G. Road", latitude=16.508, longitude=80.628,
             source=WP + "https://en.wikipedia.org/wiki/Bapu_Museum,_Vijayawada"),
        dict(category="landmarks", slug="statue-of-social-justice", name_en="Statue of Social Justice (Dr. B. R. Ambedkar Smriti Vanam)",
             name_te="డా. బి.ఆర్. అంబేద్కర్ మహాశిల్పం", alt_names=["Ambedkar Statue", "Ambedkar Smriti Vanam", "Smriti Vanam"],
             summary="A memorial to Dr. B. R. Ambedkar with a 125-foot statue, 206 feet tall with its base.",
             description="The memorial honours Dr. B. R. Ambedkar, who led the drafting of India's Constitution. The statue stands on an "
                         "81-foot base building.",
             locality="Vijayawada", source=WP + "https://en.wikipedia.org/wiki/Statue_of_Social_Justice"),
        dict(category="landmarks", slug="gunadala-matha-shrine", name_en="Gunadala Matha Shrine (St. Mary's Church)",
             name_te="గుణదల మాతా పుణ్యక్షేత్రం", alt_names=["Gunadala Church", "Mary Matha Shrine", "Our Lady of Lourdes Gunadala"],
             summary="A hillside Catholic shrine known for its feast from 9 to 11 February.",
             description="The shrine of Our Lady of Lourdes stands on a rocky hill in Gunadala, with an iron cross at the top reached by "
                         "steps. Large crowds come for the feast every February.",
             locality="Gunadala", latitude=16.52074, longitude=80.65956,
             source="NTR district website: https://ntr.ap.gov.in/religioustourism/; name and location: OpenStreetMap and Wikipedia"),
        dict(category="forts-heritage", slug="akkanna-madanna-caves", name_en="Akkanna Madanna Caves", name_te="అక్కన్న మాదన్న గుహాలయాలు",
             summary="Rock-cut Shiva cave temples of the 7th century, at the foot of Indrakeeladri hill.",
             description="Cut in the time of the Eastern Chalukyas, there is a larger upper cave and a lower one, with a small park of "
                         "old pillars beside them. They are protected by the Archaeological Survey of India.",
             locality="Vijayawada", latitude=16.51388889, longitude=80.60666667,
             source=WP + "https://en.wikipedia.org/wiki/Akkanna_Madanna_Caves"),
        dict(category="forts-heritage", slug="mogalrajapuram-caves", name_en="Mogalrajapuram Caves", name_te="మొఘల్రాజపురం గుహలు",
             alt_names=["Mogalrajpuram Caves"],
             summary="Five rock-cut shrines from about the 5th century, inside the city.",
             description="Only one of the five is in good condition. Figures of Nataraja, Vinayaka and Ardhanarisvara can be made out.",
             locality="Mogalrajpuram", source="NTR district website: https://ntr.ap.gov.in/eco-tourism/"),
        dict(category="forts-heritage", slug="undavalli-caves", name_en="Undavalli Caves", name_te="ఉండవల్లి గుహలు",
             summary="Rock-cut caves of the 4th and 5th centuries in a sandstone hill, across the Krishna in Guntur district.",
             description="Carved mainly in the time of the Vishnukundina kings, the caves lie south-west of Vijayawada and are a protected "
                         "Monument of National Importance.",
             locality="Undavalli", latitude=16.49687, longitude=80.58178, source=WP + "https://en.wikipedia.org/wiki/Undavalli_Caves"),
        dict(category="forts-heritage", slug="kondapalli-fort", name_en="Kondapalli Fort", name_te="కొండపల్లి కోట",
             alt_names=["Kondapalli Kota", "Kondapalli Quilla"],
             summary="A 14th-century hill fort of the Reddi kings, west of Kondapalli town.",
             description="The fort later passed to the Gajapatis, the Nizams and the East India Company. Kondapalli town below is known "
                         "for its painted wooden toys, Kondapalli bommalu.",
             locality="Kondapalli", latitude=16.625283, longitude=80.530667, source=WP + "https://en.wikipedia.org/wiki/Kondapalli_Fort"),
        dict(category="temples", slug="mangalagiri-lakshmi-narasimha-temple", name_en="Lakshmi Narasimha Temple, Mangalagiri",
             name_te="మంగళగిరి శ్రీ లక్ష్మీ నరసింహ స్వామి దేవస్థానం", alt_names=["Mangalagiri Temple", "Panakala Narasimha Swamy"],
             summary="The Narasimha temple at the foot of Mangalagiri hill, with an eleven-storey gopuram 153 feet high.",
             description="One of three Narasimha temples here: this one at the foot of the hill, Panakala Narasimha on the hill, and "
                         "Gandalaya Narasimha at the top.",
             locality="Mangalagiri", latitude=16.4370352, longitude=80.5701012,
             source=WP + "https://en.wikipedia.org/wiki/Lakshmi_Narasimha_Temple,_Mangalagiri"),
        dict(category="landmarks", slug="vijayawada-junction", name_en="Vijayawada Junction railway station",
             name_te="విజయవాడ జంక్షన్", alt_names=["Vijayawada railway station", "BZA"],
             summary="The city's main railway station (station code BZA), where the Chennai, Howrah and New Delhi lines meet.",
             locality="Vijayawada", latitude=16.5184, longitude=80.6195,
             source=WP + "https://en.wikipedia.org/wiki/Vijayawada_Junction_railway_station"),
        dict(category="landmarks", slug="pandit-nehru-bus-station", name_en="Pandit Nehru Bus Station", name_te="పండిట్ నెహ్రూ బస్ స్టేషన్",
             alt_names=["PNBS", "Vijayawada bus stand", "RTC bus stand"],
             summary="The city's main APSRTC bus station, spread over 28 acres, with a separate port for city buses.",
             locality="Krishna Lanka", latitude=16.50888889, longitude=80.61555556,
             source=WP + "https://en.wikipedia.org/wiki/Pandit_Nehru_Bus_Station"),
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
