"""Build the bilingual Bengaluru fare table from a reviewed India GTFS metro.zip.
Run python scripts/metro_fares.py path/to/metro.zip. Review line and fare changes before release.
"""
import csv
import hashlib
import io
import json
import sys
from datetime import datetime
from decimal import Decimal
from pathlib import Path
from zipfile import ZipFile

SOURCE = "https://github.com/reclaimchennai/India_GTFS/tree/main/karnataka/bengaluru"
OUT = Path(__file__).resolve().parents[1] / "frontend/src/components/metroFares.json"


def build(path):
    with ZipFile(path) as archive:
        def rows(name):
            with archive.open(name + ".txt") as raw:
                yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))

        info = next(rows("feed_info"))
        stops = {s["stop_id"]: s for s in rows("stops")}
        names = {r["record_id"]: r["translation"] for r in rows("translations")
                 if r["language"] == "kn" and r["table_name"] == "stops" and r["field_name"] == "stop_name"}
        stations = {s: set() for s, r in stops.items() if not r["parent_station"]}
        trips = {t["trip_id"]: t["route_id"] for t in rows("trips")}
        for r in rows("stop_times"):
            s = r["stop_id"]
            stations[stops[s]["parent_station"] or s].add(trips[r["trip_id"]])
        if len(stations) != 88 or set.union(*stations.values()) != {"purple", "pink", "green", "yellow"}:
            raise ValueError("Network changed. Check the BMRCL map before updating.")
        costs = {}
        for row in rows("fare_attributes"):
            price = Decimal(row["price"])
            if row["currency_type"] != "INR" or price not in range(10, 100, 10):
                raise ValueError("Review changed price bands")
            costs[row["fare_id"]] = int(price)
        fares = {}
        for r in rows("fare_rules"):
            pair = r["origin_id"], r["destination_id"]
            if pair in fares or pair[0] == pair[1]:
                raise ValueError(pair)
            fares[pair] = costs[r["fare_id"]]
        ids = sorted(stations, key=lambda s: stops[s]["stop_name"])
        if len(fares) != len(ids) * (len(ids) - 1):
            raise ValueError("Incomplete table")
        result = []
        for s in ids:
            if not stations[s] or not names[s] or any(fares[s, t] != fares[t, s] for t in ids if t != s):
                raise ValueError(s)
            result.append(dict(id=s, en=stops[s]["stop_name"], kn=names[s], lines=sorted(stations[s]),
                               fares=[fares.get((s, t)) for t in ids]))
        def date(field):
            return datetime.strptime(info[field], "%Y%m%d").date().isoformat()
        return dict(source=SOURCE, attribution="India Metro (Reclaim City), © OpenStreetMap contributors",
                    license="https://opendatacommons.org/licenses/odbl/1-0/", version=info["feed_version"],
                    sha256=hashlib.sha256(path.read_bytes()).hexdigest(), start=date("feed_start_date"),
                    end=date("feed_end_date"), stations=result)


if __name__ == "__main__":
    data = build(Path(sys.argv[1]))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace('},{"id"', '},\n{"id"') + "\n", encoding="utf8")
