"""Mana Ooru phase 1: towns (locations) and per-town content

Every town-owned table gets location_id. Existing rows all belong to Pattikonda (the only town so far),
so they are backfilled with it before the column becomes NOT NULL. Slugs, IFSC codes and similar
become unique per town. Settings that differ per town get the town in their key.

Revision ID: 0028
Revises: 0027
Create Date: 2026-12-02
"""
from alembic import op
import sqlalchemy as sa


revision = '0028'
down_revision = '0027'
branch_labels = None
depends_on = None

# Every table whose rows belong to one town (app.db.LocationScoped).
SCOPED = (
    'ad_stats', 'ads', 'answer_votes', 'answers', 'articles', 'bank_branches', 'blood_donors', 'blood_requests',
    'bus_departures', 'bus_reports', 'bus_routes', 'classifieds', 'content_reports', 'doctors', 'enquiries',
    'essential_numbers', 'events', 'greetings', 'hall_dates', 'history_entries', 'jobs', 'listing_terms', 'local_news',
    'matches', 'merchants', 'missing_alerts', 'notices', 'page_stats', 'payments', 'photos', 'places', 'poll_votes',
    'polls', 'promo_stats', 'push_subscriptions', 'questions', 'screenings', 'search_stats', 'shop_offers', 'shop_plans',
    'slides', 'sponsorships', 'submissions', 'tournaments', 'towns', 'trip_plans', 'visit_stats',
)
# (table, column, old unique constraint) -> unique per town instead.
PER_TOWN_UNIQUE = (
    ('places', 'slug', 'places_slug_key'),
    ('bus_routes', 'slug', 'bus_routes_slug_key'),
    ('articles', 'slug', 'articles_slug_key'),
    ('trip_plans', 'slug', 'trip_plans_slug_key'),
    ('tournaments', 'slug', 'tournaments_slug_key'),
    ('towns', 'slug', 'towns_slug_key'),
    ('bank_branches', 'ifsc', 'bank_branches_ifsc_key'),
    ('blood_donors', 'phone_hash', 'blood_donors_phone_hash_key'),
    ('push_subscriptions', 'endpoint', 'push_subscriptions_endpoint_key'),
)
PER_TOWN_SETTINGS = ('weather_cache', 'town_facts', 'farm_info', 'morning_push')
HOME = 'pattikonda'


def upgrade() -> None:
    locations = op.create_table(
        'locations',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('slug', sa.String(length=40), nullable=False),
        sa.Column('name_en', sa.String(length=80), nullable=False),
        sa.Column('name_te', sa.String(length=80), nullable=False),
        sa.Column('district', sa.String(length=80), nullable=False),
        sa.Column('district_te', sa.String(length=80), nullable=True),
        sa.Column('state', sa.String(length=80), nullable=False),
        sa.Column('latitude', sa.Float(), nullable=False),
        sa.Column('longitude', sa.Float(), nullable=False),
        sa.Column('mandi_market', sa.String(length=80), nullable=False),
        sa.Column('status', sa.String(length=20), server_default='draft', nullable=False),
        sa.Column('sort_order', sa.Integer(), server_default='0', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("status IN ('draft', 'published')", name='location_status'),
        sa.CheckConstraint("slug ~ '^[a-z][a-z0-9-]{1,39}$'", name='location_slug_format'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('slug'),
    )
    # Values copied here (not imported from the app) so this migration never changes after release.
    op.bulk_insert(locations, [
        {'slug': 'pattikonda', 'name_en': 'Pattikonda', 'name_te': 'పత్తికొండ', 'district': 'Kurnool', 'district_te': 'కర్నూలు',
         'state': 'Andhra Pradesh', 'latitude': 15.40, 'longitude': 77.52, 'mandi_market': 'Pattikonda',
         'status': 'published', 'sort_order': 0},
        {'slug': 'adoni', 'name_en': 'Adoni', 'name_te': 'ఆదోని', 'district': 'Kurnool', 'district_te': 'కర్నూలు',
         'state': 'Andhra Pradesh', 'latitude': 15.63, 'longitude': 77.28, 'mandi_market': 'Adoni',
         'status': 'draft', 'sort_order': 1},
    ])
    home = f"(SELECT id FROM locations WHERE slug = '{HOME}')"

    for table in SCOPED:
        op.add_column(table, sa.Column('location_id', sa.Integer(), nullable=True))
        op.execute(f"UPDATE {table} SET location_id = {home}")
        op.alter_column(table, 'location_id', nullable=False)
        op.create_foreign_key(f'fk_{table}_location', table, 'locations', ['location_id'], ['id'], ondelete='RESTRICT')
        op.create_index(f'ix_{table}_location_id', table, ['location_id'])

    for table, column, old in PER_TOWN_UNIQUE:
        op.drop_constraint(old, table, type_='unique')
        op.create_unique_constraint(f'uq_{table}_location_{column}', table, ['location_id', column])
    op.drop_constraint('uq_page_stat', 'page_stats', type_='unique')
    op.create_unique_constraint('uq_page_stat', 'page_stats', ['location_id', 'day', 'path'])
    op.drop_constraint('uq_search_stat', 'search_stats', type_='unique')
    op.create_unique_constraint('uq_search_stat', 'search_stats', ['location_id', 'day', 'query'])
    # Visitor totals were one row per day; now one per town per day.
    op.drop_constraint('visit_stats_pkey', 'visit_stats', type_='primary')
    op.add_column('visit_stats', sa.Column('id', sa.Integer(), sa.Identity(), nullable=False))
    op.create_primary_key('visit_stats_pkey', 'visit_stats', ['id'])
    op.create_unique_constraint('uq_visit_stat', 'visit_stats', ['location_id', 'day'])

    # Editors belong to the town they work on; admins (empty) work on every town.
    op.add_column('admin_users', sa.Column('location_id', sa.Integer(), nullable=True))
    op.execute(f"UPDATE admin_users SET location_id = {home} WHERE role <> 'admin'")
    op.create_foreign_key('fk_admin_users_location', 'admin_users', 'locations', ['location_id'], ['id'], ondelete='RESTRICT')
    op.create_index('ix_admin_users_location_id', 'admin_users', ['location_id'])

    for key in PER_TOWN_SETTINGS:
        op.execute(f"UPDATE site_settings SET key = '{key}@{HOME}' WHERE key = '{key}'")


def downgrade() -> None:
    conn = op.get_bind()
    home = conn.execute(sa.text("SELECT id FROM locations WHERE slug = :s"), {"s": HOME}).scalar()
    for table in SCOPED:
        if conn.execute(sa.text(f"SELECT 1 FROM {table} WHERE location_id <> :h LIMIT 1"), {"h": home}).first():
            raise RuntimeError(f"{table} has content for towns other than {HOME}; export or delete it before downgrading.")

    for key in PER_TOWN_SETTINGS:
        op.execute(f"DELETE FROM site_settings WHERE key LIKE '{key}@%' AND key <> '{key}@{HOME}'")
        op.execute(f"UPDATE site_settings SET key = '{key}' WHERE key = '{key}@{HOME}'")

    op.drop_index('ix_admin_users_location_id', table_name='admin_users')
    op.drop_constraint('fk_admin_users_location', 'admin_users', type_='foreignkey')
    op.drop_column('admin_users', 'location_id')

    op.drop_constraint('uq_visit_stat', 'visit_stats', type_='unique')
    op.drop_constraint('visit_stats_pkey', 'visit_stats', type_='primary')
    op.drop_column('visit_stats', 'id')
    op.create_primary_key('visit_stats_pkey', 'visit_stats', ['day'])
    op.drop_constraint('uq_search_stat', 'search_stats', type_='unique')
    op.create_unique_constraint('uq_search_stat', 'search_stats', ['day', 'query'])
    op.drop_constraint('uq_page_stat', 'page_stats', type_='unique')
    op.create_unique_constraint('uq_page_stat', 'page_stats', ['day', 'path'])
    for table, column, old in PER_TOWN_UNIQUE:
        op.drop_constraint(f'uq_{table}_location_{column}', table, type_='unique')
        op.create_unique_constraint(old, table, [column])

    for table in SCOPED:
        op.drop_index(f'ix_{table}_location_id', table_name=table)
        op.drop_constraint(f'fk_{table}_location', table, type_='foreignkey')
        op.drop_column(table, 'location_id')
    op.drop_table('locations')
