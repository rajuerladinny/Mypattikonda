"""Messages from people, for an admin who looks after every town (app/message_alerts.py)."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends
from sqlalchemy.orm import Session

from .. import locations, message_alerts, staff_phones
from .. import services as svc
from ..auth import require_every_town
from ..db import SessionLocal, get_db
from ..models import PushSubscription

router = APIRouter(prefix="/api/admin/messages", tags=["admin"])


@router.get("/waiting", dependencies=[Depends(require_every_town)])
def waiting(db: Session = Depends(get_db)):
    """What people sent that nobody has answered yet, in every town: each with the tab it is dealt with in."""
    return [{"slug": t.slug, "name_en": t.name_en, "name_te": t.name_te, "second_lang": t.second_lang, "kind": kind, "count": n,
             "path": locations.path(f"/admin?tab={message_alerts.KINDS[kind][2].replace(' ', '%20')}", t)}
            for t, kind, n in message_alerts.waiting(db)]


def _say_on(sub_id: int) -> None:
    with locations.all_towns(), SessionLocal() as db:
        sub = db.get(PushSubscription, sub_id)
        if sub:
            message_alerts.say_on(db, sub)


@router.post("/alerts", dependencies=[Depends(require_every_town)])
def alerts(data: staff_phones.PhoneIn, background: BackgroundTasks, db: Session = Depends(get_db)):
    """"New message" alerts on this admin's phone, for every town."""
    first = bool(data.on) and not message_alerts.phones(db)
    on, added = staff_phones.switch(db, data, message_alerts.READERS)
    if first:
        message_alerts.start(db, svc.local_now())
    if added:
        background.add_task(_say_on, added.id)
    return {"on": on}
