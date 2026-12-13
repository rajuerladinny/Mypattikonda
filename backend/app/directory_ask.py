"""Ask the directory (Kodigehalli pilot, milestone M9): plain questions in English, Kannada, Telugu or Hindi,
answered only from reviewed listings.

"Which supermarket is open near me?" becomes: groceries, open now, within 3 km of the chosen point.
There is no language model: words are matched against the lists below, so an answer never contains
anything that isn't in a listing. The reply says which filters were used, offers a wider search and,
when nothing matches, says so instead of guessing.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass, field

# category slugs -> words people use, in English, Kannada, Telugu and Hindi. Latin words match at the start
# of a word ("vegetable" matches "vegetables"); Indic words match anywhere, since endings join onto them.
WORDS: dict[tuple[str, ...], tuple[str, ...]] = {
    ("kirana",): ("supermarket", "super market", "grocery", "groceries", "kirana", "general store", "provision",
                  "ದಿನಸಿ", "ಕಿರಾಣಿ", "ಸೂಪರ್ ಮಾರ್ಕೆಟ್", "ಸೂಪರ್‌ಮಾರ್ಕೆಟ್",
                  "కిరాణా", "సూపర్ మార్కెట్", "సూపర్‌మార్కెట్",
                  "किराना", "सुपरमार्केट", "सुपर मार्केट", "परचून"),
    ("auto-repair",): ("mechanic", "garage", "puncture", "tyre", "tire", "bike repair", "car repair", "service centre",
                       "ಮೆಕ್ಯಾನಿಕ್", "ಗ್ಯಾರೇಜ್", "ಪಂಕ್ಚರ್", "ಟೈರ್",
                       "మెకానిక్", "గ్యారేజ్", "పంక్చర్", "టైర్",
                       "मैकेनिक", "मिस्त्री", "गैराज", "पंक्चर", "टायर"),
    ("schools",): ("school", "ಶಾಲೆ", "ಸ್ಕೂಲ್", "పాఠశాల", "స్కూల్", "బడి", "स्कूल", "विद्यालय"),
    ("tuition-preschools",): ("tuition", "preschool", "play school", "playschool", "kindergarten", "coaching",
                              "ಟ್ಯೂಷನ್", "ಪ್ಲೇ ಸ್ಕೂಲ್", "ట్యూషన్", "ప్లే స్కూల్", "ट्यूशन", "कोचिंग", "प्ले स्कूल"),
    ("colleges",): ("college", "ಕಾಲೇಜು", "ಕಾಲೇಜ್", "కళాశాల", "కాలేజ్", "कॉलेज", "महाविद्यालय"),
    ("fruit-veg-flowers",): ("vegetable", "veggies", "fruit", "flower", "ತರಕಾರಿ", "ಹಣ್ಣು", "ಹೂವು", "ಹೂ ಅಂಗಡಿ",
                             "కూరగాయ", "పండ్లు", "పూలు", "सब्ज़ी", "सब्जी", "फल", "फूल"),
    ("restaurants",): ("restaurant", "dinner", "lunch", "breakfast", "tiffin", "eat", "food", "meals", "biryani",
                       "ಊಟ", "ರೆಸ್ಟೋರೆಂಟ್", "ಹೋಟೆಲ್", "ತಿಂಡಿ", "ಡಿನ್ನರ್",
                       "భోజనం", "రెస్టారెంట్", "హోటల్", "టిఫిన్", "డిన్నర్",
                       "रेस्टोरेंट", "रेस्तरां", "खाना", "डिनर", "भोजन", "नाश्ता"),
    ("bakeries",): ("bakery", "bakeries", "cake", "sweet shop", "ಬೇಕರಿ", "బేకరీ", "बेकरी", "मिठाई"),
    ("cafes-juice",): ("cafe", "café", "coffee", "tea", "juice", "chai", "ಕಾಫಿ", "ಟೀ", "ಜ್ಯೂಸ್",
                       "కాఫీ", "టీ", "జ్యూస్", "कॉफी", "चाय", "जूस"),
    ("pharmacies",): ("pharmacy", "chemist", "medical shop", "medicine", "ಔಷಧ", "ಮೆಡಿಕಲ್", "మందుల", "మెడికల్",
                      "दवा", "दवाई", "केमिस्ट", "मेडिकल"),
    ("hospitals",): ("hospital", "clinic", "doctor", "ಆಸ್ಪತ್ರೆ", "ಕ್ಲಿನಿಕ್", "ವೈದ್ಯ", "ఆసుపత్రి", "క్లినిక్", "డాక్టర్",
                     "अस्पताल", "क्लिनिक", "डॉक्टर"),
    ("diagnostic-labs",): ("lab", "diagnostic", "blood test", "scan", "ಲ್ಯಾಬ್", "ల్యాబ్", "लैब", "जांच", "जाँच"),
    ("salons", "beauty-mehendi"): ("salon", "barber", "haircut", "hair cut", "parlour", "parlor", "spa", "beauty",
                                   "ಸಲೂನ್", "ಕ್ಷೌರ", "ಬ್ಯೂಟಿ", "సెలూన్", "బార్బర్", "బ్యూటీ", "सैलून", "नाई", "पार्लर", "ब्यूटी"),
    ("banks-atms",): ("bank", "atm", "ಬ್ಯಾಂಕ್", "ಎಟಿಎಂ", "బ్యాంక్", "ఏటీఎం", "बैंक", "एटीएम"),
    ("insurance",): ("insurance", "ವಿಮೆ", "బీమా", "बीमा"),
    ("gyms-yoga",): ("gym", "yoga", "fitness", "sports academy", "ಜಿಮ್", "ಯೋಗ", "జిమ్", "యోగా", "जिम", "योग"),
    ("veterinary", "pet-care"): ("vet", "veterinary", "pet", "grooming", "ಪಶುವೈದ್ಯ", "ಸಾಕುಪ್ರಾಣಿ", "పశువైద్య",
                                 "పెట్", "पशु", "पालतू", "पेट शॉप"),
    ("places-of-worship", "temples"): ("temple", "church", "mosque", "masjid", "ದೇವಸ್ಥಾನ", "ದೇವಾಲಯ", "ಚರ್ಚ್", "ಮಸೀದಿ",
                                       "గుడి", "దేవాలయం", "చర్చి", "మసీదు", "मंदिर", "चर्च", "मस्जिद"),
    ("parks",): ("park", "playground", "ಉದ್ಯಾನ", "ಪಾರ್ಕ್", "పార్క్", "పార్కు", "पार्क", "खेल का मैदान"),
    ("transport-stops",): ("bus stop", "metro", "auto stand", "ಬಸ್ ನಿಲ್ದಾಣ", "ಮೆಟ್ರೋ", "ಆಟೋ ಸ್ಟ್ಯಾಂಡ್",
                           "బస్ స్టాప్", "మెట్రో", "ఆటో స్టాండ్", "बस स्टॉप", "मेट्रो", "ऑटो स्टैंड"),
    ("apartments",): ("apartment", "gated community", "ಅಪಾರ್ಟ್‌ಮೆಂಟ್", "ಅಪಾರ್ಟ್ಮೆಂಟ್", "అపార్ట్‌మెంట్", "అపార్ట్మెంట్",
                      "अपार्टमेंट", "सोसाइटी"),
    ("pg-stays",): ("pg", "paying guest", "hostel", "ಪಿಜಿ", "పీజీ", "पीजी"),
    ("stationery-gifts",): ("stationery", "gift", "ಸ್ಟೇಷನರಿ", "ಉಡುಗೊರೆ", "స్టేషనరీ", "గిఫ్ట్", "स्टेशनरी", "गिफ्ट", "उपहार"),
    ("clothing", "footwear"): ("clothes", "clothing", "dress", "saree", "footwear", "shoe", "chappal",
                               "ಬಟ್ಟೆ", "ಚಪ್ಪಲಿ", "బట్టలు", "చెప్పులు", "कपड़े", "कपडे", "जूते", "चप्पल"),
    ("malls-entertainment", "cinemas"): ("mall", "cinema", "movie", "theatre", "gaming", "ಮಾಲ್", "ಸಿನಿಮಾ", "మాల్", "సినిమా",
                                         "मॉल", "सिनेमा", "फिल्म"),
    ("hotels-lodges",): ("lodge", "stay", "room for a night", "ಲಾಡ್ಜ್", "లాడ్జ్", "लॉज", "ठहर"),
}
RENT_WORDS = ("flat", "bhk", "for rent", "on rent", "house for rent", "rental", "ಫ್ಲಾಟ್", "ಬಾಡಿಗೆ", "ఫ్లాట్", "అద్దె",
              "फ्लैट", "किराए", "किराये", "किराया")
OPEN_WORDS = ("open", "ತೆರೆದ", "ತೆರೆದಿರುವ", "ಓಪನ್", "తెరిచి", "ఓపెన్", "खुला", "खुली", "खुले")
NEAR_WORDS = ("near", "nearby", "close to", "around", "ಹತ್ತಿರ", "ಸಮೀಪ", "దగ్గర", "సమీప", "पास", "नज़दीक", "नजदीक", "आसपास")
DELIVER_WORDS = ("deliver", "delivery", "home delivery", "ಡೆಲಿವರಿ", "ತಲುಪಿಸ", "డెలివరీ", "డెలివర్", "डिलीवरी", "पहुंचा", "पहुँचा")
WALK_WORDS = ("walk", "walking", "on foot", "ನಡೆದು", "ನಡಿಗೆ", "ನಡೆಯ", "నడిచి", "నడక", "पैदल")
KM = r"(\d+(?:\.\d+)?)\s*(?:km|kms|kilomet(?:er|re)s?|ಕಿಮೀ|ಕಿ\s?ಮೀ|ಕಿಲೋಮೀಟರ್|కిమీ|కి\s?మీ|కిలోమీటర్|किमी|कि\s?मी|किलोमीटर)"
BHK = r"(\d)\s*(?:bhk|ಬಿಎಚ್‌ಕೆ|ಬಿಎಚ್ಕೆ|బీహెచ్‌కే|బిహెచ్‌కె|बीएचके)"

WALK_KM = 1.0  # "walk for dinner": straight-line distance, labelled as such
NEAR_KM = 3.0  # the pilot's core radius
MAX_KM = 5.0


def _norm(text: str) -> str:
    """Lower case, Indian-script digits as 0-9, dots inside "K.M." dropped, spaces tidied."""
    out = []
    for c in text.casefold():
        if c.isdigit() and not c.isascii():
            out.append(str(unicodedata.digit(c, 0)))
        else:
            out.append(c)
    text = "".join(out).replace(".", " ").replace("?", " ").replace(",", " ")
    return " " + " ".join(text.split()) + " "


def _has(text: str, words: tuple[str, ...]) -> bool:
    for w in words:
        w = w.casefold()
        if w.isascii():
            # Short words must be whole ("pet" is not "petrol", "lab" not "label"), plurals allowed.
            tail = r"(?:s|es)?(?![a-z])" if len(w) <= 4 else ""
            if re.search(r"(?<![a-z])" + re.escape(w) + tail, text):
                return True
        elif w in text:
            return True
    return False


@dataclass
class Parsed:
    categories: list[str] = field(default_factory=list)
    suggested: bool = False
    open_now: bool = False
    near: bool = False
    delivers: bool = False
    walk: bool = False
    rent: bool = False
    bedrooms: int | None = None
    radius_km: float | None = None

    def filters(self) -> list[str]:
        """Codes for what was understood; the page shows each as a chip in the reader's language."""
        out = [f"category:{c}" for c in self.categories]
        if self.rent:
            out.append("rent")
        if self.bedrooms:
            out.append(f"bedrooms:{self.bedrooms}")
        if self.open_now:
            out.append("open_now")
        if self.delivers:
            out.append("delivers")
        if self.radius_km is not None:
            out.append(f"within_km:{self.radius_km:g}")
        if self.walk:
            out.append("walk")
        return out


# A conservative nearest-neighbour classifier for misspelt single-word categories.
# The labelled vocabulary stays local. A tie or weak match returns no suggestion.
def _grams(word: str) -> set[str]:
    padded = "^" + word + "$"
    return {padded[i:i+2] for i in range(len(padded)-1)}


_EXAMPLES = [(cats, _grams(w.casefold())) for cats, words in WORDS.items()
             for w in words if len(w) >= 6 and " " not in w]


def _closest(text: str) -> tuple[str, ...]:
    scores: dict[tuple[str, ...], float] = {}
    for token in text.split():
        if len(token) < 6:
            continue
        grams = _grams(token)
        for cats, example in _EXAMPLES:
            score = 2 * len(grams & example) / (len(grams) + len(example))
            scores[cats] = max(scores.get(cats, 0), score)
    ranked = sorted(scores, key=scores.get, reverse=True)
    if ranked and scores[ranked[0]] >= 0.78 and (len(ranked) == 1 or scores[ranked[0]] - scores[ranked[1]] >= 0.1):
        return ranked[0]
    return ()


def parse(question: str) -> Parsed:
    text = _norm(question)
    p = Parsed()
    km = re.search(KM, text)
    bhk = re.search(BHK, text)
    p.rent = bool(bhk) or _has(text, RENT_WORDS)
    p.bedrooms = int(bhk.group(1)) if bhk else None
    for cats, words in WORDS.items():
        if _has(text, words):
            p.categories.extend(c for c in cats if c not in p.categories)
    if not p.categories and not p.rent:
        p.categories.extend(_closest(text))
        p.suggested = bool(p.categories)
    if p.rent:  # "flats near Kodigehalli" is about rentals, not apartment listings
        p.categories = [c for c in p.categories if c not in ("apartments", "hotels-lodges")]
    if "apartments" in p.categories and len(p.categories) > 1:  # "schools near my apartment": a place, not the target
        p.categories.remove("apartments")
    p.open_now = _has(text, OPEN_WORDS) or (" now " in text) or ("ಈಗ" in text) or ("ఇప్పుడు" in text) or ("अभी" in text)
    p.delivers = _has(text, DELIVER_WORDS)
    p.walk = _has(text, WALK_WORDS)
    p.near = _has(text, NEAR_WORDS) or p.walk
    if km:
        p.radius_km = min(float(km.group(1)), MAX_KM) or None
    elif p.walk:
        p.radius_km = WALK_KM
    elif p.near:
        p.radius_km = NEAR_KM
    return p
