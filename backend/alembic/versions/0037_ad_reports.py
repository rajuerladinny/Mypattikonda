"""Advertiser report links: a private link per banner ad showing views and clicks per town and month

Revision ID: 0037
Revises: 0036
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op


revision = '0037'
down_revision = '0036'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('ads', sa.Column('report_hash', sa.String(64), nullable=True))
    op.create_unique_constraint('uq_ads_report_hash', 'ads', ['report_hash'])


def downgrade() -> None:
    op.drop_constraint('uq_ads_report_hash', 'ads', type_='unique')
    op.drop_column('ads', 'report_hash')
