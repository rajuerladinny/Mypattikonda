"""Only explicit checks for the current value can describe a field."""
import hashlib
import json
from datetime import date, timedelta

AGE_DAYS = 90
FIELDS = {
    "name": ("name_en", "name_te"),
    "contact": ("phone", "whatsapp"),
    "hours": ("opening_hours", "hours"),
    "pin": ("latitude", "longitude"),
}


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def evidence(place, key, today):
    values = [getattr(place, col) for col in FIELDS[key]]
    review = (place.field_reviews or {}).get(key)
    signature = digest(values)
    present = (all(v is not None for v in values) if key == "pin"
               else any(v.strip() if isinstance(v, str) else v for v in values))
    current = review and review["signature"] == signature
    if not present:
        state = "missing"
    elif review and not current:
        state = "changed"
    elif not review:
        state = "unchecked"
    elif review["decision"] == "dispute":
        state = "disputed"
    elif key == "hours" and date.fromisoformat(review["date"]) <= today - timedelta(days=AGE_DAYS):
        state = "stale"
    else:
        state = "checked"
    return {"field": key, "state": state, "version": digest([signature, review]),
            "source": review["source"] if current else None, "date": review["date"] if current else None,
            "note": review["note"] if current else None}


def public_checks(place, today):
    result = []
    for key in FIELDS:
        if key not in (place.field_reviews or {}):
            continue
        info = evidence(place, key, today)
        if info["state"] != "missing":
            result.append({k: info[k] for k in ("field", "state", "source", "date")})
    return result
