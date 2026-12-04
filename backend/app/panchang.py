"""The Telugu and Kannada calendar day (panchangam): tithi, nakshatra, yoga, karana, lunar month,
paksha and the year's name (samvatsara), with the time each one ends.

No outside data or library: the sun's and moon's positions come from the standard formulas in Jean
Meeus, *Astronomical Algorithms* (2nd ed.): chapter 25 for the sun (about 0.01°) and chapter 47 for the
moon (about 10"). Times are good to a minute or two; printed panchangams differ among themselves by
a few minutes, so the page says to follow the local priest's calendar for rituals.

Conventions (those of most Telugu and Kannada calendars):
- The day's tithi, nakshatra, yoga and karana are the ones running at **local sunrise**.
- Months are **amanta** (a month ends at the new moon), named by the sidereal sign the sun is in at the
  new moon that starts it (sun in Meena -> Chaitra). A month in which the sun enters no new sign is
  **adhika** (extra) and takes the next month's name.
- Sidereal positions use the **Lahiri (Chitrapaksha)** ayanamsa, India's official one.
- The year (samvatsara) is from the 60-year cycle starting at Ugadi (Chaitra shukla pratipada).

Nothing here is advice; it is the same arithmetic printed calendars use.
"""

from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from math import cos, floor, radians, sin

from . import suntimes

IST = suntimes.IST

# ---------- names (English, Telugu, Kannada) ----------

TITHI = [("Pratipada", "పాడ్యమి", "ಪಾಡ್ಯ"), ("Dvitiya", "విదియ", "ಬಿದಿಗೆ"), ("Tritiya", "తదియ", "ತದಿಗೆ"),
         ("Chaturthi", "చవితి", "ಚೌತಿ"), ("Panchami", "పంచమి", "ಪಂಚಮಿ"), ("Shashthi", "షష్ఠి", "ಷಷ್ಠಿ"),
         ("Saptami", "సప్తమి", "ಸಪ್ತಮಿ"), ("Ashtami", "అష్టమి", "ಅಷ್ಟಮಿ"), ("Navami", "నవమి", "ನವಮಿ"),
         ("Dashami", "దశమి", "ದಶಮಿ"), ("Ekadashi", "ఏకాదశి", "ಏಕಾದಶಿ"), ("Dvadashi", "ద్వాదశి", "ದ್ವಾದಶಿ"),
         ("Trayodashi", "త్రయోదశి", "ತ್ರಯೋದಶಿ"), ("Chaturdashi", "చతుర్దశి", "ಚತುರ್ದಶಿ")]
PURNIMA = ("Purnima", "పౌర్ణమి", "ಹುಣ್ಣಿಮೆ")
AMAVASYA = ("Amavasya", "అమావాస్య", "ಅಮಾವಾಸ್ಯೆ")
PAKSHA = [("Shukla", "శుక్ల", "ಶುಕ್ಲ"), ("Krishna", "కృష్ణ", "ಕೃಷ್ಣ")]
NAKSHATRA = [("Ashwini", "అశ్విని", "ಅಶ್ವಿನಿ"), ("Bharani", "భరణి", "ಭರಣಿ"), ("Krittika", "కృత్తిక", "ಕೃತ್ತಿಕಾ"),
             ("Rohini", "రోహిణి", "ರೋಹಿಣಿ"), ("Mrigashira", "మృగశిర", "ಮೃಗಶಿರ"), ("Ardra", "ఆర్ద్ర", "ಆರ್ದ್ರಾ"),
             ("Punarvasu", "పునర్వసు", "ಪುನರ್ವಸು"), ("Pushya", "పుష్యమి", "ಪುಷ್ಯ"), ("Ashlesha", "ఆశ్లేష", "ಆಶ್ಲೇಷ"),
             ("Magha", "మఖ", "ಮಖಾ"), ("Purva Phalguni", "పుబ్బ", "ಪೂರ್ವ ಫಲ್ಗುಣಿ"), ("Uttara Phalguni", "ఉత్తర", "ಉತ್ತರ ಫಲ್ಗುಣಿ"),
             ("Hasta", "హస్త", "ಹಸ್ತ"), ("Chitra", "చిత్త", "ಚಿತ್ರಾ"), ("Swati", "స్వాతి", "ಸ್ವಾತಿ"),
             ("Vishakha", "విశాఖ", "ವಿಶಾಖ"), ("Anuradha", "అనూరాధ", "ಅನುರಾಧ"), ("Jyeshtha", "జ్యేష్ఠ", "ಜ್ಯೇಷ್ಠ"),
             ("Mula", "మూల", "ಮೂಲ"), ("Purva Ashadha", "పూర్వాషాఢ", "ಪೂರ್ವಾಷಾಢ"), ("Uttara Ashadha", "ఉత్తరాషాఢ", "ಉತ್ತರಾಷಾಢ"),
             ("Shravana", "శ్రవణం", "ಶ್ರವಣ"), ("Dhanishtha", "ధనిష్ఠ", "ಧನಿಷ್ಠ"), ("Shatabhisha", "శతభిషం", "ಶತಭಿಷ"),
             ("Purva Bhadrapada", "పూర్వాభాద్ర", "ಪೂರ್ವಾಭಾದ್ರ"), ("Uttara Bhadrapada", "ఉత్తరాభాద్ర", "ಉತ್ತರಾಭಾದ್ರ"),
             ("Revati", "రేవతి", "ರೇವತಿ")]
YOGA = [("Vishkambha", "విష్కంభ", "ವಿಷ್ಕಂಭ"), ("Priti", "ప్రీతి", "ಪ್ರೀತಿ"), ("Ayushman", "ఆయుష్మాన్", "ಆಯುಷ್ಮಾನ್"),
        ("Saubhagya", "సౌభాగ్య", "ಸೌಭಾಗ್ಯ"), ("Shobhana", "శోభన", "ಶೋಭನ"), ("Atiganda", "అతిగండ", "ಅತಿಗಂಡ"),
        ("Sukarma", "సుకర్మ", "ಸುಕರ್ಮ"), ("Dhriti", "ధృతి", "ಧೃತಿ"), ("Shula", "శూల", "ಶೂಲ"), ("Ganda", "గండ", "ಗಂಡ"),
        ("Vriddhi", "వృద్ధి", "ವೃದ್ಧಿ"), ("Dhruva", "ధ్రువ", "ಧ್ರುವ"), ("Vyaghata", "వ్యాఘాత", "ವ್ಯಾಘಾತ"),
        ("Harshana", "హర్షణ", "ಹರ್ಷಣ"), ("Vajra", "వజ్ర", "ವಜ್ರ"), ("Siddhi", "సిద్ధి", "ಸಿದ್ಧಿ"),
        ("Vyatipata", "వ్యతీపాత", "ವ್ಯತೀಪಾತ"), ("Variyan", "వరీయాన్", "ವರೀಯಾನ್"), ("Parigha", "పరిఘ", "ಪರಿಘ"),
        ("Shiva", "శివ", "ಶಿವ"), ("Siddha", "సిద్ధ", "ಸಿದ್ಧ"), ("Sadhya", "సాధ్య", "ಸಾಧ್ಯ"), ("Shubha", "శుభ", "ಶುಭ"),
        ("Shukla", "శుక్ల", "ಶುಕ್ಲ"), ("Brahma", "బ్రహ్మ", "ಬ್ರಹ್ಮ"), ("Indra", "ఐంద్ర", "ಐಂದ್ರ"), ("Vaidhriti", "వైధృతి", "ವೈಧೃತಿ")]
KARANA_MOVING = [("Bava", "బవ", "ಬವ"), ("Balava", "బాలవ", "ಬಾಲವ"), ("Kaulava", "కౌలవ", "ಕೌಲವ"), ("Taitila", "తైతిల", "ತೈತಿಲ"),
                 ("Garaja", "గరజి", "ಗರಜ"), ("Vanija", "వణిజ", "ವಣಿಜ"), ("Vishti", "విష్టి (భద్ర)", "ವಿಷ್ಟಿ")]
KARANA_FIXED = {0: ("Kimstughna", "కింస్తుఘ్నం", "ಕಿಂಸ್ತುಘ್ನ"), 57: ("Shakuni", "శకుని", "ಶಕುನಿ"),
                58: ("Chatushpada", "చతుష్పాత్", "ಚತುಷ್ಪಾದ"), 59: ("Naga", "నాగవం", "ನಾಗ")}
MASA = [("Chaitra", "చైత్రం", "ಚೈತ್ರ"), ("Vaishakha", "వైశాఖం", "ವೈಶಾಖ"), ("Jyeshtha", "జ్యేష్ఠం", "ಜ್ಯೇಷ್ಠ"),
        ("Ashadha", "ఆషాఢం", "ಆಷಾಢ"), ("Shravana", "శ్రావణం", "ಶ್ರಾವಣ"), ("Bhadrapada", "భాద్రపదం", "ಭಾದ್ರಪದ"),
        ("Ashvayuja", "ఆశ్వయుజం", "ಆಶ್ವಯುಜ"), ("Kartika", "కార్తీకం", "ಕಾರ್ತಿಕ"), ("Margashira", "మార్గశిరం", "ಮಾರ್ಗಶಿರ"),
        ("Pushya", "పుష్యం", "ಪುಷ್ಯ"), ("Magha", "మాఘం", "ಮಾಘ"), ("Phalguna", "ఫాల్గుణం", "ಫಾಲ್ಗುಣ")]
ADHIKA = ("Adhika", "అధిక", "ಅಧಿಕ")
VARA = [("Monday", "సోమవారం", "ಸೋಮವಾರ"), ("Tuesday", "మంగళవారం", "ಮಂಗಳವಾರ"), ("Wednesday", "బుధవారం", "ಬುಧವಾರ"),
        ("Thursday", "గురువారం", "ಗುರುವಾರ"), ("Friday", "శుక్రవారం", "ಶುಕ್ರವಾರ"), ("Saturday", "శనివారం", "ಶನಿವಾರ"),
        ("Sunday", "ఆదివారం", "ಭಾನುವಾರ")]
SAMVATSARA_EN = ("Prabhava Vibhava Shukla Pramoduta Prajotpatti Angirasa Shrimukha Bhava Yuva Dhatu Ishvara Bahudhanya "
                 "Pramathi Vikrama Vrisha Chitrabhanu Svabhanu Tarana Parthiva Vyaya Sarvajit Sarvadhari Virodhi Vikriti "
                 "Khara Nandana Vijaya Jaya Manmatha Durmukhi Hevilambi Vilambi Vikari Sharvari Plava Shubhakritu "
                 "Shobhakritu Krodhi Vishvavasu Parabhava Plavanga Kilaka Saumya Sadharana Virodhikritu Paridhavi "
                 "Pramadicha Ananda Rakshasa Nala Pingala Kalayukti Siddharthi Raudri Durmati Dundubhi Rudhirodgari "
                 "Raktakshi Krodhana Akshaya").split()
SAMVATSARA_TE = ("ప్రభవ విభవ శుక్ల ప్రమోదూత ప్రజోత్పత్తి ఆంగీరస శ్రీముఖ భావ యువ ధాత ఈశ్వర బహుధాన్య ప్రమాది విక్రమ వృష "
                 "చిత్రభాను స్వభాను తారణ పార్థివ వ్యయ సర్వజిత్ సర్వధారి విరోధి వికృతి ఖర నందన విజయ జయ మన్మథ దుర్ముఖి "
                 "హేవిళంబి విళంబి వికారి శార్వరి ప్లవ శుభకృత్ శోభకృత్ క్రోధి విశ్వావసు పరాభవ ప్లవంగ కీలక సౌమ్య సాధారణ "
                 "విరోధికృత్ పరీధావి ప్రమాదీచ ఆనంద రాక్షస నల పింగళ కాళయుక్తి సిద్ధార్థి రౌద్రి దుర్మతి దుందుభి రుధిరోద్గారి "
                 "రక్తాక్షి క్రోధన అక్షయ").split()
SAMVATSARA_KN = ("ಪ್ರಭವ ವಿಭವ ಶುಕ್ಲ ಪ್ರಮೋದೂತ ಪ್ರಜೋತ್ಪತ್ತಿ ಆಂಗೀರಸ ಶ್ರೀಮುಖ ಭಾವ ಯುವ ಧಾತು ಈಶ್ವರ ಬಹುಧಾನ್ಯ ಪ್ರಮಾಥಿ ವಿಕ್ರಮ ವೃಷ "
                 "ಚಿತ್ರಭಾನು ಸ್ವಭಾನು ತಾರಣ ಪಾರ್ಥಿವ ವ್ಯಯ ಸರ್ವಜಿತ್ ಸರ್ವಧಾರಿ ವಿರೋಧಿ ವಿಕೃತಿ ಖರ ನಂದನ ವಿಜಯ ಜಯ ಮನ್ಮಥ ದುರ್ಮುಖಿ "
                 "ಹೇವಿಳಂಬಿ ವಿಳಂಬಿ ವಿಕಾರಿ ಶಾರ್ವರಿ ಪ್ಲವ ಶುಭಕೃತ್ ಶೋಭಕೃತ್ ಕ್ರೋಧಿ ವಿಶ್ವಾವಸು ಪರಾಭವ ಪ್ಲವಂಗ ಕೀಲಕ ಸೌಮ್ಯ ಸಾಧಾರಣ "
                 "ವಿರೋಧಿಕೃತ್ ಪರಿಧಾವಿ ಪ್ರಮಾದೀಚ ಆನಂದ ರಾಕ್ಷಸ ನಳ ಪಿಂಗಳ ಕಾಳಯುಕ್ತಿ ಸಿದ್ಧಾರ್ಥಿ ರೌದ್ರಿ ದುರ್ಮತಿ ದುಂದುಭಿ ರುಧಿರೋದ್ಗಾರಿ "
                 "ರಕ್ತಾಕ್ಷಿ ಕ್ರೋಧನ ಅಕ್ಷಯ").split()
assert len(SAMVATSARA_EN) == len(SAMVATSARA_TE) == len(SAMVATSARA_KN) == 60

# ---------- time ----------

J2000 = datetime(2000, 1, 1, 12, tzinfo=timezone.utc)


def delta_t(year: float) -> float:
    """TT - UT in seconds. Measured values in the 2020s are about 69 s and change slowly."""
    return 69.2 + 0.1 * max(0.0, year - 2026)


def _T(t: datetime) -> float:
    """Julian centuries of Terrestrial Time since J2000."""
    days = (t - J2000).total_seconds() / 86400 + delta_t(t.year + t.timetuple().tm_yday / 365.25) / 86400
    return days / 36525


def _norm(x: float) -> float:
    return x % 360.0


# ---------- the sun (Meeus ch. 25) ----------

def sun_longitude(t: datetime) -> float:
    """The sun's apparent tropical longitude (mean equinox of date, with aberration), degrees."""
    return _norm(sun_true_longitude_T(_T(t)) - 0.00569)


def sun_true_longitude_T(T: float) -> float:
    """The sun's true geometric longitude at TT centuries T (Meeus 25.2-25.4)."""
    L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T
    M = radians(357.52911 + 35999.05029 * T - 0.0001537 * T * T)
    C = ((1.914602 - 0.004817 * T - 0.000014 * T * T) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M)
         + 0.000289 * sin(3 * M))
    return _norm(L0 + C)


# ---------- the moon (Meeus ch. 47) ----------

# D, M, M', F, coefficient of sin in millionths of a degree
_MOON = [
    (0, 0, 1, 0, 6288774), (2, 0, -1, 0, 1274027), (2, 0, 0, 0, 658314), (0, 0, 2, 0, 213618),
    (0, 1, 0, 0, -185116), (0, 0, 0, 2, -114332), (2, 0, -2, 0, 58793), (2, -1, -1, 0, 57066),
    (2, 0, 1, 0, 53322), (2, -1, 0, 0, 45758), (0, 1, -1, 0, -40923), (1, 0, 0, 0, -34720),
    (0, 1, 1, 0, -30383), (2, 0, 0, -2, 15327), (0, 0, 1, 2, -12528), (0, 0, 1, -2, 10980),
    (4, 0, -1, 0, 10675), (0, 0, 3, 0, 10034), (4, 0, -2, 0, 8548), (2, 1, -1, 0, -7888),
    (2, 1, 0, 0, -6766), (1, 0, -1, 0, -5163), (1, 1, 0, 0, 4987), (2, -1, 1, 0, 4036),
    (2, 0, 2, 0, 3994), (4, 0, 0, 0, 3861), (2, 0, -3, 0, 3665), (0, 1, -2, 0, -2689),
    (2, 0, -1, 2, -2602), (2, -1, -2, 0, 2390), (1, 0, 1, 0, -2348), (2, -2, 0, 0, 2236),
    (0, 1, 2, 0, -2120), (0, 2, 0, 0, -2069), (2, -2, -1, 0, 2048), (2, 0, 1, -2, -1773),
    (2, 0, 0, 2, -1595), (4, -1, -1, 0, 1215), (0, 0, 2, 2, -1110), (3, 0, -1, 0, -892),
    (2, 1, 1, 0, -810), (4, -1, -2, 0, 759), (0, 2, -1, 0, -713), (2, 2, -1, 0, -700),
    (2, 1, -2, 0, 691), (2, -1, 0, -2, 596), (4, 0, 1, 0, 549), (0, 0, 4, 0, 537),
    (4, -1, 0, 0, 520), (1, 0, -2, 0, -487), (2, 1, 0, -2, -399), (0, 0, 2, -2, -381),
    (1, 1, 1, 0, 351), (3, 0, -2, 0, -340), (4, 0, -3, 0, 330), (2, -1, 2, 0, 327),
    (0, 2, 1, 0, -323), (1, 1, -1, 0, 299), (2, 0, 3, 0, 294),
]


def moon_longitude_T(T: float) -> float:
    """The moon's tropical longitude (mean equinox of date, no nutation), degrees, at TT centuries T."""
    Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T**2 + T**3 / 538841 - T**4 / 65194000
    D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T**2 + T**3 / 545868 - T**4 / 113065000
    M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T**2 + T**3 / 24490000
    Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T**2 + T**3 / 69699 - T**4 / 14712000
    F = 93.2720950 + 483202.0175233 * T - 0.0036539 * T**2 - T**3 / 3526000 + T**4 / 863310000
    E = 1 - 0.002516 * T - 0.0000074 * T**2
    A1 = 119.75 + 131.849 * T
    A2 = 53.09 + 479264.290 * T
    s = 0.0
    for d, m, mp, f, c in _MOON:
        term = c * sin(radians(d * D + m * M + mp * Mp + f * F))
        s += term * (E if abs(m) == 1 else E * E if abs(m) == 2 else 1)
    s += 3958 * sin(radians(A1)) + 1962 * sin(radians(Lp - F)) + 318 * sin(radians(A2))
    return _norm(Lp + s / 1e6)


def moon_longitude(t: datetime) -> float:
    return moon_longitude_T(_T(t))


# ---------- Lahiri ayanamsa ----------

def ayanamsa(t: datetime) -> float:
    """Lahiri (Chitrapaksha) ayanamsa: 23°51'25.5" at J2000 plus the general precession in longitude."""
    T = _T(t)
    return 23.857092 + (5028.796195 * T + 1.1054348 * T * T) / 3600


def sidereal(lon: float, t: datetime) -> float:
    return _norm(lon - ayanamsa(t))


# ---------- the five limbs ----------

def _elong(t: datetime) -> float:  # 0..360, 12° per tithi
    return _norm(moon_longitude(t) - sun_longitude(t))


def _nak(t: datetime) -> float:  # 0..360, 13°20' per nakshatra
    return sidereal(moon_longitude(t), t)


def _yoga(t: datetime) -> float:
    return _norm(sidereal(moon_longitude(t), t) + sidereal(sun_longitude(t), t))


def _sun_sid(t: datetime) -> float:
    return sidereal(sun_longitude(t), t)


def _diff(a: float, b: float) -> float:
    """Shortest signed angle from b to a."""
    return (a - b + 180) % 360 - 180


def next_boundary(fn, t: datetime, step: float, rate: float) -> datetime:
    """When fn (an angle growing at about `rate` degrees a day) next reaches a multiple of `step`."""
    v = fn(t)
    target = (floor(v / step) + 1) * step % 360
    gap = (target - v) % 360  # the first jump is always forward, however far
    for _ in range(30):
        dt = gap / rate
        t = t + timedelta(days=dt)
        if abs(dt) * 86400 < 1:
            break
        # refine the rate from the function itself
        h = timedelta(hours=1)
        rate = _diff(fn(t + h), fn(t - h)) * 12 or rate
        gap = _diff(target, fn(t))  # from here on, small corrections either way
    return t


def last_new_moon(t: datetime) -> datetime:
    """The most recent moment the moon and sun had the same longitude (amavasya ends)."""
    back = t - timedelta(days=_elong(t) / 12.19 + 3)
    nm = next_boundary(_elong, back, 360, 12.19)
    while nm > t:
        nm = next_boundary(_elong, nm - timedelta(days=32), 360, 12.19)
    return nm


def lunar_month(t: datetime) -> tuple[int, bool, datetime]:
    """(month index, Chaitra = 0; adhika?; the new moon that began it)."""
    start = last_new_moon(t)
    end = next_boundary(_elong, start + timedelta(days=1), 360, 12.19)
    r1, r2 = floor(_sun_sid(start) / 30), floor(_sun_sid(end) / 30)
    return (r1 + 1) % 12, r1 == r2, start


def samvatsara(t: datetime) -> int:
    """Index in the 60-year cycle (Prabhava = 0) of the year running at t, which starts at Ugadi."""
    nm = t
    for _ in range(14):
        m, adhika, start = lunar_month(nm)
        if m == 0 and not adhika:
            shaka = start.astimezone(IST).year - 78
            return (shaka + 11) % 60
        nm = start - timedelta(days=2)
    raise RuntimeError("no Chaitra found")  # pragma: no cover


def _name(x: tuple[str, str, str]) -> dict:
    return {"en": x[0], "te": x[1], "kn": x[2]}


def _tithi_name(i: int) -> dict:  # i = 0..29
    if i == 14:
        return _name(PURNIMA)
    if i == 29:
        return _name(AMAVASYA)
    return _name(TITHI[i % 15])


def _karana_name(k: int) -> dict:  # k = 0..59, half-tithis from the new moon
    return _name(KARANA_FIXED[k] if k in KARANA_FIXED else KARANA_MOVING[(k - 1) % 7])


def _hm(t: datetime) -> str:
    return t.astimezone(IST).strftime("%H:%M")


def _ends(end: datetime, sunrise: datetime) -> dict:
    """End time, and whether it is after the next sunrise (then the limb runs all day)."""
    local = end.astimezone(IST)
    return {"at": local.isoformat(timespec="minutes"), "time": _hm(end), "next_day": local.date() > sunrise.astimezone(IST).date()}


def for_day(day: date, lat: float, lon: float) -> dict | None:
    """The panchangam of `day` at a town: each limb as it is at local sunrise, with when it ends."""
    rise = suntimes._sun_event(day, lat, lon, True)
    if rise is None:
        return None
    el = _elong(rise)
    ti = int(el // 12)
    tithi_end = next_boundary(_elong, rise, 12, 12.19)
    nak = int(_nak(rise) // (360 / 27))
    nak_end = next_boundary(_nak, rise, 360 / 27, 13.18)
    yo = int(_yoga(rise) // (360 / 27))
    yoga_end = next_boundary(_yoga, rise, 360 / 27, 14.17)
    ka = int(el // 6)
    karana_end = next_boundary(_elong, rise, 6, 12.19)
    m, adhika, _ = lunar_month(rise)
    yr = samvatsara(rise)
    masa = _name(MASA[m])
    if adhika:
        masa = {k: f"{ADHIKA[i]} {v}" for i, (k, v) in enumerate(masa.items())}
    return {
        "date": day.isoformat(), "sunrise": _hm(rise), "vara": _name(VARA[day.weekday()]),
        "tithi": {"index": ti, "name": _tithi_name(ti), "ends": _ends(tithi_end, rise), "next": _tithi_name((ti + 1) % 30)},
        "paksha": _name(PAKSHA[0 if ti < 15 else 1]),
        "nakshatra": {"index": nak, "name": _name(NAKSHATRA[nak]), "ends": _ends(nak_end, rise), "next": _name(NAKSHATRA[(nak + 1) % 27])},
        "yoga": {"index": yo, "name": _name(YOGA[yo]), "ends": _ends(yoga_end, rise)},
        "karana": {"index": ka, "name": _karana_name(ka), "ends": _ends(karana_end, rise)},
        "masa": {"index": m, "adhika": adhika, "name": masa},
        "samvatsara": {"index": yr, "name": {"en": SAMVATSARA_EN[yr], "te": SAMVATSARA_TE[yr], "kn": SAMVATSARA_KN[yr]}},
    }


def week(start: date, lat: float, lon: float, days: int = 7) -> list[dict]:
    return [d for i in range(days) if (d := for_day(start + timedelta(days=i), lat, lon))]


# ---------- Ekadashi, Purnima and Amavasya ----------

SPECIAL = {10: "ekadashi", 25: "ekadashi", 14: "purnima", 29: "amavasya"}


def _sunrise_tithi(day: date, lat: float, lon: float) -> int | None:
    rise = suntimes._sun_event(day, lat, lon, True)
    return int(_elong(rise) // 12) if rise else None


def special_days(start: date, days: int, lat: float, lon: float) -> list[dict]:
    """Ekadashi (both pakshas), Purnima and Amavasya from `start` for `days` days, each on the day it
    prevails at local sunrise, as printed calendars list them. When it spans two sunrises, the first day;
    when it begins and ends between two sunrises (a lost tithi), the day it falls in."""
    idx = [_sunrise_tithi(start + timedelta(days=i), lat, lon) for i in range(-1, days + 1)]
    out = []
    for i in range(days):
        prev, a, b = idx[i], idx[i + 1], idx[i + 2]
        if a is None or b is None:
            continue
        owned = [] if a == prev else [a]
        if (b - a) % 30 == 2:
            owned.append((a + 1) % 30)  # begins after this sunrise and ends before the next
        for t in owned:
            kind = SPECIAL.get(t)
            if not kind:
                continue
            day = start + timedelta(days=i)
            p = for_day(day, lat, lon)
            masa = p["masa"]["name"]
            if kind == "ekadashi":
                paksha = _name(PAKSHA[0 if t < 15 else 1])
                name = {k: f"{masa[k]} {paksha[k]} {_tithi_name(t)[k]}" for k in ("en", "te", "kn")}
            else:
                name = {k: f"{masa[k]} {_tithi_name(t)[k]}" for k in ("en", "te", "kn")}
            out.append({"date": day.isoformat(), "kind": kind, "name": name, "vara": p["vara"],
                        "ends": p["tithi"]["ends"] if t == a else None})
    return out
