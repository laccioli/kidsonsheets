"""Autor à mostra na peça do quadro: coluna author em campaign_board_items.

Revision ID: 0019_board_item_author
Revises: 0018_campaign_board
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0019_board_item_author"
down_revision: str | Sequence[str] | None = "0018_campaign_board"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.add_column(
        "campaign_board_items",
        sa.Column("author", sa.Text(), nullable=False, server_default=sa.text("''")),
    )


def downgrade() -> None:
    op.drop_column("campaign_board_items", "author")
