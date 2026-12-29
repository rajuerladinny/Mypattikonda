"""The picture shown when a link is shared (WhatsApp, Facebook): 1200×630, drawn by the server.

A town's card has its photo, its name, what is on the site and a button; an area page has its own name on a drawn map;
a family trip has its own photo. A new town needs nothing here: its first photo in photos.json is used, or the drawn map
with its emblem while there is none. Photos keep the credit their licence asks for.
"""

from __future__ import annotations

import io
import json
import math
from functools import lru_cache
from pathlib import Path
from threading import Lock

from PIL import Image, ImageDraw, ImageFont, features

from . import logos, metro_map
from .db import Here

VERSION = 1  # goes into the picture's address: raise it when the design changes, so phones and WhatsApp fetch the new one
W, H, K = 1200, 630, 2  # drawn twice as large, then reduced, for smooth edges
DARK, GOLD, WHITE = (4, 38, 28), "#FFD166", "#FFFFFF"
HERE = Path(__file__).resolve().parent
FONTS = {"latin": "dm-sans-400-700.woff2", "te": "noto-sans-telugu-400-700.woff2", "kn": "noto-sans-kannada-400-700.woff2",
         "hi": "noto-sans-devanagari-400-700.woff2"}
BLOCKS = {"hi": (0x0900, 0x097F), "te": (0x0C00, 0x0C7F), "kn": (0x0C80, 0x0CFF)}
_drawing = Lock()  # one at a time: a picture takes about 20 MB while it is drawn, and the server is small

# Where a town's best-known picture isn't its first one in photos.json. "file" is in assets/photos.
PREFER = {"gurugram": "gurugram/cyber-city-metro.jpg", "adoni": "adoni/view-from-ranamandala.jpg"}
# Photos kept beside this file: (file, credit, focal point).
OWN = {"hyderabad": ("hyderabad.webp", "Craftofolio.media, CC BY-SA 4.0", (.5, .5)),
       "trip-hyderabad": ("hyderabad.webp", "Craftofolio.media, CC BY-SA 4.0", (.5, .5)),
       "trip-visakhapatnam": ("trip-visakhapatnam.webp", "Apy Seth, CC BY-SA 4.0", (.5, .5)),
       "trip-bengaluru": ("trip-bengaluru.webp", "PlaneMad/Wikimedia, CC BY-SA 3.0", (.5, .5)),
       "trip-vijayawada": ("trip-vijayawada.webp", "iMahesh, CC BY-SA 4.0", (.5, .5))}

SITE = {"en": "Mana Ooru", "te": "మన ఊరు", "kn": "ನಮ್ಮ ಊರು"}
MOTTO = {"te": "మన ఊరు, మన సమాచారం", "kn": "ನಮ್ಮ ಊರು, ನಮ್ಮ ಮಾಹಿತಿ"}
WORDS = {
    "shops": ("Shops", "దుకాణాలు", "ಅಂಗಡಿಗಳು"), "hospitals": ("Hospitals", "ఆసుపత్రులు", "ಆಸ್ಪತ್ರೆಗಳು"), "metro": ("Metro", "మెట్రో", "ಮೆಟ್ರೋ"),
    "buses": ("Buses", "బస్సులు", "ಬಸ್ಸುಗಳು"), "schools": ("Schools", "బడులు", "ಶಾಲೆಗಳು"), "atms": ("ATMs", "ఏటీఎంలు", "ಎಟಿಎಂಗಳು"),
    "maps": ("Maps", "మ్యాప్‌లు", "ನಕ್ಷೆಗಳು"), "timings": ("Timings", "సమయాలు", "ಸಮಯ"), "budget": ("Budget", "బడ్జెట్", "ಬಜೆಟ್"),
    "near": ("See what is near you", "మీ దగ్గర ఏముందో చూడండి", "ನಿಮ್ಮ ಹತ್ತಿರ ಏನಿದೆ ನೋಡಿ"), "close": ("See what is close by", "దగ్గరలో ఏముందో చూడండి", "ಹತ್ತಿರದಲ್ಲಿ ಏನಿದೆ ನೋಡಿ"),
    "town": ("Open the town guide", "మన ఊరి సమాచారం చూడండి", "ಊರಿನ ಮಾಹಿತಿ ನೋಡಿ"),
    "plan": ("See the day plan", "రోజువారీ ప్లాన్ చూడండి", "ದಿನದ ಯೋಜನೆ ನೋಡಿ"), "trips": ("Choose your trip", "మీ యాత్ర ఎంచుకోండి", "ನಿಮ್ಮ ಪ್ರವಾಸ ಆರಿಸಿ"),
    "photo": ("Photo", "ఫోటో", "ಫೋಟೋ"),
}


def word(key: str, lang: str) -> str:
    return WORDS[key][("en", "te", "kn").index(lang)]


def can_write(lang: str) -> bool:
    """Telugu, Kannada and Hindi letters need the FriBiDi/Raqm library to join: broken letters are worse than English."""
    return lang == "en" or features.check("raqm")


# ---------- text ----------

@lru_cache(maxsize=48)
def _font(script: str, size: int, weight: int) -> ImageFont.FreeTypeFont:
    font = ImageFont.truetype(str(HERE / "fonts" / FONTS[script]), size)
    font.set_variation_by_axes([weight])
    return font


def _runs(text: str) -> list[tuple[str, str]]:
    """Pieces of one script each: no font here has the letters of another."""
    out: list[tuple[str, str]] = []
    for ch in text:
        script = next((s for s, (a, b) in BLOCKS.items() if a <= ord(ch) <= b), "latin")
        if ch in "\u200c\u200d" and out:
            script = out[-1][0]
        if out and out[-1][0] == script:
            out[-1] = (script, out[-1][1] + ch)
        else:
            out.append((script, ch))
    return out


class Pen:
    def __init__(self, img: Image.Image) -> None:
        self.img, self.d = img, ImageDraw.Draw(img)

    def width(self, text: str, size: int, weight: int = 700) -> float:
        return sum(_font(s, size * K, weight).getlength(t) for s, t in _runs(text)) / K

    def text(self, x: float, y: float, text: str, size: int, fill, weight: int = 700) -> None:
        """Left end at x, the letters' foot at y."""
        for s, t in _runs(text):
            font = _font(s, size * K, weight)
            self.d.text((x * K, y * K), t, font=font, fill=fill, anchor="ls")
            x += font.getlength(t) / K

    def pill(self, x: float, y: float, w: float, h: float, fill=None, outline=None) -> None:
        self.d.rounded_rectangle((x * K, y * K, (x + w) * K, (y + h) * K), radius=h * K / 2, fill=fill, outline=outline, width=2 * K)

    def disc(self, x: float, y: float, r: float, fill) -> None:
        self.d.ellipse(((x - r) * K, (y - r) * K, (x + r) * K, (y + r) * K), fill=fill)

    def fit(self, text: str, size: int, room: float, least: int) -> int:
        while size > least and self.width(text, size) > room:
            size -= 2
        return size

    def cut(self, text: str, size: int, room: float) -> str:
        if self.width(text, size) <= room:
            return text
        while text and self.width(text + "...", size) > room:
            text = text.rsplit(" ", 1)[0] if " " in text else text[:-1]
        return text + "..."


# ---------- the right-hand side ----------

def photo_of(town: str) -> tuple[Path, str, tuple[float, float]] | None:
    """(file, credit, focal point) of a town's picture."""
    from .repo_photos import photos_dir

    if town in OWN:
        name, credit, focal = OWN[town]
        return HERE / "share_photos" / name, credit, focal
    folder = photos_dir()
    if folder is None:
        return None
    painting = folder.parent / "pattikonda-market.webp"
    if town == "pattikonda" and painting.is_file():
        return painting, "", (.8, .5)
    found = [p for p in json.loads((folder / "photos.json").read_text("utf-8"))["photos"] if p.get("town") == town and p.get("kind") == "landmark"]
    found.sort(key=lambda p: p["file"] != PREFER.get(town))
    for p in found:
        if (folder / p["file"]).is_file():
            return folder / p["file"], p["credit"].replace(" / Wikimedia Commons (", ", ").removesuffix(")"), tuple(p.get("focal") or (.5, .5))
    return None


LEFT = 400  # the photo starts here and fades into the green


def _photo(img: Image.Image, file: Path, focal: tuple[float, float]) -> None:
    with Image.open(file) as src:
        photo = src.convert("RGB")
    w, h = (W - LEFT) * K, H * K
    scale = max(w / photo.width, h / photo.height)
    cw, ch = w / scale, h / scale
    x, y = (photo.width - cw) * focal[0], (photo.height - ch) * focal[1]
    photo = photo.resize((w, h), Image.LANCZOS, box=(x, y, x + cw, y + ch))
    ramp = Image.new("L", (w // K, 1))  # clear at the right, solid green at the left edge
    soft = lambda t: t * t * (3 - 2 * t)  # noqa: E731  (no edge where it starts or ends)
    ramp.putdata([int(255 * soft(max(0, 1 - i / 560))) for i in range(w // K)])
    photo.paste(DARK, (0, 0), ramp.resize((w, h)))
    img.paste(photo, (LEFT * K, 0))


def _glow(img: Image.Image, cx: int, cy: int, r: int) -> None:
    light = Image.radial_gradient("L").resize((2 * r * K, 2 * r * K)).point(lambda v: int(max(0, 180 - v) * .85))
    img.paste((47, 158, 107), ((cx - r) * K, (cy - r) * K), light)


def _map(img: Image.Image, emblem: tuple[str, str, str] | None) -> None:
    """A drawn map: rings, five kinds of place, and a pin (or the town's emblem) in the middle."""
    pen, cx, cy = Pen(img), 900, 315
    _glow(img, cx, cy, 460)
    for r in (120, 225, 330):
        for step in range(0, 360, 5):
            pen.d.arc(((cx - r) * K, (cy - r) * K, (cx + r) * K, (cy + r) * K), step, step + 2.6, fill="#5FA584", width=3 * K)
    green, red = "#14603F", "#D2483B"

    def box(x, y, w, h, fill):
        pen.d.rectangle((x * K, y * K, (x + w) * K, (y + h) * K), fill=fill)

    for kind, angle, r in (("hospital", 200, 225), ("pill", 318, 225), ("school", 12, 225), ("bank", 142, 225), ("food", 75, 225)):
        x, y = cx + r * math.cos(math.radians(angle)), cy + r * math.sin(math.radians(angle))
        pen.disc(x, y, 43, WHITE)
        if kind == "hospital":
            box(x - 7, y - 23, 14, 46, red)
            box(x - 23, y - 7, 46, 14, red)
        elif kind == "pill":
            pen.pill(x - 26, y - 12, 52, 24, fill="#F2A33A")
            pen.d.pieslice(((x - 26) * K, (y - 12) * K, (x - 2) * K, (y + 12) * K), 90, 270, fill=red)
            box(x - 14, y - 12, 14, 24, red)
        elif kind == "school":
            pen.d.polygon([(a * K, b * K) for a, b in ((x - 27, y - 3), (x, y - 25), (x + 27, y - 3))], fill=red)
            box(x - 21, y - 3, 42, 24, "#F2A33A")
            box(x - 6, y + 5, 12, 16, green)
        elif kind == "bank":
            pen.d.polygon([(a * K, b * K) for a, b in ((x - 26, y - 7), (x, y - 25), (x + 26, y - 7))], fill=green)
            for i in (-19, -4, 11):
                box(x + i, y - 3, 8, 19, green)
            box(x - 26, y + 18, 52, 6, green)
        else:
            pen.d.pieslice(((x - 26) * K, (y - 24) * K, (x + 26) * K, (y + 24) * K), 0, 180, fill=red)
            pen.d.pieslice(((x - 19) * K, (y - 17) * K, (x + 19) * K, (y + 17) * K), 180, 360, fill="#F2D9A0")
    if emblem:
        pen.disc(cx, cy, 96, WHITE)
        logos._draw(img, *emblem, (cx - 90) * K, (cy - 90) * K, 180 * K)
    else:
        pen.d.polygon([(a * K, b * K) for a, b in ((cx - 66, cy - 10), (cx, cy + 92), (cx + 66, cy - 10))], fill=GOLD)
        pen.disc(cx, cy - 40, 73, GOLD)
        pen.disc(cx, cy - 40, 28, DARK)


def _phone(img: Image.Image) -> None:
    """A phone with its SIM, and a tick: the SIM rule page."""
    pen, cx, cy = Pen(img), 930, 315
    _glow(img, cx, cy, 460)

    def box(x, y, w, h, r, fill):
        pen.d.rounded_rectangle((x * K, y * K, (x + w) * K, (y + h) * K), radius=r * K, fill=fill)

    box(cx - 125, cy - 235, 250, 470, 38, WHITE)
    box(cx - 103, cy - 195, 206, 380, 14, "#DDF0E5")
    pen.d.polygon([(a * K, b * K) for a, b in ((cx - 68, cy - 95), (cx + 28, cy - 95), (cx + 68, cy - 50), (cx + 68, cy + 90), (cx - 68, cy + 90))], fill=GOLD)
    box(cx - 38, cy - 20, 76, 72, 10, "#0B3B2A")
    pen.disc(cx + 120, cy + 170, 66, WHITE)
    pen.disc(cx + 120, cy + 170, 56, "#1F8A5B")
    pen.d.line([(a * K, b * K) for a, b in ((cx + 92, cy + 170), (cx + 112, cy + 192), (cx + 150, cy + 148))], fill=WHITE, width=14 * K, joint="curve")


# ---------- the card ----------

def _card(site: str, emblem: tuple[str, str, str], title: str, second: str, chips: list[str], button: str,
          photo: tuple[Path, str, tuple[float, float]] | None, above: str = "", phone: bool = False, middle: tuple[str, str, str] | None = None, lang: str = "en") -> bytes:
    with _drawing:
        img = Image.new("RGB", (W * K, H * K), DARK)
        if photo:
            _photo(img, photo[0], photo[2])
        elif phone:
            _phone(img)
        else:
            _map(img, middle)
        pen, x = Pen(img), 60
        pen.disc(x + 31, 83, 33, WHITE)
        logos._draw(img, *emblem, x * K, 52 * K, 62 * K)
        pen.text(x + 80, 94, site, 32, WHITE)
        room = 700 if phone else 560 if photo else 520
        size = pen.fit(title, 112, room, 54)
        local = any(s != "latin" for s, _ in _runs(title))
        foot = 330
        if above:
            pen.text(x, foot - size * (1.12 if local else .95), pen.cut(above, 36, room), 36, WHITE)
        pen.text(x, foot, pen.cut(title, size, room), size, WHITE)
        pen.text(x, foot + (82 if local else 70), pen.cut(second, 44, 640), 44, GOLD)
        at, edge = x, 700
        for chip in chips:
            w = pen.width(chip, 29) + 46
            if at + w > edge:
                break
            pen.pill(at, 440, w, 56, fill="#2B5648", outline="#7FA596")
            pen.text(at + 23, 478, chip, 29, WHITE)
            at += w + 13
        w = pen.width(button, 33) + 116
        pen.pill(x, 518, w, 68, fill=GOLD)
        pen.text(x + 32, 563, button, 33, "#1D2A10")
        a, b = (x + w - 60) * K, 552 * K
        pen.d.line((a, b, a + 28 * K, b), fill="#1D2A10", width=4 * K)
        pen.d.line((a + 17 * K, b - 11 * K, a + 28 * K, b, a + 17 * K, b + 11 * K), fill="#1D2A10", width=4 * K, joint="curve")
        if photo and photo[1]:
            words = f"{word('photo', lang)}: {photo[1]}"
            w = pen.width(words, 17, 400)
            pen.pill(W - w - 34, H - 38, w + 24, 28, fill=(20, 28, 24))
            pen.text(W - w - 22, H - 18, words, 17, WHITE, 400)
        out = io.BytesIO()
        img.resize((W, H), Image.LANCZOS).save(out, "JPEG", quality=84, optimize=True, progressive=True)
        return out.getvalue()


def _lang(h: Here, lang: str) -> str:
    return lang if lang in SITE and lang == h.second_lang and h.name_te and can_write(lang) else "en"


@lru_cache(maxsize=40)
def town(h: Here, lang: str) -> bytes:
    lang = _lang(h, lang)
    emblem = (*logos.choice(h.slug, h.logo), h.name_en)
    local = h.name_te if h.name_te and can_write(h.second_lang) else ""
    city = h.kind == "city"
    chips = (["shops", "hospitals", "metro" if h.slug == "bengaluru" or metro_map.of(h.slug) else "schools", "buses"] if city
             else ["shops", "hospitals", "buses"])  # no "today's price" while no daily price comes in
    motto = MOTTO.get(h.second_lang) if can_write(h.second_lang) else None
    return _card(SITE[lang], emblem, local if lang != "en" else h.name_en, motto or local or f"{h.district} district", [word(c, lang) for c in chips],
                 word("near" if city else "town", lang), photo_of(h.slug), middle=emblem, lang=lang)


@lru_cache(maxsize=60)
def area(h: Here, name: str, name_local: str | None, category: str | None, lang: str) -> bytes:
    """An area page ("Indiranagar"), or one of its lists ("Hospitals near Indiranagar")."""
    from .area_places import category_label

    lang = _lang(h, lang)
    emblem = (*logos.choice(h.slug, h.logo), h.name_en)
    local = name_local if name_local and can_write(h.second_lang) else None
    title, second = (name, local or h.name_en) if lang == "en" else (local or name, h.name_te)
    site = f"{SITE[lang]} {h.name_en if lang == 'en' else h.name_te}"
    return _card(site, emblem, title, second, [word(c, lang) for c in ("hospitals", "schools", "atms")] if not category else [], word("close", lang), None,
                 above=category_label(category, lang) if category else "", lang=lang)


@lru_cache(maxsize=30)
def station(h: Here, name: str, name_local: str, lang: str) -> bytes:
    """A metro station's page (metro_stations.py)."""
    lang = _lang(h, lang)
    i = ("en", "te", "kn").index(lang)
    local = name_local if can_write(h.second_lang) else ""
    title, second = (local or name, h.name_te) if lang == "kn" else (name, local)
    return _card(f"{SITE[lang]} {h.name_en if lang == 'en' else h.name_te}", (*logos.choice(h.slug, h.logo), h.name_en), title, second,
                 [("Food", "హోటళ్లు", "ಹೋಟೆಲ್")[i], word("atms", lang), word("hospitals", lang)], word("close", lang), None,
                 above=("Namma Metro station", "నమ్మ మెట్రో స్టేషన్", "ನಮ್ಮ ಮೆಟ್ರೋ ನಿಲ್ದಾಣ")[i], lang=lang)


@lru_cache(maxsize=15)
def trip(city: str, lang: str) -> bytes:
    """One picture per family trip and language, the same for everyone: never the sender's own plan."""
    lang = lang if lang in SITE and can_write(lang) else "en"
    every = city not in logos.TRIP_CARDS
    motif, colour, letter, names = logos.ALL_TRIPS if every else logos.TRIP_CARDS[city]
    if every:
        second = ", ".join(t[3][lang] for t in list(logos.TRIP_CARDS.values())[:2]) + " ..."
    else:
        second = logos.TRIP_LINE[lang].format(logos.TRIP_DAYS[lang][city in logos.THREE_DAYS]).split(",")[0]
    return _card(SITE[lang], (motif, colour, letter), names[lang], second, [word(c, lang) for c in ("maps", "timings", "budget")],
                 word("trips" if every else "plan", lang), photo_of("trip-hyderabad" if every else f"trip-{city}"), lang=lang)


@lru_cache(maxsize=30)
def sim_rule(h: Here, lang: str) -> bytes:
    lang = _lang(h, lang)
    i = ("en", "te", "kn").index(lang)
    title = ("WhatsApp SIM rule", "వాట్సాప్ సిమ్ నియమం", "ವಾಟ್ಸಾಪ್ ಸಿಮ್ ನಿಯಮ")[i]
    second = ("What should I do?", "నేను ఏం చేయాలి?", "ನಾನು ಏನು ಮಾಡಬೇಕು?")[i]
    button = ("Which one is you?", "మీది ఏ పరిస్థితి?", "ನಿಮ್ಮದು ಯಾವ ಸ್ಥಿತಿ?")[i]
    return _card(SITE[lang], (*logos.choice(h.slug, h.logo), h.name_en), title, second, [("From 1 January 2027", "2027 జనవరి 1 నుంచి", "2027ರ ಜನವರಿ 1ರಿಂದ")[i]],
                 button, None, phone=True, lang=lang)
