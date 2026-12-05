"""Linhas e véus da mesa: campaigns.lines_and_veils.

Revision ID: 0003_lines_and_veils
Revises: 0002_campaigns
Create Date: 2026-12-05
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003_lines_and_veils"
down_revision: str | Sequence[str] | None = "0002_campaigns"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # ALTER TABLE direto, sem batch: em modo batch o SQLite recria `campaigns` e, com as chaves
    # estrangeiras ligadas, o DROP da tabela antiga apaga em cascata todos os `campaign_members`.
    op.add_column(
        "campaigns",
        sa.Column("lines_and_veils", sa.Text(), nullable=False, server_default=sa.text("''")),
    )


def downgrade() -> None:
    # Mesmo motivo: nada de batch aqui (SQLite 3.35+ aceita DROP COLUMN).
    op.execute("ALTER TABLE campaigns DROP COLUMN lines_and_veils")
