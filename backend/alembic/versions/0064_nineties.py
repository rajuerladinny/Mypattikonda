"""90s Memories: "I remember!" taps on the nostalgia cards, and residents' memories of the old town (editor-approved).

Revision ID: 0064
Revises: 0063
Create Date: 2026-12-12
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '0064'
down_revision = '0063'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'memory_votes',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_memory_votes_location'), nullable=False, index=True),
        sa.Column('card', sa.String(40), nullable=False, index=True),
        sa.Column('voter_hash', sa.String(64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.UniqueConstraint('card', 'voter_hash', name='uq_memory_vote'),
    )
    op.create_table(
        'memories',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_memories_location'), nullable=False, index=True),
        sa.Column('body', sa.Text(), nullable=False),
        sa.Column('place', sa.String(120), nullable=True),
        sa.Column('year_text', sa.String(40), nullable=True),
        sa.Column('name', sa.String(80), nullable=True),
        sa.Column('photo_key', sa.String(255), nullable=True),
        sa.Column('photo_variants', postgresql.JSONB(), server_default='[]', nullable=False),
        sa.Column('photo_width', sa.Integer(), nullable=True),
        sa.Column('photo_height', sa.Integer(), nullable=True),
        sa.Column('contact_phone', sa.String(20), nullable=False),
        sa.Column('lang', sa.String(2), nullable=False, server_default='te'),
        sa.Column('reference', sa.String(20), nullable=False, unique=True),
        sa.Column('status', sa.String(20), nullable=False, server_default='draft'),
        sa.Column('published_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("status IN ('draft', 'published', 'archived')", name='memory_status'),
    )


def downgrade() -> None:
    op.drop_table('memories')
    op.drop_table('memory_votes')
