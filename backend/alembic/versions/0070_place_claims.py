"""Owners claim their listing: "Is this your business?" An editor checks and approves.

Revision ID: 0070
Revises: 0069
Create Date: 2026-12-13
"""
import sqlalchemy as sa
from alembic import op

revision = '0070'
down_revision = '0069'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'place_claims',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_place_claims_location'), nullable=False, index=True),
        sa.Column('place_id', sa.Integer(), sa.ForeignKey('places.id', ondelete='CASCADE'), nullable=False, index=True),
        sa.Column('name', sa.String(80), nullable=False),
        sa.Column('role', sa.String(10), nullable=False, server_default='owner'),
        sa.Column('phone_sealed', sa.Text(), nullable=False),
        sa.Column('phone_hash', sa.String(64), nullable=False, index=True),
        sa.Column('note', sa.String(500), nullable=True),
        sa.Column('status', sa.String(10), nullable=False, server_default='pending'),
        sa.Column('editor_note', sa.String(300), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('decided_at', sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("status IN ('pending', 'approved', 'rejected')", name='place_claim_status'),
        sa.CheckConstraint("role IN ('owner', 'manager', 'family', 'staff')", name='place_claim_role'),
    )


def downgrade() -> None:
    op.drop_table('place_claims')
