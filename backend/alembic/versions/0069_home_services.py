"""Home services: local workers (plumbers, electricians, beauticians...) residents book by time slot.

Workers sign up and wait for an editor; residents book a slot (one open booking per worker per slot),
the worker accepts or declines from a private link, and the resident rates the job once it is done.

Revision ID: 0069
Revises: 0068
Create Date: 2026-12-12
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '0069'
down_revision = '0068'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'service_workers',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_service_workers_location'), nullable=False, index=True),
        sa.Column('name', sa.String(80), nullable=False),
        sa.Column('phone', sa.String(20), nullable=False, index=True),
        sa.Column('skills', postgresql.JSONB(), server_default='[]', nullable=False),
        sa.Column('area', sa.String(120), nullable=True),
        sa.Column('about', sa.Text(), nullable=True),
        sa.Column('charges', sa.String(160), nullable=True),
        sa.Column('years', sa.Integer(), nullable=True),
        sa.Column('photo_key', sa.String(255), nullable=True),
        sa.Column('photo_variants', postgresql.JSONB(), server_default='[]', nullable=False),
        sa.Column('photo_width', sa.Integer(), nullable=True),
        sa.Column('photo_height', sa.Integer(), nullable=True),
        sa.Column('off_days', postgresql.JSONB(), server_default='[]', nullable=False),
        sa.Column('verified', sa.Boolean(), server_default='false', nullable=False),
        sa.Column('lang', sa.String(2), nullable=False, server_default='te'),
        sa.Column('reference', sa.String(20), nullable=False, unique=True),
        sa.Column('manage_hash', sa.String(64), nullable=False),
        sa.Column('status', sa.String(20), nullable=False, server_default='draft'),
        sa.Column('rating_sum', sa.Integer(), server_default='0', nullable=False),
        sa.Column('rating_count', sa.Integer(), server_default='0', nullable=False),
        sa.Column('jobs_done', sa.Integer(), server_default='0', nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("status IN ('draft', 'published', 'archived')", name='service_worker_status'),
    )
    op.create_table(
        'service_bookings',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_service_bookings_location'), nullable=False, index=True),
        sa.Column('worker_id', sa.Integer(), sa.ForeignKey('service_workers.id', ondelete='CASCADE'), nullable=False, index=True),
        sa.Column('skill', sa.String(40), nullable=False),
        sa.Column('day', sa.Date(), nullable=False, index=True),
        sa.Column('slot', sa.String(5), nullable=False),
        sa.Column('name', sa.String(80), nullable=False),
        sa.Column('phone', sa.String(20), nullable=False),
        sa.Column('area', sa.String(120), nullable=True),
        sa.Column('address', sa.String(240), nullable=True),
        sa.Column('problem', sa.Text(), nullable=False),
        sa.Column('status', sa.String(20), nullable=False, server_default='requested'),
        sa.Column('worker_note', sa.String(240), nullable=True),
        sa.Column('reference', sa.String(20), nullable=False, unique=True),
        sa.Column('resident_hash', sa.String(64), nullable=False),
        sa.Column('stars', sa.Integer(), nullable=True),
        sa.Column('review', sa.Text(), nullable=True),
        sa.Column('reviewed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("status IN ('requested', 'accepted', 'declined', 'cancelled', 'done')", name='service_booking_status'),
        sa.CheckConstraint("slot IN ('08-11', '11-14', '14-17', '17-20')", name='service_booking_slot'),
    )
    op.create_index('uq_service_booking_open_slot', 'service_bookings', ['worker_id', 'day', 'slot'], unique=True,
                    postgresql_where=sa.text("status IN ('requested', 'accepted')"))


def downgrade() -> None:
    op.drop_index('uq_service_booking_open_slot', table_name='service_bookings')
    op.drop_table('service_bookings')
    op.drop_table('service_workers')
