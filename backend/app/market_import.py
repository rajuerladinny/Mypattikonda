"""Fetch whole districts before writing. Only bounded, sanitised diagnostics reach the editor."""
from __future__ import annotations

import json
import re
from collections import Counter
from datetime import datetime, timezone

from . import data_gov, locations, mandi, services
from .models import MarketImport

LIMIT, MAX_PAGES = 500, 20


def _pages(client, field, area, report):
    rows, seen, total = [], set(), None
    for _ in range(MAX_PAGES):
        meta = {}
        batch = data_gov.records(mandi.get_settings().data_gov_resource, client, timeout=15,
                                 metadata=meta, limit=str(LIMIT), offset=str(len(rows)),
                                 **{f"filters[{field}]": area})
        report["received"] += len(batch)
        total = meta.get("total", total)
        if not batch:
            if total is not None and len(rows) < total:
                raise data_gov.DataGovError("incomplete response")
            return rows
        fingerprint = json.dumps(batch, sort_keys=True)
        if fingerprint in seen:
            raise data_gov.DataGovError("repeated page")
        seen.add(fingerprint)
        rows.extend(batch)
        complete = len(rows) >= total if total is not None else len(batch) < LIMIT
        if complete:
            return rows
    raise data_gov.DataGovError("page limit reached")


def _alias(row):
    name = (mandi._field(row, "market") or "").strip()
    key = mandi.get_settings().data_gov_api_key
    if (key and key.strip() in name) or not re.fullmatch(r"[\w (),.'-]{1,80}", name):
        return ""
    return name


def run(db, client):
    today = services.local_today()
    reports, accepted, owners = {}, [], {}
    failed, worked = None, False
    districts = mandi.districts()
    areas = [("district", d) for d in districts]
    if any(d in districts for d in ("Bangalore", "Bengaluru")):
        areas.append(("state", "Karnataka"))
    for field, area in areas:
        fallback = field == "state"
        if fallback and any(k[0] == "Bangalore" and (today - k[2]).days <= 3 for k in owners):
            continue
        label = "Karnataka (Bengaluru check)" if fallback else area
        report = {"received": 0, "saved": 0, "matched": 0, "rejected": {}, "aliases": [], "latest": None}
        requested = datetime.now(timezone.utc)
        reports[label] = (requested, report)
        try:
            rows = _pages(client, field, area, report)
            worked = True
        except data_gov.DataGovError as exc:
            report.update(status="failed", error=str(exc))
            mandi.log.warning("mandi prices for %s: %s", label, exc)
            failed = exc
            continue
        reasons = Counter()
        report["aliases"] = sorted({name for r in rows if (name := _alias(r))})[:100]
        for row in rows:
            market = mandi._market_of(row)
            if not market or (fallback and market != "Bangalore"):
                reasons["other market"] += 1
                continue
            lot, error = mandi._observation(row)
            if not lot or lot["price_date"] > today:
                reasons[error or "future date"] += 1
                continue
            key = market, lot["commodity"], lot["price_date"]
            if owners.setdefault(key, label) != label:
                reasons["already covered"] += 1
                continue
            report["latest"] = max(report["latest"] or "", lot["price_date"].isoformat())
            report["matched"] += 1
            accepted.append(row)
        report.update(status="matched" if report["matched"] else "no match" if rows else "no report",
                      rejected=dict(reasons))

    changes = {}
    prices, _ = mandi.normalise_all(accepted)
    result = mandi.save(db, prices, mandi.API_SOURCE, changes=changes)
    for key in changes:
        reports[owners[key]][1]["saved"] += 1
    for area, (requested, report) in reports.items():
        record = db.get(MarketImport, area) or MarketImport(area=area)
        record.requested, record.report = requested, report
        if report["status"] != "failed":
            record.succeeded = requested
        db.add(record)
    db.commit()
    if not worked and failed:
        raise failed
    missing = sorted({h.mandi_market for h in locations.everywhere() if h.mandi_market} - {k[0] for k in owners})
    if missing:
        names = sorted({name for _, r in reports.values() for name in r["aliases"]})
        mandi.log.warning("mandi import: no prices for %s, markets sent: %s", ", ".join(missing), ", ".join(names)[:1500])
    return {**result, "skipped": sum(sum(r["rejected"].values()) for _, r in reports.values()),
            "failed": sum(r["status"] == "failed" for _, r in reports.values())}
