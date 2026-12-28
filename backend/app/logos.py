"""Each town's own emblem: a coloured disc with a white picture of what the town is known for.

One definition per emblem (simple shapes on a 64×64 grid) is drawn two ways: as SVG for the page
header, footer and browser tab, and with Pillow as PNG for phone app icons and the WhatsApp share image.

The built-in emblems use only well-known facts about each town. A town with none (or a new town)
gets its initial on a colour of its own; an admin can pick another emblem or colour for any town.
"""

from __future__ import annotations

import hashlib
import html
import io
import math
from functools import lru_cache
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, features

WHITE = "#FFFFFF"
CREAM = "#FBF6EE"
GREEN_DARK = "#145A3E"

# motif -> (English label, why). Shown to admins when choosing.
MOTIFS: dict[str, tuple[str, str]] = {
    "tomato": ("Tomato and hill", "A tomato market town by a hill (konda)."),
    "cotton": ("Cotton boll", "A cotton market town."),
    "tree": ("Tree", "A green city of gardens and parks."),
    "tower": ("Fort tower", "A town known for its old fort tower."),
    "railway": ("Railway track", "A railway junction town."),
    "hillfort": ("Hill fort", "A fort on a hill above the town."),
    "groundnut": ("Groundnut", "Groundnut farming country."),
    "temple": ("Temple tower", "A temple town."),
    "barrage": ("River barrage", "A long barrage of arches across a river, a temple hill behind."),
    "lighthouse": ("Lighthouse", "A port city by the sea."),
    "charminar": ("Charminar", "Four minarets and a great arch: Hyderabad's old-city landmark."),
    "skyline": ("City towers", "A city of tall office towers."),
    "letter": ("First letter", "The town's initial, when no picture fits yet."),
}

# The starter towns' emblems: (motif, colour).
BUILT_IN: dict[str, tuple[str, str]] = {
    "pattikonda": ("tomato", "#C23B22"),
    "adoni": ("cotton", "#2F6690"),
    "bengaluru": ("tree", "#2F7D4A"),
    "kurnool": ("tower", "#8C2F39"),
    "guntakal": ("railway", "#22456E"),
    "gooty": ("hillfort", "#9A5B1E"),
    "anantapur": ("groundnut", "#A66A0B"),
    "hyderabad": ("charminar", "#6B4C9A"),
    "vijayawada": ("barrage", "#1F6F78"),  # Prakasam Barrage on the Krishna, Indrakeeladri hill behind
    "visakhapatnam": ("lighthouse", "#0E5E9C"),  # by the Bay of Bengal
    "gurugram": ("skyline", "#1D4E6B"),  # the office towers of Cyber City and Golf Course Road
}
PALETTE = ("#145A3E", "#2F6690", "#8C2F39", "#6B4C9A", "#9A5B1E", "#1F6F78", "#A13D63", "#4F6D1F")


def choice(slug: str, logo: tuple[str, str] | None) -> tuple[str, str]:
    """(motif, colour) for a town: the admin's choice, else the built-in one, else its initial."""
    if logo and logo[0] in MOTIFS:
        return logo
    if slug in BUILT_IN:
        return BUILT_IN[slug]
    return "letter", PALETTE[int(hashlib.sha256(slug.encode()).hexdigest(), 16) % len(PALETTE)]


def version(slug: str, logo: tuple[str, str] | None, name: str) -> str:
    """Changes whenever the picture would, so browsers fetch the new one."""
    motif, colour = choice(slug, logo)
    return hashlib.sha256(f"{motif}|{colour}|{name}|4".encode()).hexdigest()[:8]


# ---------- shapes ----------
# ("circle", cx, cy, r, fill) · ("rect", x, y, w, h, fill) · ("ellipse", cx, cy, rx, ry, fill)
# ("poly", [(x, y), ...], fill) · ("letter", text, fill). Fill "bg" is the town colour.

def _arc(a0: float, a1: float, r: float = 30, n: int = 24) -> list[tuple[float, float]]:
    return [(32 + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), 32 + r * math.sin(math.radians(a0 + (a1 - a0) * i / n)))
            for i in range(n + 1)]


def _ground(skyline: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """A landscape filling the disc below a skyline that starts and ends on the disc's edge."""
    (x0, y0), (x1, y1) = skyline[0], skyline[-1]
    a_right = math.degrees(math.atan2(y1 - 32, x1 - 32))
    a_left = math.degrees(math.atan2(y0 - 32, x0 - 32))
    return skyline + _arc(a_right, a_left if a_left > a_right else a_left + 360)[1:-1]


def _edge_x(y: float, side: int) -> float:
    return 32 + side * math.sqrt(max(0.0, 30 ** 2 - (y - 32) ** 2))


def body_bottom() -> list[tuple[float, float]]:
    """Points along the bottom of the tomato (ellipse centre 32,37, 25×23) from right (53.5,46.2) to left (10.5,46.5)."""
    a0 = math.degrees(math.atan2((46.2 - 37) / 23, (53.5 - 32) / 25))
    a1 = math.degrees(math.atan2((46.5 - 37) / 23, (10.5 - 32) / 25))
    return [(32 + 25 * math.cos(math.radians(a0 + (a1 - a0) * i / 24)), 37 + 23 * math.sin(math.radians(a0 + (a1 - a0) * i / 24)))
            for i in range(1, 24)]


def shapes(motif: str, letter: str = "") -> list[tuple]:
    if motif == "tomato":  # Pattikonda's original mark: a tomato with a hill (konda) inside it
        leaf = [(32, 18), (29.5, 13), (22.4, 9.6), (26.5, 12.5), (28.2, 16.9), (23, 15.6), (17, 16.9), (22.5, 17.8), (27.6, 21.3), (32, 18.4)]
        return [("ellipse", 32, 37, 25, 23, "bg"),
                ("poly", [(10.5, 46.5), (22, 34), (29, 41), (38, 30), (53.5, 46.2)] + body_bottom(), WHITE),
                ("poly", leaf, "#3C7A4A"), ("poly", [(64 - x, y) for x, y in leaf], "#3C7A4A"),
                ("rect", 30.6, 7.5, 2.8, 11, "#2F6B3C")]
    s: list[tuple] = [("circle", 32, 32, 30, "bg")]
    if motif == "cotton":
        s += [("poly", [(18, 40), (32, 47), (24, 54)], "#5B3A1E"), ("poly", [(46, 40), (32, 47), (40, 54)], "#5B3A1E"),
              ("poly", [(28.5, 46), (35.5, 46), (32, 56)], "#5B3A1E"), ("rect", 31, 52, 2.4, 9, "#5B3A1E")]
        s += [("circle", 22, 31, 9.5, WHITE), ("circle", 42, 31, 9.5, WHITE), ("circle", 32, 22, 10, WHITE),
              ("circle", 32, 37, 10.5, WHITE)]
    elif motif == "tree":
        s += [("rect", 28.5, 34, 7, 18, WHITE), ("rect", 15, 50, 34, 3.5, WHITE),
              ("circle", 32, 19, 10, WHITE), ("circle", 22, 28, 9, WHITE), ("circle", 42, 28, 9, WHITE),
              ("circle", 32, 30, 10, WHITE)]
    elif motif == "skyline":  # five towers, the middle one tallest, their windows cut out
        for x, y, w in ((10.5, 33, 8), (20, 22, 8), (29.5, 11, 8), (39, 19, 8), (48.5, 30, 6)):
            s.append(("rect", x, y, w, 52 - y, WHITE))
            s += [("rect", x + 1.8 + 2.7 * i, wy, 1.6, 2.6, "bg") for i in range(2) for wy in range(int(y) + 4, 47, 6) if w > 6 or i == 0]
        s += [("poly", [(29.5, 11.2), (37.5, 11.2), (37.5, 6)], WHITE), ("rect", 9, 52, 46, 2.6, WHITE)]
    elif motif == "tower":
        s += [("rect", 20, 25, 24, 30, WHITE), ("rect", 17.5, 21, 29, 5, WHITE),
              ("rect", 17.5, 14, 6, 8, WHITE), ("rect", 29, 14, 6, 8, WHITE), ("rect", 40.5, 14, 6, 8, WHITE),
              ("rect", 28, 42, 8, 13, "bg"), ("circle", 32, 42, 4, "bg"), ("rect", 30, 29, 4, 6, "bg")]
    elif motif == "railway":
        def x_at(y: float, x_bottom: float) -> float:  # rails meet at (32, 8)
            return 32 + (x_bottom - 32) * (y - 8) / (56 - 8)
        for y, h in ((51, 3.2), (43.5, 2.8), (37, 2.4), (31.5, 2), (27, 1.7), (23, 1.4)):
            s.append(("rect", x_at(y, 13), y, x_at(y, 51) - x_at(y, 13), h, WHITE))
        s.append(("poly", [(16, 56), (20.5, 56), (x_at(12, 20.5), 12), (x_at(12, 16), 12)], WHITE))
        s.append(("poly", [(43.5, 56), (48, 56), (x_at(12, 48), 12), (x_at(12, 43.5), 12)], WHITE))
    elif motif == "hillfort":
        s.append(("poly", _ground([(_edge_x(46, -1), 46), (16, 36), (24, 25), (40, 25), (48, 36), (_edge_x(46, 1), 46)]), WHITE))
        s += [("rect", 24, 15, 16, 11, WHITE), ("rect", 23, 10, 4.5, 6, WHITE), ("rect", 29.75, 10, 4.5, 6, WHITE),
              ("rect", 36.5, 10, 4.5, 6, WHITE), ("rect", 30, 19, 4, 7, "bg")]
    elif motif == "groundnut":
        s += [("ellipse", 32, 21, 10.5, 12, WHITE), ("ellipse", 32, 43, 11.5, 13, WHITE), ("ellipse", 32, 32, 8, 7, WHITE)]
        s += [("circle", x, y, 1.4, "bg") for x, y in ((28, 17), (36, 17), (32, 22), (28, 26), (36, 26),
                                                        (28, 39), (36, 39), (32, 44), (28, 49), (36, 49))]
    elif motif == "temple":
        s += [("poly", [(20, 52), (44, 52), (40, 40), (24, 40)], WHITE), ("poly", [(23, 41), (41, 41), (37.5, 30), (26.5, 30)], WHITE),
              ("poly", [(26, 31), (38, 31), (35, 21), (29, 21)], WHITE), ("poly", [(28.5, 22), (35.5, 22), (32, 12)], WHITE),
              ("rect", 14, 52, 36, 3.5, WHITE), ("rect", 29, 44, 6, 8, "bg")]
    elif motif == "barrage":
        s += [("poly", [(9, 34), (20, 18), (27, 24), (33, 21), (45, 34)], WHITE),  # the hill
              ("rect", 18.6, 13.5, 2.8, 5, WHITE), ("poly", [(18, 14), (22, 14), (20, 9.5)], WHITE),  # temple on top
              ("rect", 4, 33.5, 56, 4, WHITE), ("rect", 6, 37, 52, 9, WHITE)]  # deck and piers
        xs = [10.5 + i * 8.6 for i in range(6)]
        s += [("rect", x - 3.2, 41.5, 6.4, 4.6, "bg") for x in xs] + [("circle", x, 41.5, 3.2, "bg") for x in xs]
        s += [("rect", 12, 49.5, 40, 2.2, WHITE), ("rect", 19, 54.5, 26, 2.2, WHITE)]  # the river
    elif motif == "lighthouse":
        def lx(y: float, side: int) -> float:  # the tower narrows from 12 wide at y 52 to 7 wide at y 22
            return 32 + side * (3.5 + 2.5 * (y - 22) / 30)
        s += [("poly", [(lx(52, -1), 52), (lx(52, 1), 52), (lx(22, 1), 22), (lx(22, -1), 22)], WHITE)]
        for y0, y1 in ((29, 32.5), (39, 42.5)):
            s.append(("poly", [(lx(y1, -1), y1), (lx(y1, 1), y1), (lx(y0, 1), y0), (lx(y0, -1), y0)], "bg"))
        s += [("rect", 26.5, 19.5, 11, 2.5, WHITE), ("rect", 29, 13, 6, 6.5, WHITE), ("rect", 30.6, 14.5, 2.8, 3.5, "bg"),
              ("poly", [(28, 13.2), (36, 13.2), (32, 8.5)], WHITE),
              ("poly", [(36, 15.5), (52, 10.5), (52, 20.5)], WHITE), ("poly", [(28, 15.5), (12, 10.5), (12, 20.5)], WHITE),
              ("rect", 14, 52, 36, 3.5, WHITE), ("rect", 19, 57.5, 26, 2.2, WHITE)]  # the shore and a wave
    elif motif == "charminar":
        bands = [("rect", 14.5, 27, 7, 2, WHITE), ("rect", 14.5, 39, 7, 2, WHITE)]
        for x in (15.5, 44):  # the two front minarets, each with a balcony band, a dome and a spire
            cx = x + 2.25
            s += [("rect", x, 17, 4.5, 36, WHITE), ("circle", cx, 16, 3.2, WHITE),
                  ("poly", [(cx - 0.9, 13.5), (cx + 0.9, 13.5), (cx, 7.5)], WHITE)]
            s += [(k, bx + (x - 15.5), by, w, h, f) for k, bx, by, w, h, f in bands]
        s += [("rect", 20, 23.5, 24, 2, WHITE), ("rect", 20, 25.5, 24, 5.5, WHITE),  # parapet and upper gallery
              ("rect", 20, 31.8, 24, 20.7, WHITE), ("rect", 15, 52, 34, 3.5, WHITE)]  # body and plinth
        s += [("rect", x, 27.5, 3, 3.5, "bg") for x in (23, 30.5, 38)]
        s += [("circle", x + 1.5, 27.5, 1.5, "bg") for x in (23, 30.5, 38)]
        s += [("rect", 27, 40, 10, 12, "bg"), ("circle", 32, 40, 5, "bg")]  # the great arch
    else:
        s.append(("letter", (letter or "?")[:1].upper(), WHITE))
    return s


# ---------- SVG ----------

def _f(v: float) -> str:
    return f"{v:.1f}".rstrip("0").rstrip(".")


def svg(motif: str, colour: str, letter: str = "") -> str:
    out = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">']
    for sh in shapes(motif, letter):
        kind, fill = sh[0], (colour if sh[-1] == "bg" else sh[-1])
        if kind == "circle":
            out.append(f'<circle cx="{_f(sh[1])}" cy="{_f(sh[2])}" r="{_f(sh[3])}" fill="{fill}"/>')
        elif kind == "ellipse":
            out.append(f'<ellipse cx="{_f(sh[1])}" cy="{_f(sh[2])}" rx="{_f(sh[3])}" ry="{_f(sh[4])}" fill="{fill}"/>')
        elif kind == "rect":
            out.append(f'<rect x="{_f(sh[1])}" y="{_f(sh[2])}" width="{_f(sh[3])}" height="{_f(sh[4])}" fill="{fill}"/>')
        elif kind == "poly":
            out.append(f'<polygon points="{" ".join(f"{_f(x)},{_f(y)}" for x, y in sh[1])}" fill="{fill}"/>')
        elif kind == "letter":
            out.append(f'<text x="32" y="43.5" text-anchor="middle" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" '
                       f'font-size="32" font-weight="700" fill="{fill}">{html.escape(sh[1])}</text>')
    out.append("</svg>")
    return "".join(out)


# ---------- PNG (Pillow) ----------

def _font(size: int, bold: bool = True) -> ImageFont.ImageFont:
    names = ("DejaVuSans-Bold.ttf", "Arial Bold.ttf", "arialbd.ttf") if bold else ("DejaVuSans.ttf", "Arial.ttf", "arial.ttf")
    for name in names:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def _draw(img: Image.Image, motif: str, colour: str, letter: str, x0: float, y0: float, size: float) -> None:
    """Draw the emblem with its 64-unit grid scaled to `size` pixels at (x0, y0)."""
    k = size / 64
    d = ImageDraw.Draw(img)
    P = lambda x, y: (x0 + x * k, y0 + y * k)  # noqa: E731
    for sh in shapes(motif, letter):
        kind, fill = sh[0], (colour if sh[-1] == "bg" else sh[-1])
        if kind == "circle":
            (a, b), (c, e) = P(sh[1] - sh[3], sh[2] - sh[3]), P(sh[1] + sh[3], sh[2] + sh[3])
            d.ellipse((a, b, c, e), fill=fill)
        elif kind == "ellipse":
            (a, b), (c, e) = P(sh[1] - sh[3], sh[2] - sh[4]), P(sh[1] + sh[3], sh[2] + sh[4])
            d.ellipse((a, b, c, e), fill=fill)
        elif kind == "rect":
            (a, b), (c, e) = P(sh[1], sh[2]), P(sh[1] + sh[3], sh[2] + sh[4])
            d.rectangle((a, b, c, e), fill=fill)
        elif kind == "poly":
            d.polygon([P(x, y) for x, y in sh[1]], fill=fill)
        elif kind == "letter":
            font = _font(int(34 * k))
            cx, cy = P(32, 32.5)
            d.text((cx, cy), sh[1], font=font, fill=fill, anchor="mm")


def _png(img: Image.Image, out_size: tuple[int, int]) -> bytes:
    buf = io.BytesIO()
    img.resize(out_size, Image.LANCZOS).save(buf, "PNG", optimize=True)
    return buf.getvalue()


@lru_cache(maxsize=64)
def icon_png(motif: str, colour: str, letter: str, size: int, kind: str = "any") -> bytes:
    """App icons. "any": the disc on transparent; "maskable": full-bleed colour with the picture in the
    safe zone (Android crops it to its own shape); "apple": cream square (iOS adds its own corners)."""
    S = size * 4  # drawn 4× larger, then reduced, for smooth edges
    if kind == "maskable":
        img = Image.new("RGBA", (S, S), colour)
        _draw(img, motif, colour, letter, S * 0.14, S * 0.14, S * 0.72)
    elif kind == "apple":
        img = Image.new("RGBA", (S, S), CREAM)
        _draw(img, motif, colour, letter, S * 0.08, S * 0.08, S * 0.84)
    else:
        img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        _draw(img, motif, colour, letter, 0, 0, S)
    return _png(img, (size, size))


@lru_cache(maxsize=32)
def share_png(motif: str, colour: str, letter: str, name: str, tagline: str) -> bytes:
    """1200×630 share picture (WhatsApp, Facebook): the emblem, the town's name and a line about the site."""
    return _share(motif, colour, letter, name, tagline, lambda size, bold: _font(size, bold))


FONTS = Path(__file__).resolve().parent / "fonts"
LOCAL = {"te": ("noto-sans-telugu-bold.ttf", "మన ఊరు", "మార్కెట్ ధరలు, బస్సులు, ప్రకటనలు, వైద్యులు, దుకాణాలు, తెలుగులో"),
         "kn": ("noto-sans-kannada-bold.ttf", "ನಮ್ಮ ಊರು", "ಮಾರುಕಟ್ಟೆ ಬೆಲೆ, ಬಸ್ಸುಗಳು, ಪ್ರಕಟಣೆಗಳು, ವೈದ್ಯರು, ಅಂಗಡಿಗಳು, ಕನ್ನಡದಲ್ಲಿ")}


@lru_cache(maxsize=16)
def share_png_local(motif: str, colour: str, letter: str, name: str, lang: str) -> bytes | None:
    """The same picture in Telugu or Kannada. None when this machine can't join their letters properly (Pillow needs
    the FriBiDi library for that): broken letters would be worse than the English picture."""
    if lang not in LOCAL or not features.check("raqm"):
        return None
    file, site, tagline = LOCAL[lang]
    return _share(motif, colour, letter, name, tagline, lambda size, bold: ImageFont.truetype(str(FONTS / file), size), site)


def _share(motif: str, colour: str, letter: str, name: str, tagline: str, font, site: str = "Mana Ooru") -> bytes:
    W, H, k = 1200, 630, 2
    img = Image.new("RGBA", (W * k, H * k), CREAM)
    d = ImageDraw.Draw(img)
    d.rectangle((0, 0, W * k, 14 * k), fill=colour)
    d.rectangle((0, (H - 14) * k, W * k, H * k), fill=GREEN_DARK)
    _draw(img, motif, colour, letter, 90 * k, 165 * k, 300 * k)
    title = font(int(96 * k if len(name) <= 11 else 72 * k), True)
    d.text((450 * k, 270 * k), name, font=title, fill="#1E2A24", anchor="ls")
    # Two pieces: the Telugu and Kannada fonts have no English letters.
    d.text((452 * k, 345 * k), site, font=font(40 * k, True), fill=GREEN_DARK, anchor="ls")
    d.text((452 * k + d.textlength(site, font=font(40 * k, True)), 345 * k), " · mana-ooru.com", font=_font(40 * k), fill=GREEN_DARK, anchor="ls")
    words, lines, line = tagline.split(), [], ""
    for w in words:  # wrap to the space on the right
        if len(line) + len(w) + 1 > 34 and line:
            lines.append(line)
            line = w
        else:
            line = f"{line} {w}".strip()
    lines.append(line)
    for i, ln in enumerate(lines[:3]):
        x = 452 * k
        for n, part in enumerate(ln.split(",")):  # the Telugu and Kannada fonts have no comma either
            for text, f in ((",", _font(34 * k, bold=False)), (part, font(34 * k, False)))[0 if n else 1:]:
                d.text((x, (410 + i * 48) * k), text, font=f, fill="#4A564F", anchor="ls")
                x += d.textlength(text, font=f)
    return _png(img, (W, H))


TRIP_CARDS = {  # emblem, colour, letter, then the city's name in each language
    "hyderabad": ("charminar", "#115950", "H", {"en": "Hyderabad", "te": "హైదరాబాద్", "kn": "ಹೈದರಾಬಾದ್"}),
    "visakhapatnam": ("lighthouse", "#0E5E9C", "V", {"en": "Visakhapatnam", "te": "విశాఖపట్నం", "kn": "ವಿಶಾಖಪಟ್ಟಣ"}),
    "bengaluru": ("tree", "#2F7D4A", "B", {"en": "Bengaluru", "te": "బెంగళూరు", "kn": "ಬೆಂಗಳೂರು"}),
    "vijayawada": ("barrage", "#1F6F78", "V", {"en": "Vijayawada", "te": "విజయవాడ", "kn": "ವಿಜಯವಾಡ"}),
}
THREE_DAYS = {"vijayawada"}  # the others are four
TRIP_LINE = {"te": "{} రోజుల కుటుంబ యాత్ర, మ్యాప్‌లు, బడ్జెట్", "kn": "{} ದಿನಗಳ ಕುಟುಂಬ ಪ್ರವಾಸ, ನಕ್ಷೆ, ಬಜೆಟ್", "en": "{} days with the family, maps and a trip budget"}
TRIP_DAYS = {"te": ("నాలుగు", "మూడు"), "kn": ("ನಾಲ್ಕು", "ಮೂರು"), "en": ("Four", "Three")}


# The page that lists them all.
ALL_TRIPS = ("charminar", "#115950", "T", {"en": "Family trips", "te": "కుటుంబ యాత్రలు", "kn": "ಕುಟುಂಬ ಪ್ರವಾಸಗಳು"})


@lru_cache(maxsize=15)
def trip_card(city: str, lang: str) -> bytes:
    """One public image per trip and language, independent of the sender's private itinerary."""
    *args, names = TRIP_CARDS.get(city, ALL_TRIPS)

    def line(code: str) -> str:
        if city not in TRIP_CARDS:
            return ", ".join(trip[3][code] for trip in TRIP_CARDS.values())
        return TRIP_LINE[code].format(TRIP_DAYS[code][city in THREE_DAYS])

    if lang in LOCAL and features.check("raqm"):
        file, site, _ = LOCAL[lang]
        return _share(*args, names[lang], line(lang), lambda size, bold: ImageFont.truetype(str(FONTS / file), size), site)
    return share_png(*args, names["en"], line("en"))
