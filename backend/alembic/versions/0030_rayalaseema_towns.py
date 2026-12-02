"""Mana Ooru: Kurnool, Guntakal, Gooty and Anantapur as draft towns

Each stays a draft (hidden from visitors and search engines) until it has local editors and checked
content. Centres are approximate town centres, used for the weather and distances.

Revision ID: 0030
Revises: 0029
Create Date: 2026-12-02
"""
from alembic import op


revision = '0030'
down_revision = '0029'
branch_labels = None
depends_on = None

TOWNS = (
    ("kurnool", "Kurnool", "కర్నూలు", "Kurnool", "కర్నూలు", 15.83, 78.04, "Kurnool", "Kurnool", "city", 3),
    ("guntakal", "Guntakal", "గుంతకల్లు", "Anantapur", "అనంతపురం", 15.17, 77.38, "Guntakal", "Anantapur", "town", 4),
    ("gooty", "Gooty", "గుత్తి", "Anantapur", "అనంతపురం", 15.12, 77.63, "Gooty", "Anantapur", "town", 5),
    ("anantapur", "Anantapur", "అనంతపురం", "Anantapur", "అనంతపురం", 14.68, 77.60, "Anantapur", "Anantapur", "city", 6),
)


def upgrade() -> None:
    for slug, en, te, dist, dist_te, lat, lng, market, mdist, kind, order in TOWNS:
        op.execute(
            "INSERT INTO locations (slug, name_en, name_te, district, district_te, state, latitude, longitude, mandi_market, "
            f"mandi_district, kind, second_lang, status, sort_order) VALUES ('{slug}', '{en}', '{te}', '{dist}', '{dist_te}', "
            f"'Andhra Pradesh', {lat}, {lng}, '{market}', '{mdist}', '{kind}', 'te', 'draft', {order}) ON CONFLICT (slug) DO NOTHING")


def downgrade() -> None:
    # Only towns nobody has started filling in are removed.
    slugs = ", ".join(f"'{t[0]}'" for t in TOWNS)
    op.execute(f"DELETE FROM locations l WHERE slug IN ({slugs}) AND NOT EXISTS "
               "(SELECT 1 FROM admin_users a WHERE a.location_id = l.id) AND NOT EXISTS "
               "(SELECT 1 FROM places p WHERE p.location_id = l.id)")
