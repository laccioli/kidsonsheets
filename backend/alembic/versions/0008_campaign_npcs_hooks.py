"""NPCs e ganchos da mesa: tabelas campaign_npcs e campaign_hooks.

Revision ID: 0008_campaign_npcs_hooks
Revises: 0007_campaign_rolls
Create Date: 2026-12-20
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008_campaign_npcs_hooks"
down_revision: str | Sequence[str] | None = "0007_campaign_rolls"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Só cria tabelas novas (nunca batch_alter_table: recriar tabela apaga filhos em cascata).
    op.create_table(
        "campaign_npcs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("category", sa.Text(), nullable=False),
        sa.Column("note", sa.Text(), nullable=False, server_default=sa.text("''")),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_npcs_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_campaign_npcs"),
    )
    op.create_index("ix_campaign_npcs_campaign_id", "campaign_npcs", ["campaign_id"])

    op.create_table(
        "campaign_hooks",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("campaign_id", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("used", sa.Boolean(), nullable=False, server_default=sa.text("0")),
        sa.Column("created_at", sa.DateTime(), nullable=False),
        sa.ForeignKeyConstraint(
            ["campaign_id"],
            ["campaigns.id"],
            name="fk_campaign_hooks_campaign_id_campaigns",
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name="pk_campaign_hooks"),
    )
    op.create_index("ix_campaign_hooks_campaign_id", "campaign_hooks", ["campaign_id"])


def downgrade() -> None:
    op.drop_index("ix_campaign_hooks_campaign_id", table_name="campaign_hooks")
    op.drop_table("campaign_hooks")
    op.drop_index("ix_campaign_npcs_campaign_id", table_name="campaign_npcs")
    op.drop_table("campaign_npcs")
