"""People offer to be their town's editor

Revision ID: 0056
Revises: 0055
Create Date: 2026-12-06
"""
import sqlalchemy as sa
from alembic import op


revision = '0056'
down_revision = '0055'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'volunteer_applications',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_volunteer_applications_location'), nullable=False),
        sa.Column('name', sa.String(120), nullable=False),
        sa.Column('phone', sa.String(15), nullable=False),
        sa.Column('email', sa.String(255), nullable=True),
        sa.Column('languages', sa.String(40), nullable=False),
        sa.Column('hours', sa.String(20), nullable=False),
        sa.Column('about', sa.Text(), nullable=False),
        sa.Column('status', sa.String(12), nullable=False, server_default='new'),
        sa.Column('closed_on', sa.Date(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('new', 'contacted', 'accepted', 'declined')", name='volunteer_status'),
    )
    op.create_index('ix_volunteer_applications_location_id', 'volunteer_applications', ['location_id'])


def downgrade() -> None:
    op.drop_table('volunteer_applications')
