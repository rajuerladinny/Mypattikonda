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

from . import city_days
from .pilot import PILOT

from .visit_content import DESTINATIONS, FORTS

WP = "Wikipedia: "
DT = "Visakhapatnam district website: https://visakhapatnam.ap.gov.in/"


def _from(items: list[dict], slug: str) -> dict:
    """A checked entry already written for Pattikonda's "places to visit", reused in its own town."""
    return dict(next(d for d in items if d["slug"] == slug))


LANDMARKS: dict[str, list[dict]] = {
    "hyderabad": [
        dict(category="forts-heritage", slug="charminar",
             name_en="Charminar", name_te="చార్మినార్", locality="Hyderabad", latitude=17.36159, longitude=78.47468,
             summary="A four-minaret monument in the Old City.",
             description="Muhammad Quli Qutb Shah built Charminar in 1591. Look for the four arches below its towers.",
             source="https://hyderabad.telangana.gov.in/tourist-place/charminar/; location: Overture Maps"),
        dict(category="forts-heritage", slug="golconda-fort",
             name_en="Golconda Fort", name_te="గోల్కొండ కోట", locality="Hyderabad", latitude=17.3834, longitude=78.401,
             summary="A hill fortress in western Hyderabad.",
             description="Follow the fortifications up the hill for a view across the city.",
             source="https://hyderabad.telangana.gov.in/tourist-place/golconda-fort/; location: OpenStreetMap"),
        dict(category="temples", slug="birla-mandir",
             name_en="Birla Mandir", name_te="బిర్లా మందిరం", locality="Hyderabad", latitude=17.40568, longitude=78.46928,
             summary="A hilltop temple dedicated to Venkateswara.",
             description="The temple stands on Kala Pahad, south of Hussain Sagar.",
             source="https://hyderabad.telangana.gov.in/tourist-place/birla-mandir/; location: OpenStreetMap"),
        dict(category="sightseeing", slug="salarjung-museum",
             name_en="Salar Jung Museum", name_te="సాలార్ జంగ్ మ్యూజియం", locality="Hyderabad", latitude=17.37161, longitude=78.48027,
             summary="An art collection on the south bank of the Musi.",
             description="Look for the Veiled Rebecca, a marble sculpture with a veil carved into the stone.",
             source="https://hyderabad.telangana.gov.in/tourist-place/salarjung-museum/; location: Overture Maps"),
        dict(category="sightseeing", slug="hussain-sagar-lake",
             name_en="Hussain Sagar Lake", name_te="హుస్సేన్ సాగర్ సరస్సు", locality="Hyderabad", latitude=17.42219, longitude=78.47443,
             summary="A lake with a standing Buddha statue.",
             description="Pair a view of the statue with a walk in Lumbini Park by the lake.",
             source="https://hyderabad.telangana.gov.in/tourist-place/hussain-sagar-lake/; location: Overture Maps"),
        dict(category="sightseeing", slug="ntr-gardens",
             name_en="NTR Gardens", name_te="ఎన్టీఆర్ గార్డెన్స్", locality="Hyderabad", latitude=17.41238, longitude=78.46811,
             summary="Gardens near Hussain Sagar.",
             description="The flower beds and play area make this a stop for families on a lake visit.",
             source="https://hyderabad.telangana.gov.in/tourist-place/ntr-gardens/; location: OpenStreetMap"),
        dict(category="forts-heritage", slug="chowmahalla-palace",
             name_en="Chowmahalla Palace", name_te="చౌమహల్లా ప్యాలెస్", locality="Hyderabad", latitude=17.35938, longitude=78.47179,
             summary="A former seat of the Nizams.",
             description="The southern courtyard brings together four palaces. Allow time for the courtyards as well as the halls.",
             source="https://hyderabad.telangana.gov.in/tourist-place/chowmahalla-palace/; location: OpenStreetMap"),
        dict(category="sightseeing", slug="nehru-zoological-park",
             name_en="Nehru Zoological Park", name_te="నెహ్రూ జంతు ప్రదర్శనశాల", locality="Hyderabad", latitude=17.35065, longitude=78.45173,
             summary="A wildlife park in Hyderabad.",
             description="Plan a separate outing for the zoo so there is time to explore the animal enclosures.",
             source="https://hyderabad.telangana.gov.in/tourist-place/nehru-zoological-park/; location: Overture Maps"),
        dict(category="forts-heritage", slug="qutub-shahi-tombs",
             name_en="Qutb Shahi Tombs", name_te="కుతుబ్ షాహీ సమాధులు", locality="Hyderabad", latitude=17.39737, longitude=78.40016,
             summary="The tombs of the Golconda kings, near the fort.",
             description="They stand on a raised platform about a kilometre north of Golconda Fort's Banjara Darwaza. "
                         "Built in grey granite with stucco work, in a mix of Persian, Pathan and Hindu styles.",
             source="https://hyderabad.telangana.gov.in/tourist-place/qutub-shahi-tombs/; location: OpenStreetMap"),
        dict(category="forts-heritage", slug="paigah-tombs",
             name_en="Paigah Tombs", name_te="పైగా సమాధులు", locality="Hyderabad", latitude=17.34389, longitude=78.50412,
             summary="The tombs of the Paigah nobles.",
             description="The Paigah family were among the most powerful nobles of Hyderabad State in the 18th century, with their own court and palaces.",
             source="https://hyderabad.telangana.gov.in/tourist-place/paigah-tombs/; location: Overture Maps"),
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
    # Facts: the district website's tourism pages (read on 23 Dec 2026) and Wikipedia. Positions: OpenStreetMap or
    # Wikipedia; left empty where neither gave one. Fees and timings on the district pages are old, so none are shown.
    "visakhapatnam": [
        dict(category="sightseeing", slug="ramakrishna-beach", name_en="Ramakrishna Beach (RK Beach)", name_te="రామకృష్ణ బీచ్ (ఆర్కే బీచ్)",
             alt_names=["RK Beach", "Beach Road", "Vizag beach"],
             summary="The city's best-known beach, on Beach Road, named after the Ramakrishna Mission ashram that overlooks it.",
             description="The ashram was built in 1938. The submarine museum, the Victory at Sea memorial and the Kali temple are on the "
                         "same stretch of Beach Road.",
             locality="Beach Road", latitude=17.71134, longitude=83.3183, source=DT + "tourism/; location: OpenStreetMap"),
        dict(category="sightseeing", slug="submarine-museum", name_en="INS Kursura Submarine Museum",
             name_te="ఐఎన్‌ఎస్ కుర్సురా జలాంతర్గామి మ్యూజియం", alt_names=["Kursura", "Submarine Museum", "Vizag submarine"],
             summary="A real Indian Navy submarine, now a museum on the sands of RK Beach.",
             description="INS Kursura was retired in 2001 and set up on the beach road as a museum. The district website calls it the "
                         "first of its kind in Asia.",
             locality="Beach Road", latitude=17.71711, longitude=83.32983,
             source=DT + "tourist-place/sub-marine-museum/; location: OpenStreetMap"),
        dict(category="sightseeing", slug="tu-142-aircraft-museum", name_en="TU 142 Aircraft Museum", name_te="టీయూ 142 విమాన మ్యూజియం",
             alt_names=["Aircraft Museum", "TU-142"],
             summary="An Indian Navy TU-142M aircraft, now a museum opposite the submarine on Beach Road.",
             description="An exhibition hall shows the aircraft's equipment, such as an engine, a propeller and a survival kit, before you "
                         "see the aircraft itself.",
             locality="Beach Road", source=DT + "tourist-place/aircraft-musuem-tu142-aircraft/"),
        dict(category="sightseeing", slug="victory-at-sea-memorial", name_en="Victory at Sea War Memorial", name_te="విక్టరీ ఎట్ సీ యుద్ధ స్మారకం",
             alt_names=["War Memorial Vizag"],
             summary="A memorial on Beach Road to the Indian Navy's victory at sea in 1971.",
             description="It was built in 1996 by the Eastern Naval Command.",
             locality="Beach Road", source=DT + "tourism/"),
        dict(category="sightseeing", slug="visakha-museum", name_en="Visakha Museum", name_te="విశాఖ మ్యూజియం",
             summary="A museum of the city's history and culture, opened in 1991.",
             locality="Beach Road", source=DT + "tourism/"),
        dict(category="sightseeing", slug="kailasagiri", name_en="Kailasagiri", name_te="కైలాసగిరి", alt_names=["Kailasagiri Park", "Kailasagiri Hill"],
             summary="A hilltop park above the sea with giant statues of Shiva and Parvati and wide views of the coast.",
             description="The park covers about 350 acres of the hill.",
             locality="Kailasagiri", latitude=17.74925, longitude=83.34176, source=DT + "tourism/; location: OpenStreetMap"),
        dict(category="sightseeing", slug="vuda-park", name_en="VUDA Park", name_te="వుడా పార్క్", alt_names=["VMRDA Park"],
             summary="A large seaside park on Beach Road with lawns and play areas.",
             locality="Beach Road", latitude=17.7239, longitude=83.34056, source=DT + "tourism/; location: OpenStreetMap"),
        dict(category="sightseeing", slug="rushikonda-beach", name_en="Rushikonda Beach", name_te="రుషికొండ బీచ్", alt_names=["Rishikonda Beach"],
             summary="A golden beach about 8 km from the city, known for swimming and wind surfing.",
             description="The sea can be rough. Ask locally where it is safe before you go into the water.",
             locality="Rushikonda", source=DT + "tourism/"),
        dict(category="sightseeing", slug="yarada-beach", name_en="Yarada Beach", name_te="యారాడ బీచ్",
             summary="A quiet beach with hills on three sides and the Bay of Bengal on the fourth.",
             locality="Yarada", source=DT + "tourism/ and " + "https://visakhapatnam.ap.gov.in/te/ (Tourism)"),
        dict(category="sightseeing", slug="dolphins-nose", name_en="Dolphin's Nose", name_te="డాల్ఫిన్స్ నోస్", alt_names=["Dolphin Nose", "Dolphin Hill"],
             summary="The rocky headland south of the harbour, shaped like a dolphin's nose, with a lighthouse that guides ships.",
             locality="Visakhapatnam", source=DT + "tourism/"),
        dict(category="sightseeing", slug="ross-hill", name_en="Ross Hill Church", name_te="రాస్ హిల్ చర్చి", alt_names=["Ross Hill", "Our Lady of Ross Hill"],
             summary="A Catholic church on a hill by the harbour. The next two hills have a mosque with a saint's tomb, and a Venkateswara temple.",
             locality="One Town", latitude=17.69044, longitude=83.28706, source=DT + "tourism/; location: OpenStreetMap"),
        dict(category="sightseeing", slug="visakhapatnam-zoo", name_en="Indira Gandhi Zoological Park (Vizag Zoo)",
             name_te="ఇందిరా గాంధీ జంతుప్రదర్శనశాల", alt_names=["Vizag Zoo", "Visakhapatnam Zoo"],
             summary="A 625-acre zoo beside the Kambalakonda forest, open since 1977.",
             description="It has gates on the national highway near Yendada and on Beach Road at Sagar Nagar. Wikipedia says it is closed "
                         "on Mondays; check before you go.",
             locality="Yendada", latitude=17.7691, longitude=83.35, source=WP + "https://en.wikipedia.org/wiki/Indira_Gandhi_Zoological_Park"),
        dict(category="sightseeing", slug="kambalakonda", name_en="Kambalakonda Eco Tourism Park", name_te="కంబలకొండ ఎకో టూరిజం పార్క్",
             alt_names=["Kambalakonda Wildlife Sanctuary"],
             summary="A forest sanctuary at the edge of the city, with walking trails, spotted deer and a small lake.",
             description="The sanctuary covers about 71 square kilometres, across the highway from the zoo. Treks go with a guide; ask at "
                         "the gate a day before.",
             locality="Yendada", source=DT + "eco-tourism/"),
        dict(category="sightseeing", slug="mudasarlova-park", name_en="Mudasarlova Park and Reservoir", name_te="ముడసర్లోవ పార్క్",
             summary="A park beside the Mudasarlova reservoir, in a valley about 10 km from the city.",
             description="The reservoir has supplied drinking water to the city. It also has a floating solar power plant.",
             locality="Mudasarlova", latitude=17.76309, longitude=83.29967,
             source=DT + "tourism/ and https://en.wikipedia.org/wiki/Mudasarlova_Reservoir; location: OpenStreetMap"),
        dict(category="forts-heritage", slug="thotlakonda", name_en="Thotlakonda Buddhist Complex", name_te="తొట్లకొండ", alt_names=["Totlakonda"],
             summary="The remains of a Buddhist monastery on a hill above the sea, about 15 km from the city.",
             description="The name means the hill of rock-cut cisterns, which are still to be seen. The hill is about 128 metres high.",
             locality="Thotlakonda", latitude=17.82639, longitude=83.40944,
             source=WP + "https://en.wikipedia.org/wiki/Thotlakonda and " + DT + "tourism/"),
        dict(category="forts-heritage", slug="bavikonda", name_en="Bavikonda Buddhist Complex", name_te="బావికొండ",
             summary="Ruins of a Buddhist monastery from about the 3rd century BCE, on a hill about 16 km from the city.",
             description="The name means the hill of wells. Relic caskets, coins, pottery and inscriptions were found here.",
             locality="Bavikonda", latitude=17.81722, longitude=83.39083, source=WP + "https://en.wikipedia.org/wiki/Bavikonda"),
        dict(category="sightseeing", slug="erra-matti-dibbalu", name_en="Erra Matti Dibbalu (Red Sand Hills)", name_te="ఎర్రమట్టి దిబ్బలు",
             alt_names=["Red Sand Hills", "Red Sand Dunes"],
             summary="Red sand hills by the sea towards Bheemili, a National Geological Monument.",
             locality="Bheemunipatnam", latitude=17.87495, longitude=83.4316, source=WP + "https://en.wikipedia.org/wiki/Erra_Matti_Dibbalu"),
        dict(category="landmarks", slug="visakhapatnam-railway-station", name_en="Visakhapatnam Junction railway station",
             name_te="విశాఖపట్నం జంక్షన్ రైల్వే స్టేషను", alt_names=["Vizag railway station", "VSKP"],
             summary="The city's main railway station (station code VSKP).",
             locality="Visakhapatnam", latitude=17.7221, longitude=83.2897,
             source=WP + "https://en.wikipedia.org/wiki/Visakhapatnam_railway_station"),
        dict(category="landmarks", slug="dwaraka-bus-station", name_en="Dwaraka Bus Station (RTC Complex)", name_te="ద్వారకా బస్ స్టేషన్",
             alt_names=["RTC Complex", "APSRTC Complex", "Vizag bus stand"],
             summary="The city's main APSRTC bus station, usually called the RTC Complex.",
             locality="Dwaraka Nagar", latitude=17.72385, longitude=83.30697,
             source=WP + "https://en.wikipedia.org/wiki/Dwaraka_bus_station; location: OpenStreetMap"),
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
    # Beside Delhi: English pages with Hindi names, where a name is written in Hindi. Positions are also in
    # data/city-days/gurugram.json, which measures the roads between them. Left out: Kingdom of Dreams (reported as not operating normally).
    "gurugram": [
        dict(category="temples", slug="sheetla-mata-temple-gurugram", name_en="Sheetla Mata temple", name_te="शीतला माता मंदिर",
             alt_names=["Sheetla Mata Mandir", "Sheetala Devi temple", "Shitla Mata"],
             summary="The temple of Goddess Sheetla, among the best known in this region.",
             description="Big fairs are held here twice a year, in the months of Chaitra and Ashadh.",
             locality="Sector 5", latitude=28.478212, longitude=77.030803,
             source="Haryana Tourism: https://haryanatourism.gov.in/places_of_interest/sheetala-devi-temple/; location: OpenStreetMap"),
        dict(category="sightseeing", slug="museo-camera", name_en="Museo Camera", name_te=None, alt_names=["Camera museum", "Photography museum"],
             summary="A museum of photography with three floors of cameras and pictures.",
             description="Tickets were ₹200, or ₹300 for visitors from abroad, and an audio guide ₹150, on the museum's website in December 2026.",
             locality="Sector 28", latitude=28.469472, longitude=77.080202,
             source="Museo Camera: https://www.museocamera.org/visits; location: OpenStreetMap"),
        dict(category="sightseeing", slug="leisure-valley-park", name_en="Leisure Valley Park", name_te=None, alt_names=["Leisure Valley"],
             summary="A large open park, close to the Sector 29 restaurants.",
             locality="Sector 29", latitude=28.469594, longitude=77.066339, source="OpenStreetMap way 24501701"),
        dict(category="sightseeing", slug="cyber-hub", name_en="Cyber Hub", name_te=None, alt_names=["DLF Cyber Hub", "Cyberhub"],
             summary="Restaurants and cafés around an open plaza, near the Cyber City metro station. Best in the evening.",
             locality="DLF Cyber City", latitude=28.496295, longitude=77.089192, source="OpenStreetMap node 5350937424"),
        dict(category="sightseeing", slug="aravalli-biodiversity-park", name_en="Aravalli Biodiversity Park", name_te=None,
             summary="A green park on the Aravalli side of the city.",
             locality="Nathupur", latitude=28.488401, longitude=77.101212, source="Overture Maps"),
        dict(category="sightseeing", slug="sultanpur-national-park", name_en="Sultanpur bird sanctuary", name_te="सुल्तानपुर पक्षी अभयारण्य",
             alt_names=["Sultanpur National Park", "Sultanpur lake"],
             summary="Migratory birds spend the winter at this lake, which has four watch towers.",
             description="There are toilets and drinking water. Take binoculars, and go early in the morning.",
             locality="Farrukhnagar road", latitude=28.468107, longitude=76.891841,
             source="Haryana Tourism: https://haryanatourism.gov.in/places_of_interest/sultanpur-bird-sanctuary/; location: OpenStreetMap (the gate)"),
        dict(category="forts-heritage", slug="farrukhnagar-stepwell", name_en="Stepwell of Ghaus Ali Shah", name_te=None,
             alt_names=["Baoli Ghaus Ali Shah", "Farrukhnagar baoli"],
             summary="An old stone stepwell in Farrukhnagar, shaped like a Turkish bath.",
             description="Ghaus Ali Shah was a local chief in the reign of the Mughal emperor Farrukh Siyar.",
             locality="Farrukhnagar", latitude=28.450164, longitude=76.825879,
             source="Haryana Tourism: https://haryanatourism.gov.in/places_of_interest/baoli-ghaus-ali-shah/; location: OpenStreetMap"),
        dict(category="forts-heritage", slug="sheesh-mahal-farrukhnagar", name_en="Sheesh Mahal", name_te="शीश महल", alt_names=["Shish Mahal", "Farrukhnagar palace"],
             summary="Faujdar Khan built this palace in 1733, with mirrors set in its wooden ceiling.",
             locality="Farrukhnagar", latitude=28.447208, longitude=76.82282,
             source="Haryana Tourism: https://haryanatourism.gov.in/places_of_interest/shish-mahal/; location: OpenStreetMap"),
        dict(category="sightseeing", slug="heritage-transport-museum", name_en="Heritage Transport Museum", name_te=None, alt_names=["Transport museum", "Taoru museum"],
             summary="A museum of old cars, trains, planes and carts, on the Taoru road.",
             description="Tickets were ₹500, or ₹250 for children under 12 and for students with an ID card, on the museum's website in December 2026. "
                         "Children under 3 went in free.",
             locality="Bilaspur–Taoru road", latitude=28.253046, longitude=76.92434,
             source="Heritage Transport Museum: https://heritagetransportmuseum.org/; location: OpenStreetMap"),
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


def _checked_details(town: str) -> None:
    """The road distance (data/city-days) and the source as a link, for a town whose sources are written "name: address; more"."""
    roads = (city_days.of(town) or {}).get("from", {})
    for x in LANDMARKS[town]:
        name, _, url = x["source"].split("; ")[0].partition(": http")
        x["travel"] = {"road_km": round(roads[x["slug"]][0]), "sources": [{"title": name, "url": "http" + url if url else None}]}


_checked_details("gurugram")


MAP_DRAFT = "OpenStreetMap contributors (ODbL)"  # how app/osm_import.py signs the drafts it adds


def seed(db: Session) -> None:
    """Add each town's landmarks if they're missing (never overwrites editors' changes). One added earlier without a map
    position gets the position listed here, so it can be sorted by distance."""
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
                if category is None:
                    continue
                if there := db.scalar(select(Place).where(Place.slug == data["slug"])):
                    if there.status == "draft" and not data.get("draft") and (there.source or "").startswith(MAP_DRAFT):
                        # The weekly map import (app/autofill.py) was here first: its unchecked draft becomes this page.
                        data.pop("draft", None)
                        for field, value in {**data, "category": category, "status": "published"}.items():
                            setattr(there, field, value)
                        continue
                    if there.latitude is None and there.longitude is None and data.get("latitude"):
                        there.latitude, there.longitude = data["latitude"], data["longitude"]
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
