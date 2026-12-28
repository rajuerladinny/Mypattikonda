"""Database engine, sessions, and multi-town ("Mana Ooru") data isolation.

Every town's content lives in the same tables, tagged with ``location_id``. Isolation is automatic:

* ``current_location`` holds the town of the running request (set by ``locations.LocationMiddleware``,
  or by ``locations.using`` in background jobs and scripts).
* Models that mix in ``LocationScoped`` get a ``location_id`` column whose default is that town, so new
  rows land in the right town without any router code.
* The ``do_orm_execute`` hook below adds ``WHERE location_id = <current town>`` to every ORM SELECT,
  UPDATE and DELETE on those models (including joins, relationship loads and ``Session.get``), so one
  town can never read or change another town's rows by accident.

With no town set (migrations, one-off maintenance) nothing is filtered, and inserting a town-owned row
fails loudly instead of guessing. Code that must see every town passes the execution option
``all_locations=True``.
"""

from collections.abc import Iterator
from contextvars import ContextVar
from dataclasses import dataclass

from sqlalchemy import ForeignKey, String, create_engine, event, or_
from sqlalchemy.orm import (DeclarativeBase, Mapped, ORMExecuteState, Session, declared_attr, mapped_column,
                            sessionmaker, with_loader_criteria)

from .config import get_settings


class Base(DeclarativeBase):
    pass


@dataclass(frozen=True, slots=True)
class Here:
    """The town a request is about: a read-only copy of its Location row, safe to share between threads."""

    id: int
    slug: str
    name_en: str
    name_te: str
    district: str
    district_te: str | None
    state: str
    latitude: float
    longitude: float
    mandi_market: str
    status: str
    kind: str = "town"  # "town", or "city" (organised in areas, e.g. Bengaluru)
    second_lang: str = "te"  # the town's own language besides English: "te" Telugu, "kn" Kannada, "hi" Hindi (names only)
    mandi_district: str | None = None  # district name in the Agmarknet price data
    logo: tuple[str, str] | None = None  # (motif, colour) an admin chose; None: the built-in emblem


current_location: ContextVar[Here | None] = ContextVar("current_location", default=None)


class NoLocation(RuntimeError):
    """A town-owned row was created with no town chosen."""


def current_location_id() -> int:
    here = current_location.get()
    if here is None:
        raise NoLocation("No town is set for this database write. Use locations.using(...) in scripts.")
    return here.id


class LocationScoped:
    """Mixin for content that belongs to one town. See the module docstring."""

    @declared_attr
    def location_id(cls) -> Mapped[int]:
        # with_loader_criteria also reads this on the mixin itself (to build its cache key), where there is
        # no table yet; the constraint name only matters on real tables.
        table = getattr(cls, "__tablename__", "location_scoped")
        return mapped_column(ForeignKey("locations.id", ondelete="RESTRICT", name=f"fk_{table}_location"),
                             index=True, default=current_location_id)


def current_state() -> str | None:
    here = current_location.get()
    return here.state if here is not None else None


class StateScoped:
    """Mixin for content that belongs to a state, not a town: government schemes and how-to guides.
    Empty state = applies everywhere (central schemes). A town sees its own state's rows and the
    everywhere rows, so Andhra Pradesh's MeeSeva guide never shows in Bengaluru."""

    state: Mapped[str | None] = mapped_column(String(80), index=True, default=current_state)


@event.listens_for(Session, "do_orm_execute")
def _only_this_town(state: ORMExecuteState) -> None:
    if not (state.is_select or state.is_update or state.is_delete) or state.is_column_load:
        return
    if state.execution_options.get("all_locations"):
        return
    here = current_location.get()
    if here is None:
        return
    loc_id, home_state = here.id, here.state
    state.statement = state.statement.options(
        with_loader_criteria(LocationScoped, lambda cls: cls.location_id == loc_id, include_aliases=True),
        with_loader_criteria(StateScoped, lambda cls: or_(cls.state.is_(None), cls.state == home_state), include_aliases=True))


# More connections than requests are let in at a time (crowd.py), so a request never waits for one while it blocks a worker.
engine = create_engine(get_settings().database_url, pool_pre_ping=True, pool_size=5, max_overflow=15, pool_timeout=10)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    db.info.pop("editor_id", None)
    try:
        yield db
    finally:
        db.close()
