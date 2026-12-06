"""Property listings (rent and sale: houses, rooms, PGs, plots, land, shops) and dealer plans.
Rental board posts move into the new table, keeping their reference and private key.

Revision ID: 0058
Revises: 0057
Create Date: 2026-12-06
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = '0058'
down_revision = '0057'
branch_labels = None
depends_on = None


def _in(col, values):
    return f"{col} IN (" + ", ".join(f"'{v}'" for v in values) + ")"


def upgrade() -> None:
    op.create_table(
        'property_dealers',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_property_dealers_location'), nullable=False),
        sa.Column('name', sa.String(80), nullable=False),
        sa.Column('firm', sa.String(120)),
        sa.Column('phone', sa.String(20), nullable=False),
        sa.Column('is_builder', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('key_hash', sa.String(64), unique=True),
        sa.Column('plan_until', sa.Date(), nullable=False),
        sa.Column('max_listings', sa.SmallInteger(), nullable=False, server_default='15'),
        sa.Column('note', sa.String(300)),
        sa.Column('status', sa.String(20), nullable=False, server_default='published'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(_in('status', ('draft', 'published', 'archived')), name='property_dealer_status'),
    )
    op.create_index('ix_property_dealers_location_id', 'property_dealers', ['location_id'])
    op.create_table(
        'properties',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_properties_location'), nullable=False),
        sa.Column('deal', sa.String(4), nullable=False),
        sa.Column('kind', sa.String(12), nullable=False),
        sa.Column('title', sa.String(140), nullable=False),
        sa.Column('description', sa.Text(), nullable=False),
        sa.Column('locality', sa.String(120)),
        sa.Column('town_id', sa.Integer(), sa.ForeignKey('towns.id', ondelete='SET NULL')),
        sa.Column('price_rupees', sa.BigInteger(), nullable=False),
        sa.Column('negotiable', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('deposit_rupees', sa.Integer()),
        sa.Column('size_value', sa.Float()),
        sa.Column('size_unit', sa.String(5)),
        sa.Column('bedrooms', sa.SmallInteger()),
        sa.Column('for_whom', sa.String(10)),
        sa.Column('facing', sa.String(5)),
        sa.Column('approval_note', sa.String(80)),
        sa.Column('poster_type', sa.String(8), nullable=False, server_default='owner'),
        sa.Column('dealer_id', sa.Integer(), sa.ForeignKey('property_dealers.id', ondelete='SET NULL')),
        sa.Column('contact_name', sa.String(80), nullable=False),
        sa.Column('contact_phone', sa.String(20), nullable=False),
        sa.Column('photos', JSONB(), nullable=False, server_default='[]'),
        sa.Column('lang', sa.String(2), nullable=False, server_default='en'),
        sa.Column('expires_on', sa.Date(), nullable=False),
        sa.Column('reference', sa.String(20), nullable=False, unique=True),
        sa.Column('manage_hash', sa.String(64), nullable=False),
        sa.Column('resolved_at', sa.DateTime(timezone=True)),
        sa.Column('status', sa.String(20), nullable=False, server_default='published'),
        sa.Column('published_at', sa.DateTime(timezone=True)),
        sa.Column('editor_note', sa.Text()),
        sa.Column('boosted_until', sa.Date()),
        sa.Column('boost_ref', sa.String(60)),
        sa.Column('boost_requested_at', sa.DateTime(timezone=True)),
        sa.Column('views', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('calls', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint(_in('status', ('draft', 'published', 'archived')), name='property_status'),
        sa.CheckConstraint(_in('deal', ('rent', 'sale')), name='property_deal'),
        sa.CheckConstraint(_in('kind', ('house', 'plot', 'land', 'commercial', 'room', 'pg', 'other')), name='property_kind'),
        sa.CheckConstraint(_in('poster_type', ('owner', 'broker', 'builder')), name='property_poster'),
        sa.CheckConstraint('price_rupees >= 0', name='property_price'),
    )
    for col in ('location_id', 'deal', 'kind', 'town_id', 'dealer_id', 'contact_phone'):
        op.create_index(f'ix_properties_{col}', 'properties', [col])
    # Rental board posts become rent listings (same reference and private key, so posters keep managing them).
    op.execute("""
        INSERT INTO properties (location_id, deal, kind, title, description, locality, town_id, price_rupees, deposit_rupees,
            bedrooms, for_whom, poster_type, contact_name, contact_phone, lang, expires_on, reference, manage_hash, resolved_at,
            status, published_at, editor_note, boosted_until, boost_ref, boost_requested_at, created_at, updated_at)
        SELECT location_id, 'rent',
            CASE subtype WHEN 'shop' THEN 'commercial' WHEN 'room' THEN 'room' WHEN 'pg' THEN 'pg' WHEN 'other' THEN 'other' ELSE 'house' END,
            title, description, area, town_id, coalesce(price_rupees, 0), deposit_rupees, bedrooms, for_whom,
            CASE WHEN by_owner IS FALSE THEN 'broker' ELSE 'owner' END, contact_name, contact_phone, lang, expires_on, reference,
            manage_hash, resolved_at, status, published_at,
            CASE WHEN status = 'draft' THEN coalesce(editor_note || ' ', '') || 'Posted before the Property page: check it, then publish.' ELSE editor_note END,
            boosted_until, boost_ref, boost_requested_at, created_at, updated_at
        FROM classifieds WHERE kind = 'rent' AND status <> 'archived'
    """)
    op.execute("UPDATE classifieds SET status = 'archived' WHERE kind = 'rent' AND status <> 'archived'")
    op.drop_constraint('content_report_kind', 'content_reports', type_='check')
    op.create_check_constraint('content_report_kind', 'content_reports',
                               "target_kind IN ('board', 'job', 'wish', 'news', 'question', 'answer', 'property')")


def downgrade() -> None:
    op.execute("DELETE FROM content_reports WHERE target_kind = 'property'")
    op.drop_constraint('content_report_kind', 'content_reports', type_='check')
    op.create_check_constraint('content_report_kind', 'content_reports',
                               "target_kind IN ('board', 'job', 'wish', 'news', 'question', 'answer')")
    op.drop_table('properties')
    op.drop_table('property_dealers')
