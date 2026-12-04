"""Trains at the town's railway station, entered by editors from the railway timetable

Revision ID: 0043
Revises: 0042
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import ARRAY


revision = '0043'
down_revision = '0042'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'trains',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_trains_location'), nullable=False),
        sa.Column('number', sa.String(10), nullable=False),
        sa.Column('name', sa.String(120), nullable=False),
        sa.Column('name_te', sa.String(160), nullable=True),
        sa.Column('origin', sa.String(80), nullable=False),
        sa.Column('destination', sa.String(80), nullable=False),
        sa.Column('arrives', sa.Time(), nullable=True),
        sa.Column('departs', sa.Time(), nullable=True),
        sa.Column('days', ARRAY(sa.Integer()), nullable=False, server_default='{}'),
        sa.Column('platform', sa.String(10), nullable=True),
        sa.Column('note', sa.String(200), nullable=True),
        sa.Column('source', sa.String(300), nullable=False),
        sa.Column('verified_at', sa.Date(), nullable=True),
        sa.Column('status', sa.String(20), nullable=False, server_default='draft'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('draft', 'published', 'archived')", name='train_status'),
        sa.CheckConstraint("arrives IS NOT NULL OR departs IS NOT NULL", name='train_time'),
    )
    op.create_index('ix_trains_location_id', 'trains', ['location_id'])


def downgrade() -> None:
    op.drop_table('trains')
