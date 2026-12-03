"""Push subscribers in a city can choose their area (area notices reach only that area)

Revision ID: 0034
Revises: 0033
Create Date: 2026-12-03
"""
import sqlalchemy as sa
from alembic import op


revision = '0034'
down_revision = '0033'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('push_subscriptions', sa.Column('area_id', sa.Integer(), nullable=True))
    op.create_foreign_key('fk_push_subscriptions_area_id_towns', 'push_subscriptions', 'towns', ['area_id'], ['id'], ondelete='SET NULL')
    op.create_index('ix_push_subscriptions_area_id', 'push_subscriptions', ['area_id'])


def downgrade() -> None:
    op.drop_index('ix_push_subscriptions_area_id', table_name='push_subscriptions')
    op.drop_constraint('fk_push_subscriptions_area_id_towns', 'push_subscriptions', type_='foreignkey')
    op.drop_column('push_subscriptions', 'area_id')
