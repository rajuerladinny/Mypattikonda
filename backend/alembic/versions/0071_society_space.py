"""Members-only space for apartment associations: residents join, the association approves, members post.

Revision ID: 0071
Revises: 0070
Create Date: 2026-12-13
"""
import sqlalchemy as sa
from alembic import op

revision = '0071'
down_revision = '0070'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('societies', sa.Column('members_enabled', sa.Boolean(), server_default='false', nullable=False))
    op.create_table(
        'society_members',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_society_members_location'), nullable=False, index=True),
        sa.Column('society_id', sa.Integer(), sa.ForeignKey('societies.id', ondelete='CASCADE'), nullable=False, index=True),
        sa.Column('name', sa.String(80), nullable=False),
        sa.Column('phone_sealed', sa.Text(), nullable=False),
        sa.Column('phone_hash', sa.String(64), nullable=False),
        sa.Column('note', sa.String(300), nullable=True),
        sa.Column('status', sa.String(10), nullable=False, server_default='pending'),
        sa.Column('key_hash', sa.String(64), nullable=True, unique=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('approved_at', sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("status IN ('pending', 'approved', 'removed')", name='society_member_status'),
        sa.UniqueConstraint('society_id', 'phone_hash', name='uq_society_members_phone'),
    )
    op.create_table(
        'society_posts',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_society_posts_location'), nullable=False, index=True),
        sa.Column('society_id', sa.Integer(), sa.ForeignKey('societies.id', ondelete='CASCADE'), nullable=False, index=True),
        sa.Column('member_id', sa.Integer(), sa.ForeignKey('society_members.id', ondelete='CASCADE'), nullable=True, index=True),
        sa.Column('kind', sa.String(14), nullable=False, server_default='discussion'),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('removed', sa.Boolean(), nullable=False, server_default='false'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("kind IN ('announcement', 'maintenance', 'event', 'buy-sell', 'discussion')", name='society_post_kind'),
    )


def downgrade() -> None:
    op.drop_table('society_posts')
    op.drop_table('society_members')
    op.drop_column('societies', 'members_enabled')
