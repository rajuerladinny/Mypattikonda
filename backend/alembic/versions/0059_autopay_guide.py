"""Guides for every town (state left empty): the first is "See and stop all your Autopays".

Revision ID: 0059
Revises: 0058
Create Date: 2026-12-06
"""
import json

import sqlalchemy as sa
from alembic import op

revision = '0059'
down_revision = '0058'
branch_labels = None
depends_on = None


def upgrade() -> None:
    from app.guides_content import NATIONAL_GUIDES
    cols = ("slug", "icon", "title_en", "title_te", "summary_en", "summary_te", "where_en", "where_te", "documents", "steps",
            "tips_en", "tips_te", "online_url", "online_label", "directory_category", "sort_order")
    stmt = sa.text(
        f"INSERT INTO guides ({', '.join(cols)}, status, state, created_at, updated_at) VALUES ("
        + ", ".join(f"CAST(:{c} AS JSONB)" if c in ("documents", "steps") else f":{c}" for c in cols)
        + ", 'published', NULL, now(), now()) ON CONFLICT (slug) DO NOTHING")
    for g in NATIONAL_GUIDES:
        row = {"tips_en": None, "tips_te": None, **g}
        row["documents"], row["steps"] = json.dumps(row["documents"], ensure_ascii=False), json.dumps(row["steps"], ensure_ascii=False)
        op.get_bind().execute(stmt, {c: row[c] for c in cols})


def downgrade() -> None:
    from app.guides_content import NATIONAL_GUIDES
    for g in NATIONAL_GUIDES:
        op.get_bind().execute(sa.text("DELETE FROM guides WHERE slug = :s"), {"s": g["slug"]})
