"""Modelos ORM (SQLAlchemy 2). O esquema real é criado pela migração do Alembic."""

from datetime import datetime
from typing import Any

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, MetaData, Text, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from app.core.clock import utcnow


class Base(DeclarativeBase):
    # Mesmos nomes de restrição usados na migração inicial.
    metadata = MetaData(
        naming_convention={
            "ix": "ix_%(column_0_label)s",
            "uq": "uq_%(table_name)s_%(column_0_name)s",
            "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
            "pk": "pk_%(table_name)s",
        }
    )


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    username: Mapped[str] = mapped_column(Text, nullable=False)
    username_key: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    discord_id: Mapped[str | None] = mapped_column(Text, nullable=True, unique=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)
    must_change_password: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("0")
    )


class Session(Base):
    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    token_hash: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False)


class Sheet(Base):
    __tablename__ = "sheets"

    id: Mapped[str] = mapped_column(Text, primary_key=True)  # UUID4 em texto (36 caracteres)
    owner_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Sem FK no banco: a integridade do vínculo com a mesa é do serviço (app.services.campaigns).
    campaign_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)
    kind: Mapped[str] = mapped_column(Text, nullable=False, default="pc", server_default=text("'pc'"))
    name: Mapped[str] = mapped_column(Text, nullable=False, default="")
    archetype: Mapped[str] = mapped_column(Text, nullable=False, default="")
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1, server_default=text("1"))
    portrait_file: Mapped[str | None] = mapped_column(Text, nullable=True)
    portrait_rev: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    data: Mapped[dict[str, Any]] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


class Campaign(Base):
    """Mesa. `owner_id` é o mestre; a integridade com `sheets.campaign_id` é do serviço."""

    __tablename__ = "campaigns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    lines_and_veils: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    owner_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    invite_code: Mapped[str] = mapped_column(Text, nullable=False, unique=True)
    invite_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default=text("1")
    )
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


class CampaignMember(Base):
    __tablename__ = "campaign_members"

    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    role: Mapped[str] = mapped_column(Text, nullable=False)  # 'gm' | 'player'
    joined_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


class AppSetting(Base):
    """Configuração do site gravada pelo administrador (`registration_mode`, `invite_code`)."""

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(Text, primary_key=True)
    value: Mapped[str] = mapped_column(Text, nullable=False)


class BugReport(Base):
    """Relato de bug enviado por um usuário. Sobrevive à exclusão da conta (`user_id` vira nulo)."""

    __tablename__ = "bug_reports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    username: Mapped[str] = mapped_column(Text, nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    page: Mapped[str] = mapped_column(Text, nullable=False, default="")
    # Tela que a pessoa apontou no relato; vazio nos relatos anteriores ao seletor.
    screen: Mapped[str] = mapped_column(Text, nullable=False, default="")
    user_agent: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(), nullable=True)


class CampaignRoll(Base):
    """Rolagem de dado feita numa ficha vinculada à mesa. Some junto com a mesa.

    `username` e `character_name` são copiados na hora: a rolagem continua legível depois que a
    ficha muda de nome, é desvinculada ou apagada, ou a conta sai (`user_id` vira nulo).
    """

    __tablename__ = "campaign_rolls"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Sem FK no banco, como `sheets.campaign_id`.
    sheet_id: Mapped[str | None] = mapped_column(Text, nullable=True)
    user_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    username: Mapped[str] = mapped_column(Text, nullable=False)
    character_name: Mapped[str] = mapped_column(Text, nullable=False)
    attr: Mapped[str] = mapped_column(Text, nullable=False)
    die: Mapped[str] = mapped_column(Text, nullable=False)
    faces: Mapped[list[int]] = mapped_column(JSON, nullable=False)
    bonus: Mapped[int] = mapped_column(Integer, nullable=False)
    total: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


class CampaignNpc(Base):
    """NPC anotado pelo mestre na mesa. Some junto com a mesa."""

    __tablename__ = "campaign_npcs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(Text, nullable=False)
    note: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    trope: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    age: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    age_group: Mapped[str | None] = mapped_column(Text, nullable=True)  # 'child' | 'teen' | 'adult'
    # `{atributo: dado | null}` e `[{sheet_id, text, icon}]`; o serviço sempre grava um objeto novo.
    attributes: Mapped[dict[str, Any]] = mapped_column(
        JSON, nullable=False, default=dict, server_default=text("'{}'")
    )
    relations: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, nullable=False, default=list, server_default=text("'[]'")
    )
    portrait_file: Mapped[str | None] = mapped_column(Text, nullable=True)
    portrait_rev: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


_SQL_FALSE = text("0")
_SQL_OPEN = text("'open'")


class CampaignHook(Base):
    """Rumor, boato ou gancho anotado pelo mestre. `used` = riscado. Some junto com a mesa."""

    __tablename__ = "campaign_hooks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    text: Mapped[str] = mapped_column(Text, nullable=False)
    # `_SQL_FALSE` porque o atributo `text` esconde a função `text()` dentro desta classe.
    used: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=_SQL_FALSE
    )
    # 'open' | 'heard' | 'debunked'; `used` fica em sincronia (`status != 'open'`).
    status: Mapped[str] = mapped_column(
        Text, nullable=False, default="open", server_default=_SQL_OPEN
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


class CampaignAtmosphere(Base):
    """Relógio da sessão e notas secretas do mestre. Uma linha por mesa, criada na primeira gravação."""

    __tablename__ = "campaign_atmosphere"

    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), primary_key=True
    )
    clock_day: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    clock_time: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    clock_scene: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    clock_date: Mapped[str | None] = mapped_column(Text, nullable=True)  # 'AAAA-MM-DD'
    notes: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    updated_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


class CampaignSceneCard(Base):
    """Cartão do quadro da cena (`clue` ou `npc`). Arquivar não apaga. Some junto com a mesa."""

    __tablename__ = "campaign_scene_cards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    archived: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=_SQL_FALSE
    )
    # Já descoberto pelos jogadores (entrou em jogo).
    revealed: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=_SQL_FALSE
    )
    # Origem do cartão ('npc' | 'hook' e o id); nula em cartão feito à mão. Sem FK no banco.
    source_kind: Mapped[str | None] = mapped_column(Text, nullable=True)
    source_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    # Cena planejada que criou o cartão (o stop apaga esses). Sem FK no banco.
    planned_scene_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    image_id: Mapped[int | None] = mapped_column(Integer, nullable=True)  # campaign_images.id, sem FK
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


class CampaignThreat(Base):
    """Ameaça da sessão: nome, contador de psique opcional e regras especiais."""

    __tablename__ = "campaign_threats"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(Text, nullable=False)
    psyche: Mapped[int | None] = mapped_column(Integer, nullable=True)  # null = sem contador
    rules: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


class CampaignPlannedScene(Base):
    """Cena planejada pelo mestre: nome, horário, NPCs e pistas; tocar põe tudo na cena atual."""

    __tablename__ = "campaign_planned_scenes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(Text, nullable=False)
    time: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    description: Mapped[str] = mapped_column(
        Text, nullable=False, default="", server_default=text("''")
    )
    # `[{name, npc_id}]` e `[{title, text, image_id}]` (antigas: `[texto]` ou sem `title`).
    npcs: Mapped[list[dict[str, Any]]] = mapped_column(
        JSON, nullable=False, default=list, server_default=text("'[]'")
    )
    clues: Mapped[list[str]] = mapped_column(
        JSON, nullable=False, default=list, server_default=text("'[]'")
    )
    done: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=_SQL_FALSE
    )
    playing: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=_SQL_FALSE
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)
    started_at: Mapped[datetime | None] = mapped_column(DateTime(), nullable=True)  # play


class CampaignImage(Base):
    """Imagem enviada pelo mestre para pistas da cena, guardada como veio. Some junto com a mesa."""

    __tablename__ = "campaign_images"
    # O id nunca é reaproveitado: o endereço da imagem fica em cache por um ano.
    __table_args__ = {"sqlite_autoincrement": True}

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    filename: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


class CampaignBoard(Base):
    """Revisão do quadro de investigação. Uma linha por mesa, criada na primeira gravação."""

    __tablename__ = "campaign_boards"

    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), primary_key=True
    )
    rev: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default=text("0"))


class CampaignBoardItem(Base):
    """Peça do quadro: 'note' | 'photo' | 'text' | 'clipping'. Some junto com a mesa."""

    __tablename__ = "campaign_board_items"
    # O id nunca é reaproveitado: a tela junta as mudanças pelo id.
    __table_args__ = {"sqlite_autoincrement": True}

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    x: Mapped[float] = mapped_column(Float, nullable=False)
    y: Mapped[float] = mapped_column(Float, nullable=False)
    w: Mapped[float] = mapped_column(Float, nullable=False)
    rotation: Mapped[float] = mapped_column(Float, nullable=False)
    z: Mapped[int] = mapped_column(Integer, nullable=False)
    color: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    title: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    body: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    image_file: Mapped[str | None] = mapped_column(Text, nullable=True)  # só em 'photo'
    # Só em 'photo'. Moldura: vazio = Polaroid. Recorte: `{x, y, w, h}` em fração da imagem.
    frame: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    crop: Mapped[dict[str, float] | None] = mapped_column(JSON(none_as_null=True), nullable=True)
    rev: Mapped[int] = mapped_column(Integer, nullable=False)
    created_by: Mapped[int | None] = mapped_column(Integer, nullable=True)  # users.id, sem FK
    # Nome à mostra na peça, achado pelo servidor; vazio = sem autor.
    author: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    # Letra da peça inteira; `font` vazio = a letra padrão do tipo.
    font: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    bold: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("0"))
    italic: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default=text("0"))
    underline: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default=text("0")
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)


class CampaignBoardLink(Base):
    """Linha entre duas peças do quadro (`a_id` e `b_id`, sem FK: a integridade é do serviço)."""

    __tablename__ = "campaign_board_links"
    __table_args__ = {"sqlite_autoincrement": True}

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    campaign_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("campaigns.id", ondelete="CASCADE"), nullable=False, index=True
    )
    a_id: Mapped[int] = mapped_column(Integer, nullable=False)
    b_id: Mapped[int] = mapped_column(Integer, nullable=False)
    label: Mapped[str] = mapped_column(Text, nullable=False, default="", server_default=text("''"))
    rev: Mapped[int] = mapped_column(Integer, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(), nullable=False, default=utcnow)
