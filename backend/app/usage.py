"""What each town actually uses, from the page-view counts (no visitor data).

- `section_views`: views per section ("/buses/pattikonda-to-kurnool" counts for "/buses").
- `report`: the sections that carry most visits, and the "quiet" ones: known sections that got almost
  no visits (under 0.5% of the town's views) once the town has enough visits to tell (500 in the period).
  Quiet sections step back on the home page (behind "All sections"); nothing is removed or hidden from
  search engines. Emergency and the legal pages are never called quiet.
"""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import services as svc
from .models import PageStat

ENOUGH_VIEWS = 500
QUIET_SHARE = 0.005
CORE_SHARE = 0.8
# Always kept up front, however few visits they get: people need them rarely but urgently, or by law.
KEEP = {"/emergency", "/contact", "/privacy", "/terms", "/about", "/alerts"}


def known_sections() -> list[str]:
    from .routers.pages import STATIC_SITEMAP  # the public pages every town has
    return sorted({"/" + p.split("/")[0] for p in STATIC_SITEMAP if p})


def section_views(db: Session, days: int) -> dict[str, int]:
    since = svc.local_today() - timedelta(days=days - 1)
    totals: dict[str, int] = {}
    for path, views in db.execute(select(PageStat.path, func.sum(PageStat.views)).where(PageStat.day >= since)
                                  .group_by(PageStat.path)).all():
        head = "/" + path.strip("/").split("/")[0] if path.strip("/") else "/"
        if head != "/":
            totals[head] = totals.get(head, 0) + int(views)
    return totals


def report(db: Session, days: int = 60) -> dict:
    totals = section_views(db, days)
    total = sum(totals.values())
    ranked = sorted(totals.items(), key=lambda kv: (-kv[1], kv[0]))
    enough = total >= ENOUGH_VIEWS
    core, running = 0, 0
    for _, v in ranked:
        if total and running >= CORE_SHARE * total:
            break
        running += v
        core += 1
    quiet = [p for p in known_sections() if p not in KEEP and totals.get(p, 0) < QUIET_SHARE * total] if enough else []
    return {
        "days": days,
        "total": total,
        "enough": enough,
        "pages": [{"path": p, "views": v, "share": round(v / total, 4) if total else 0} for p, v in ranked],
        "core": core,  # this many sections carry 80% of visits
        "quiet": quiet,
    }
