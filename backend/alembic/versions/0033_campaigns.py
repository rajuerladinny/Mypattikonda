"""Campaigns: one advertiser's banner or morning-card sponsorship copied into several towns

Revision ID: 0033
Revises: 0032
Create Date: 2026-12-03
"""
import sqlalchemy as sa
from alembic import op


revision = '0033'
down_revision = '0032'
branch_labels = None
depends_on = None


def upgrade() -> None:
    for table in ('ads', 'sponsorships'):
        op.add_column(table, sa.Column('campaign', sa.String(32), nullable=True))
        op.create_index(f'ix_{table}_campaign', table, ['campaign'])


def downgrade() -> None:
    for table in ('ads', 'sponsorships'):
        op.drop_index(f'ix_{table}_campaign', table_name=table)
        op.drop_column(table, 'campaign')
