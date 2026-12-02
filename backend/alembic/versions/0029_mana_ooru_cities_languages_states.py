"""Mana Ooru: cities with areas, a second language per town (Kannada for Bengaluru), state-wide content

- locations: kind (town/city), second_lang (te/kn), mandi_district (Agmarknet district name).
- schemes and guides: state. Empty = everywhere (central schemes). Existing state schemes and every
  guide so far are Andhra Pradesh's.
- Bengaluru added as a draft city.

Revision ID: 0029
Revises: 0028
Create Date: 2026-12-02
"""
from alembic import op
import sqlalchemy as sa


revision = '0029'
down_revision = '0028'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('locations', sa.Column('mandi_district', sa.String(length=80), nullable=True))
    op.add_column('locations', sa.Column('kind', sa.String(length=10), server_default='town', nullable=False))
    op.add_column('locations', sa.Column('second_lang', sa.String(length=2), server_default='te', nullable=False))
    op.create_check_constraint('location_kind', 'locations', "kind IN ('town', 'city')")
    op.create_check_constraint('location_second_lang', 'locations', "second_lang IN ('te', 'kn')")
    op.execute("UPDATE locations SET mandi_district = 'Kurnool' WHERE slug IN ('pattikonda', 'adoni')")
    op.execute(
        "INSERT INTO locations (slug, name_en, name_te, district, district_te, state, latitude, longitude, mandi_market, "
        "mandi_district, kind, second_lang, status, sort_order) VALUES ('bengaluru', 'Bengaluru', 'ಬೆಂಗಳೂರು', "
        "'Bengaluru Urban', 'ಬೆಂಗಳೂರು ನಗರ', 'Karnataka', 12.97, 77.59, 'Bangalore', 'Bangalore', 'city', 'kn', 'draft', 2) "
        "ON CONFLICT (slug) DO NOTHING")

    for table in ('schemes', 'guides'):
        op.add_column(table, sa.Column('state', sa.String(length=80), nullable=True))
        op.create_index(f'ix_{table}_state', table, ['state'])
    op.execute("UPDATE schemes SET state = 'Andhra Pradesh' WHERE level = 'state'")
    op.execute("UPDATE guides SET state = 'Andhra Pradesh'")


def downgrade() -> None:
    for table in ('schemes', 'guides'):
        op.drop_index(f'ix_{table}_state', table_name=table)
        op.drop_column(table, 'state')
    # Bengaluru goes only if nothing was added to it.
    op.execute("DELETE FROM locations l WHERE slug = 'bengaluru' AND NOT EXISTS "
               "(SELECT 1 FROM admin_users a WHERE a.location_id = l.id)")
    op.drop_constraint('location_second_lang', 'locations', type_='check')
    op.drop_constraint('location_kind', 'locations', type_='check')
    op.drop_column('locations', 'second_lang')
    op.drop_column('locations', 'kind')
    op.drop_column('locations', 'mandi_district')
