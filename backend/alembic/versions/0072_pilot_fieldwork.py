"""Pilot fieldwork: research leads, street survey, apartment amenities.

Revision ID: 0072
Revises: 0071
Create Date: 2026-12-13
"""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision = '0072'
down_revision = '0071'
branch_labels = None
depends_on = None


def _location(table: str) -> sa.Column:
    return sa.Column('location_id', sa.Integer(), sa.ForeignKey('locations.id', ondelete='RESTRICT', name=f'fk_{table}_location'),
                     nullable=False, index=True)


def _stamps() -> list[sa.Column]:
    return [sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False)]


def upgrade() -> None:
    op.add_column('places', sa.Column('amenities', postgresql.ARRAY(sa.Text()), server_default='{}', nullable=False))
    op.create_table(
        'field_leads',
        sa.Column('id', sa.Integer(), primary_key=True),
        _location('field_leads'),
        sa.Column('ref', sa.String(20), nullable=False),
        sa.Column('category_hint', sa.String(60), nullable=False),
        sa.Column('category_id', sa.Integer(), sa.ForeignKey('categories.id', ondelete='SET NULL'), nullable=True),
        sa.Column('name', sa.String(200), nullable=False),
        sa.Column('area_hint', sa.String(120), nullable=True),
        sa.Column('pin_lead', sa.String(6), nullable=True),
        sa.Column('source_url', sa.Text(), nullable=True),
        sa.Column('extra_source', sa.Text(), nullable=True),
        sa.Column('research_date', sa.Date(), nullable=True),
        sa.Column('status', sa.String(14), nullable=False, server_default='needs_review'),
        sa.Column('latitude', sa.Float(), nullable=True),
        sa.Column('longitude', sa.Float(), nullable=True),
        sa.Column('address', sa.Text(), nullable=True),
        sa.Column('pin', sa.String(6), nullable=True),
        sa.Column('reviewer', sa.String(80), nullable=True),
        sa.Column('checked_on', sa.Date(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('place_id', sa.Integer(), sa.ForeignKey('places.id', ondelete='SET NULL'), nullable=True),
        *_stamps(),
        sa.UniqueConstraint('location_id', 'ref', name='uq_field_leads_ref'),
        sa.CheckConstraint("status IN ('needs_review', 'confirmed', 'rejected', 'added')", name='field_lead_status'),
    )
    op.create_table(
        'survey_streets',
        sa.Column('id', sa.Integer(), primary_key=True),
        _location('survey_streets'),
        sa.Column('name', sa.String(120), nullable=False),
        sa.Column('zone', sa.String(10), nullable=False, server_default='unknown'),
        sa.Column('status', sa.String(12), nullable=False, server_default='todo'),
        sa.Column('reviewer', sa.String(80), nullable=True),
        sa.Column('categories', sa.String(300), nullable=True),
        sa.Column('surveyed_on', sa.Date(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        *_stamps(),
        sa.UniqueConstraint('location_id', 'name', name='uq_survey_streets_name'),
        sa.CheckConstraint("status IN ('todo', 'in_progress', 'done')", name='survey_street_status'),
        sa.CheckConstraint("zone IN ('unknown', 'core', 'extended', 'outside')", name='survey_street_zone'),
    )


def downgrade() -> None:
    op.drop_table('survey_streets')
    op.drop_table('field_leads')
    op.drop_column('places', 'amenities')
