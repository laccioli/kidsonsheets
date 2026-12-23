"""Letra da peça do quadro: colunas font, bold, italic e underline em campaign_board_items.

Revision ID: 0020_board_item_font
Revises: 0019_board_item_author
Create Date: 2026-12-23
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0020_board_item_font"
down_revision: str | Sequence[str] | None = "0019_board_item_author"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.add_column(
        "campaign_board_items",
        sa.Column("font", sa.Text(), nullable=False, server_default=sa.text("''")),
    )
    op.add_column(
        "campaign_board_items",
        sa.Column("bold", sa.Boolean(), nullable=False, server_default=sa.text("0")),
    )
    op.add_column(
        "campaign_board_items",
        sa.Column("italic", sa.Boolean(), nullable=False, server_default=sa.text("0")),
    )
    op.add_column(
        "campaign_board_items",
        sa.Column("underline", sa.Boolean(), nullable=False, server_default=sa.text("0")),
    )


def downgrade() -> None:
    op.drop_column("campaign_board_items", "underline")
    op.drop_column("campaign_board_items", "italic")
    op.drop_column("campaign_board_items", "bold")
    op.drop_column("campaign_board_items", "font")
