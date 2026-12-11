"""Instagram posts about the town: editors paste a post's link, residents suggest one for an editor to
approve. Only the link (its short code) is stored, never the photo or caption.

Revision ID: 0062
Revises: 0061
Create Date: 2026-12-11
"""
import sqlalchemy as sa
from alembic import op

revision = '0062'
down_revision = '0061'
branch_labels = None
depends_on = None


def _in(col, values):
    return f"{col} IN (" + ", ".join(f"'{v}'" for v in values) + ")"


def upgrade() -> None:
    op.create_table(
        'insta_posts',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name='fk_insta_posts_location'), nullable=False),
        sa.Column('shortcode', sa.String(40), nullable=False),
        sa.Column('kind', sa.String(8), nullable=False, server_default='p'),
        sa.Column('handle', sa.String(40)),
        sa.Column('note', sa.String(300)),
        sa.Column('source', sa.String(10), nullable=False, server_default='editor'),
        sa.Column('submitter_contact', sa.String(120)),
        sa.Column('status', sa.String(20), nullable=False, server_default='draft'),
        sa.Column('published_at', sa.DateTime(timezone=True)),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('location_id', 'shortcode', name='uq_insta_posts_location_shortcode'),
        sa.CheckConstraint(_in('status', ('draft', 'published', 'archived')), name='insta_post_status'),
        sa.CheckConstraint(_in('source', ('editor', 'resident')), name='insta_post_source'),
    )
    op.create_index('ix_insta_posts_location_id', 'insta_posts', ['location_id'])


def downgrade() -> None:
    op.drop_index('ix_insta_posts_location_id', 'insta_posts')
    op.drop_table('insta_posts')
