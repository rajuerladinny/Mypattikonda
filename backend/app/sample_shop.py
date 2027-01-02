"""The sample shop page (/shops/demo) in Telugu. Shop owners in the Telugu towns open it from the offer they are sent.

A listing has one description, as its owner typed it, so the sample's Telugu is kept here. It was read and approved by the
site's owner. It is used only while the page still has the English it was written from: an editor's change is never hidden."""

from __future__ import annotations

from .models import Place
from .seed import DEMO_SHOP

TELUGU = {
    "summary": "ఇది డబ్బు చెల్లించి పెట్టుకునే షాపు పేజీకి కల్పిత నమూనా. ఇక్కడి వివరాలన్నీ నమూనా మాత్రమే.",
    "description": ("షాపు యజమానికి ఎలాంటి పేజీ వస్తుందో ఈ నమూనా చూపిస్తుంది: షాపు ఫోటో, వస్తువుల ఫోటోలు, తెరిచే సమయాలు, దగ్గరి గుర్తు, "
                    "కాల్, వాట్సాప్ బటన్లు. ఈ పేజీని అందరితో పంచుకోవచ్చు. మొబైల్ షాపుకు కూడా ఇలాగే ఉంటుంది; అందులో ఫోన్ బ్రాండ్లు, "
                    "యాక్సెసరీస్, రిపేర్ల వివరాలు ఉంటాయి."),
    "landmark": "నమూనా గుర్తు: మెయిన్ బస్టాండ్ దగ్గర",
    "address": "నమూనా చిరునామా, పత్తికొండ (కల్పితం)",
    "offerings": [
        {"title": "కాటన్ చీరలు", "description": "రోజూ కట్టుకునే చేనేత, ప్రింటెడ్ కాటన్ చీరలు.",
         "items": ["చేనేత కాటన్", "ప్రింటెడ్ కాటన్", "మంగళగిరి తరహా అంచులు"]},
        {"title": "పండుగ చీరలు", "description": "పెళ్లిళ్లకు, పండుగలకు పట్టు, పట్టు మిశ్రమ చీరలు.",
         "items": ["పట్టు", "పట్టు మిశ్రమం", "పెళ్లికూతురి చీరలు"]},
        {"title": "డ్రెస్ మెటీరియల్స్", "description": "కుట్టని సెట్లు, మీటర్ల లెక్కన బట్ట.",
         "items": ["కాటన్ సెట్లు", "చుడీదార్ మెటీరియల్స్", "దుపట్టాలు"]},
    ],
}


def _words(offerings: list[dict] | None) -> list[tuple]:
    return [(o.get("title"), o.get("description"), tuple(o.get("items") or [])) for o in offerings or []]


def telugu(place: Place) -> dict | None:
    if not place.is_fictional or place.slug != DEMO_SHOP["slug"]:
        return None
    same = all(getattr(place, k) == DEMO_SHOP[k] for k in ("summary", "description", "landmark", "address"))
    return TELUGU if same and _words(place.offerings) == _words(DEMO_SHOP["offerings"]) else None
