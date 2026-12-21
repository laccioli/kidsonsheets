"""Data do relógio da sessão e origem (NPC ou rumor) do cartão da cena.

Revision ID: 0014_scene_source_clock_date
Revises: 0013_hook_status
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0014_scene_source_clock_date"
down_revision: str | Sequence[str] | None = "0013_hook_status"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.add_column("campaign_atmosphere", sa.Column("clock_date", sa.Text(), nullable=True))
    op.add_column("campaign_scene_cards", sa.Column("source_kind", sa.Text(), nullable=True))
    op.add_column("campaign_scene_cards", sa.Column("source_id", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("campaign_scene_cards", "source_id")
    op.drop_column("campaign_scene_cards", "source_kind")
    op.drop_column("campaign_atmosphere", "clock_date")
