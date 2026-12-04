"""Last dates people must not miss (exam applications, admissions, scheme applications, document drives)

Revision ID: 0047
Revises: 0046
Create Date: 2026-12-04

No rows are added: every last date is entered by an editor from the official page and checked there.
"""
import sqlalchemy as sa
from alembic import op


revision = '0047'
down_revision = '0046'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'deadlines',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('state', sa.String(80), nullable=True, index=True),
        sa.Column('kind', sa.String(12), nullable=False),
        sa.Column('title_en', sa.String(200), nullable=False),
        sa.Column('title_te', sa.String(240), nullable=True),
        sa.Column('body_en', sa.Text(), nullable=True),
        sa.Column('body_te', sa.Text(), nullable=True),
        sa.Column('opens_on', sa.Date(), nullable=True),
        sa.Column('last_day', sa.Date(), nullable=False, index=True),
        sa.Column('source_url', sa.Text(), nullable=False),
        sa.Column('checked_on', sa.Date(), nullable=True),
        sa.Column('status', sa.String(20), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("status IN ('draft', 'published', 'archived')", name='deadline_status'),
        sa.CheckConstraint("kind IN ('exam', 'admission', 'scheme', 'documents', 'tax', 'other')", name='deadline_kind'),
    )


def downgrade() -> None:
    op.drop_table('deadlines')
