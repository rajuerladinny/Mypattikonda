"""Jewellers' daily gold and silver rates, and the Jewellers shop category

Revision ID: 0057
Revises: 0056
Create Date: 2026-12-06
"""
import sqlalchemy as sa
from alembic import op


revision = '0057'
down_revision = '0056'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'metal_rates',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_metal_rates_location'), nullable=False),
        sa.Column('place_id', sa.Integer(), sa.ForeignKey('places.id', ondelete='CASCADE'), nullable=False),
        sa.Column('day', sa.Date(), nullable=False),
        sa.Column('gold22', sa.Integer(), nullable=True),
        sa.Column('gold24', sa.Integer(), nullable=True),
        sa.Column('silver', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('place_id', 'day', name='uq_metal_rate_place_day'),
    )
    op.create_index('ix_metal_rates_location_id', 'metal_rates', ['location_id'])
    op.create_index('ix_metal_rates_place_id', 'metal_rates', ['place_id'])
    op.create_index('ix_metal_rates_day', 'metal_rates', ['day'])
    # Categories are shared by all towns; published so jewellers can be listed and found.
    op.execute("INSERT INTO categories (slug, group_key, name_en, name_te, sort_order, status, created_at, updated_at) "
               "VALUES ('jewellers', 'shops', 'Jewellers', 'బంగారు దుకాణాలు', 25, 'published', now(), now()) "
               "ON CONFLICT (slug) DO NOTHING")


def downgrade() -> None:
    op.drop_table('metal_rates')
    op.execute("DELETE FROM categories WHERE slug = 'jewellers' AND NOT EXISTS (SELECT 1 FROM places WHERE places.category_id = categories.id)")
