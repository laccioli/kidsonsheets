"""Configurações do site editáveis pelo administrador: tabela app_settings.

Revision ID: 0005_app_settings
Revises: 0004_must_change_password
Create Date: 2026-12-05
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0005_app_settings"
down_revision: str | Sequence[str] | None = "0004_must_change_password"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só cria a tabela nova; nenhuma tabela existente é tocada.
    op.create_table(
        "app_settings",
        sa.Column("key", sa.Text(), nullable=False),
        sa.Column("value", sa.Text(), nullable=False),
        sa.PrimaryKeyConstraint("key", name="pk_app_settings"),
    )


def downgrade() -> None:
    op.drop_table("app_settings")
