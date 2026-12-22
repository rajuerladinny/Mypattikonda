"""Page titles short enough for a search result: about 60 characters are shown, and the rest is cut off.
What the page is about and its town come first; the site's name goes at the end, and only when there is room
(search results show the site's name above the title anyway)."""

import re
import unicodedata

ROOM = 60


def width(text: str) -> int:
    """How many letters wide a title looks: Telugu and Kannada vowel signs and joiners take no room of their own."""
    return sum(unicodedata.category(c) not in ("Mn", "Me", "Cf") for c in text)


def _shorter(title: str) -> list[str]:
    """The title, then shorter and shorter versions of it that still say what the page is about."""
    out = [title]
    name = title.split(" · ")[0]  # "Srisailam · శ్రీశైలం": the page in the other language has the other name
    if name != title:
        out.append(name)
    plain = re.sub(r"\s*\([^()]*\)$", "", name)  # "Update Aadhaar (address, mobile number, photo)"
    if plain != name:
        out.append(plain)
    head, colon, tail = plain.partition(": ")
    if colon:  # "Emergency numbers for Adoni: ambulance, police, fire"
        items = _items(tail)
        out += [f"{head}: {', '.join(items[:n])}" for n in range(len(items) - 1, 0, -1)]
    what, near, where = plain.partition(" near ")
    if near and not colon:  # "Preschools, play schools and tuition centres near Hoodi, Bengaluru"
        items = _items(what)
        out += [f"{' and '.join(items[:n])} near {where}" for n in range(min(len(items) - 1, 2), 0, -1)]
    return [v.replace("Grocery near", "Grocery stores near") for v in out]


def _items(text: str) -> list[str]:
    return re.split(r", (?:and )?| and (?=[^,]*$)", text)


def fit(title: str, endings: list[str]) -> str:
    """The longest version of the title that fits with one of the endings (tried in order), or the shortest there is."""
    versions = _shorter(title)
    return next((v + end for v in versions for end in endings if width(v + end) <= ROOM), versions[-1] + endings[-1])
