"""One source-linked, unverified research queue for Bengaluru, with no public Place writes."""
import csv
from datetime import date
from pathlib import Path

from sqlalchemy import bindparam, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from . import locations
from .models import Category, FieldLead, Place, SurveyStreet
from .osm_import import _norm
from .routers.pilot_field import PLAN_STREETS


def prepare_fieldwork(db: Session) -> tuple[int, int]:
    town = locations.get("bengaluru")
    if not town:
        return 0, 0
    with locations.using(town):
        streets = {name.strip().casefold() for name in db.scalars(select(SurveyStreet.name))}
        todo = [dict(location_id=town.id, name=name, zone=zone, status="todo")
                for name, zone in PLAN_STREETS if name.casefold() not in streets]
        categories = {c.slug: c for c in db.scalars(select(Category))}
        names = {_norm(name) for name in db.scalars(select(Place.name_en))}
        refs = {}
        sources = set()
        for ref, name, source, hint in db.execute(select(FieldLead.ref, FieldLead.name, FieldLead.source_url, FieldLead.area_hint)):
            refs[ref] = (source, hint)
            names.add(_norm(name))
            sources.add(source)
        leads = []
        refresh = []
        with Path(__file__).with_name("data").joinpath("kodigehalli-osm.csv").open(encoding="utf8") as f:
            for row in csv.DictReader(f):
                key = row["osm_ref"]
                kind, number = key.split("/")
                ref = f"OSM-{kind[0].upper()}{number}"
                source = "https://www.openstreetmap.org/" + key
                cat = categories.get(row["category"])
                name = row["name"]
                hint = f'~{row["approx_metres"]} m · Sowmya Sankalp'
                old_hint = f'~{row["legacy_lake_metres"]} m · Sadaramangala Lake'
                if refs.get(ref) == (source, old_hint):
                    # Only refresh a generated hint, never a reviewer edit or an entrance coordinate.
                    refresh.append(dict(old_ref=ref, old_url=source, old_hint=old_hint, new_hint=hint))
                if not cat or ref in refs or source in sources or _norm(name) in names:
                    continue
                names.add(_norm(name))
                leads.append(dict(location_id=town.id, ref=ref, name=name, category_id=cat.id,
                                  category_hint=cat.name_en[:60], source_url=source,
                                  research_date=date(2026, 12, 13), status="needs_review",
                                  area_hint=hint,
                                  notes="© OpenStreetMap contributors (ODbL) · Map lead only"))
        if refresh:
            table = FieldLead.__table__
            db.execute(table.update().where(
                table.c.location_id == town.id, table.c.ref == bindparam("old_ref"),
                table.c.source_url == bindparam("old_url"), table.c.area_hint == bindparam("old_hint"),
            ).values(area_hint=bindparam("new_hint")), refresh)
        for model, rows in ((SurveyStreet, todo), (FieldLead, leads)):
            if rows:
                db.execute(insert(model.__table__).values(rows).on_conflict_do_nothing())
        db.commit()
        return len(leads), len(todo)
