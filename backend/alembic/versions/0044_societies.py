"""Apartment and residents' associations, and the notices they post

Revision ID: 0044
Revises: 0043
Create Date: 2026-12-04
"""
import sqlalchemy as sa
from alembic import op


revision = '0044'
down_revision = '0043'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'societies',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_societies_location'), nullable=False),
        sa.Column('name', sa.String(120), nullable=False),
        sa.Column('area_id', sa.Integer(), sa.ForeignKey('towns.id', ondelete='SET NULL'), nullable=True),
        sa.Column('address', sa.String(200), nullable=True),
        sa.Column('homes', sa.Integer(), nullable=True),
        sa.Column('contact_name', sa.String(80), nullable=False),
        sa.Column('phone_sealed', sa.Text(), nullable=False),
        sa.Column('message', sa.Text(), nullable=True),
        sa.Column('key_hash', sa.String(64), nullable=True, unique=True),
        sa.Column('status', sa.String(10), nullable=False, server_default='pending'),
        sa.Column('approved_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('editor_note', sa.String(300), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('pending', 'approved', 'suspended')", name='society_status'),
    )
    op.create_index('ix_societies_location_id', 'societies', ['location_id'])
    op.create_index('ix_societies_area_id', 'societies', ['area_id'])
    op.add_column('notices', sa.Column('society_id', sa.Integer(), sa.ForeignKey('societies.id', ondelete='CASCADE'), nullable=True))
    op.create_index('ix_notices_society_id', 'notices', ['society_id'])


def downgrade() -> None:
    op.drop_index('ix_notices_society_id', 'notices')
    op.drop_column('notices', 'society_id')
    op.drop_table('societies')
