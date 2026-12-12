"""The town league: every week, towns where a game is on are compared, with no names at all.

Two boards from the anonymous game results each town already keeps: "most played" (Padham finishes plus
quiz finishes this week) and "sharpest" (median Padham time, fewer seconds is better). A town needs
MIN_PLAYS finishes in the week to be ranked, so one person can't put a town on top. Shown only when at
least two towns are ranked. With one town, the same numbers make a shared goal: this week's plays against
last week's ("beat last week: 87 of 120").
"""

from __future__ import annotations

from datetime import date, timedelta
from statistics import median

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import locations
from .. import services as svc
from ..db import get_db
from ..models import GameResult
from . import games, quiz

router = APIRouter(prefix="/api", tags=["games"])
MIN_PLAYS = 5  # finishes in a week before a town is ranked


def _town_week(db: Session, monday: date) -> dict | None:
    """This town's week, or None when neither game is on here."""
    padham_on, quiz_on = games.state(db)["on"], quiz.state(db)["on"]
    if not padham_on and not quiz_on:
        return None
    times = db.scalars(select(GameResult.seconds).where(
        GameResult.game.in_(games.GAMES), GameResult.day >= monday, GameResult.day <= monday + timedelta(days=6))).all()
    wrong = db.scalars(select(GameResult.hints).where(GameResult.game == quiz.GAME, GameResult.day == monday)).all()
    h = locations.here()
    return {"slug": h.slug, "name_en": h.name_en, "name_te": h.name_te,
            "plays": len(times) + len(wrong),
            "median_seconds": round(median(times)) if len(times) >= MIN_PLAYS else None,
            "quiz_average": round(quiz.QUESTIONS - sum(wrong) / len(wrong), 1) if wrong else None}


def table(db: Session, monday: date) -> list[dict]:
    rows = []
    for town in locations.published():
        with locations.using(town):
            row = _town_week(db, monday)
        if row and row["plays"] >= MIN_PLAYS:
            rows.append(row)
    return rows


def _ranked(rows: list[dict]) -> dict:
    most = sorted(rows, key=lambda r: (-r["plays"], r["slug"]))
    sharp = sorted((r for r in rows if r["median_seconds"] is not None), key=lambda r: (r["median_seconds"], r["slug"]))
    return {"most_played": [r["slug"] for r in most], "sharpest": [r["slug"] for r in sharp]}


@router.get("/games/league")
def league(db: Session = Depends(get_db)):
    """This town's week against last week (a shared goal), and the league when two or more towns are ranked."""
    here = locations.here().slug
    monday = quiz.week_of(svc.local_today())
    mine = _town_week(db, monday)
    if mine is None:
        return {"enabled": False}
    before = _town_week(db, monday - timedelta(days=7))
    rows = table(db, monday)
    last = table(db, monday - timedelta(days=7))
    out = {"enabled": True, "week": monday.isoformat(), "min_plays": MIN_PLAYS, "here": here,
           "plays": mine["plays"], "last_plays": before["plays"] if before else 0, "league": None}
    if len(rows) >= 2:
        out["league"] = {"towns": {r["slug"]: r for r in rows}, **_ranked(rows), "last_week": None}
        if len(last) >= 2:
            lr = _ranked(last)
            names = {r["slug"]: {"en": r["name_en"], "te": r["name_te"]} for r in last}
            out["league"]["last_week"] = {"most_played": names[lr["most_played"][0]],
                                          "sharpest": names[lr["sharpest"][0]] if lr["sharpest"] else None}
    return out
