"""Tela escolhida no relato de bug: coluna screen em bug_reports.

Revision ID: 0022_bug_report_screen
Revises: 0021_board_photo_frame
Create Date: 2026-12-25
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0022_bug_report_screen"
down_revision: str | Sequence[str] | None = "0021_board_photo_frame"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só add_column (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.add_column(
        "bug_reports",
        sa.Column("screen", sa.Text(), nullable=False, server_default=sa.text("''")),
    )


def downgrade() -> None:
    op.drop_column("bug_reports", "screen")
