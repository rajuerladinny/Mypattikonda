"""Weekly photo contest: entries (shown after an editor approves them) and one vote per phone per week

Revision ID: 0049
Revises: 0048
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql


revision = '0049'
down_revision = '0048'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'contest_entries',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_contest_entries_location'), nullable=False),
        sa.Column('week', sa.Date(), nullable=False),
        sa.Column('name', sa.String(60), nullable=False),
        sa.Column('caption', sa.String(200)),
        sa.Column('storage_key', sa.String(255), nullable=False),
        sa.Column('variants', postgresql.JSONB(), nullable=False, server_default='[]'),
        sa.Column('width', sa.Integer(), nullable=False),
        sa.Column('height', sa.Integer(), nullable=False),
        sa.Column('status', sa.String(20), nullable=False, server_default='pending'),
        sa.Column('sender_hash', sa.String(64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status in ('pending', 'approved')", name='contest_entry_status'),
    )
    op.create_index('ix_contest_entries_location_id', 'contest_entries', ['location_id'])
    op.create_index('ix_contest_entries_week', 'contest_entries', ['week'])
    op.create_table(
        'contest_votes',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_contest_votes_location'), nullable=False),
        sa.Column('week', sa.Date(), nullable=False),
        sa.Column('entry_id', sa.Integer(), sa.ForeignKey('contest_entries.id', ondelete='CASCADE'), nullable=False),
        sa.Column('voter_hash', sa.String(64), nullable=False),
        sa.Column('ip_hash', sa.String(64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('location_id', 'week', 'voter_hash', name='uq_contest_votes_voter'),
    )
    op.create_index('ix_contest_votes_location_id', 'contest_votes', ['location_id'])
    op.create_index('ix_contest_votes_entry_id', 'contest_votes', ['entry_id'])


def downgrade() -> None:
    op.drop_table('contest_votes')
    op.drop_table('contest_entries')
