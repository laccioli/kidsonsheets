"""Troca de senha obrigatória: users.must_change_password.

Revision ID: 0004_must_change_password
Revises: 0003_lines_and_veils
Create Date: 2026-12-05
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004_must_change_password"
down_revision: str | Sequence[str] | None = "0003_lines_and_veils"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # ALTER TABLE direto, sem batch: em modo batch o SQLite recria `users` e, com as chaves
    # estrangeiras ligadas, o DROP da tabela antiga apaga em cascata sessões, fichas e mesas.
    op.add_column(
        "users",
        sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default=sa.text("0")),
    )


def downgrade() -> None:
    # Mesmo motivo: nada de batch aqui (SQLite 3.35+ aceita DROP COLUMN).
    op.execute("ALTER TABLE users DROP COLUMN must_change_password")
