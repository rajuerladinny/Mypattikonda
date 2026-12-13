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
        sequences = {trip: [] for trip in trips}
        for r in rows("stop_times"):
            s = r["stop_id"]
            station = stops[s]["parent_station"] or s
            stations[station].add(trips[r["trip_id"]])
            sequences[r["trip_id"]].append((int(r["stop_sequence"]), station))
        if len(stations) != 88 or set.union(*stations.values()) != {"purple", "pink", "green", "yellow"}:
            raise ValueError("Network changed. Check the BMRCL map before updating.")
        lines = {}
        required = set()
        for station, routes in stations.items():
            for a in routes:
                for b in routes - {a}:
                    required.add((f"{station}:{a}", f"{station}:{b}"))
        allowed = {(r["from_stop_id"], r["to_stop_id"]) for r in rows("transfers")
                   if r["transfer_type"] in ("0", "2")}
        if required != allowed:
            raise ValueError("Review platform changes")
        for line in sorted(set(trips.values())):
            full = max((seq for trip, seq in sequences.items() if trips[trip] == line), key=len)
            order = [station for _, station in sorted(full)]
            if len(set(order)) != len(order) or set(order) != {s for s in stations if line in stations[s]}:
                raise ValueError(f"Missing full trip on {line}")
            lines[line] = min(order, order[::-1])
        # Includes endpoint order and shared station IDs. Recheck against BMRCL before repinning.
        digest = hashlib.sha256(json.dumps(lines, sort_keys=True).encode()).hexdigest()
        if digest != "2d131510f21e1d53bc7e59c36a20b71e08e36e46d86dc9e9b3af8e47af25bf08":
            raise ValueError(f"Review station order: {digest}")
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
                    end=date("feed_end_date"), lines=lines, stations=result)


if __name__ == "__main__":
    data = build(Path(sys.argv[1]))
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")).replace('},{"id"', '},\n{"id"') + "\n", encoding="utf8")
