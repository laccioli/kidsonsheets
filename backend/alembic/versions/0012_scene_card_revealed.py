"""Cartão da cena descoberto pelos jogadores: coluna revealed em campaign_scene_cards.

Revision ID: 0012_scene_card_revealed
Revises: 0011_campaign_atmosphere
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0012_scene_card_revealed"
down_revision: str | Sequence[str] | None = "0011_campaign_atmosphere"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.add_column(
        "campaign_scene_cards",
        sa.Column("revealed", sa.Boolean(), nullable=False, server_default=sa.text("0")),
    )


def downgrade() -> None:
    op.drop_column("campaign_scene_cards", "revealed")
