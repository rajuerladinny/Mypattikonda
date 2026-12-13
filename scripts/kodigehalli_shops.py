"""Build the public shop layer from OpenStreetMap Overpass JSON. No directory or editor records."""
import json
import math
import sys
from pathlib import Path

# Public retail tags only. Exclude generic POIs and unsuitable tags for groceries.
TYPES = {
    "supermarket": "kirana", "convenience": "kirana", "general": "kirana",
    "greengrocer": "produce", "bakery": "bakery", "dairy": "dairy", "nuts": "nuts",
    "hairdresser": "salon", "beauty": "salon", "mobile_phone": "mobile", "electronics": "electronics",
    "stationery": "stationery", "gift": "gift", "hardware": "hardware", "clothes": "clothing",
}
ANCHOR = (13.004874, 77.730565)


def collect(elements):
    shops = []
    for item in elements:
        tags = item.get("tags", {})
        name = tags.get("name", "").strip()
        point = item.get("center", item)
        kind = TYPES.get(tags.get("shop"))
        if tags.get("shop") == "department_store" and name in {"Reliance Smart", "City Super Bazaar", "DusMinute"}:
            kind = "kirana"
        if (not kind or not name or name in {"Stationary store", "Casio", "Maruthi Novelty"}
                or tags.get("access") in {"private", "no"} or tags.get("disused") == "yes"):
            continue
        if "lat" not in point or "lon" not in point:
            continue
        lat, lng = point["lat"], point["lon"]
        a, b = map(math.radians, (lat - ANCHOR[0], lng - ANCHOR[1]))
        h = math.sin(a/2)**2 + math.cos(math.radians(lat))*math.cos(math.radians(ANCHOR[0]))*math.sin(b/2)**2
        if 12742 * math.asin(math.sqrt(h)) > 5:
            continue
        shops.append(dict(ref=f"{item['type']}/{item['id']}", name=name, kind=kind,
                          latitude=round(lat, 6), longitude=round(lng, 6)))
    return sorted(shops, key=lambda shop: shop["ref"])


if __name__ == "__main__":
    payload = json.loads(Path(sys.argv[1]).read_text())
    rows = collect(payload if isinstance(payload, list) else payload["elements"])
    target = Path(__file__).resolve().parents[1] / "frontend/src/components/kodigehalli-shops.json"
    target.write_text("[\n" + ",\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n]\n")
