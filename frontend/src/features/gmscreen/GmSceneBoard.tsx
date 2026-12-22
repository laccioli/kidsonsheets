import { useRef, useState, type Dispatch, type SetStateAction } from 'react'
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  Copy,
  Dices,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Pencil,
  Plus,
  Search,
  UserRound,
  Users,
} from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import type { CampaignNpc, SceneCard } from '../../types/campaign'
import { MenuDialog } from '../sheet/components/MenuDialog'
import { ConfirmDeleteButton } from './GmHooksTable'
import { GmNpcPicker } from './GmNpcPicker'
import { GmExpandButton } from './GmExpandButton'
import { GmSceneTitle } from './GmSceneTitle'
import { isInScene, npcSceneDraft, pinToScene } from './sceneCards'
import { BTN_ACTION, BTN_SQUARE, EXPANDED_LIST, FIELD_BESIDE, copyImageToClipboard, fileTitle, rollSceneName } from './sceneSupport'

interface BoardProps {
  campaignId: number
  archived: boolean
  cards: SceneCard[]
  setCards: Dispatch<SetStateAction<SceneCard[]>>
  onAuthError: (err: unknown) => boolean
  expanded: boolean
  onToggleExpand: () => void
}

const SCROLL =
  'min-[70rem]:flex-1 min-[70rem]:min-h-0 min-[70rem]:overflow-y-auto max-[70rem]:min-[44rem]:max-h-80 max-[70rem]:min-[44rem]:overflow-y-auto pr-2 pb-1 pt-2'
const SECTION =
  'kob-paper-sheet rounded-xl p-4 text-[#17111F] min-w-0 min-[70rem]:h-full min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:min-h-0'

const REVEALED_STAMP =
  'kob-scene-stamp shrink-0 inline-flex items-center rounded-md border-2 border-double border-[#0F4D46] px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#0F4D46]'
const FIELD =
  'kob-ink-field w-full min-w-0 px-1.5 py-0.5 text-[15px] max-[70rem]:text-[16px] max-[70rem]:min-h-[44px] text-[#17111F]'
const INPUT = FIELD_BESIDE
const ICON_BTN =
  'h-7 w-7 max-[70rem]:h-11 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center rounded-full cursor-pointer text-[#6B3FA0] hover:bg-[#F3EADB] focus-visible:outline-2 focus-visible:outline-[#E5348B]'
const FORM_BTN = BTN_ACTION
const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp'

function errorMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.'
}

function Avatar({ url, name }: { url: string | null; name: string }) {
  return url ? (
    <img src={url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover border-2 border-[#17111F] bg-[#26153F]" />
  ) : (
    <span
      aria-hidden="true"
      className="h-10 w-10 shrink-0 rounded-full border-2 border-[#17111F] bg-[#EAE0CE] text-[#6B3FA0] inline-flex items-center justify-center font-display text-lg uppercase leading-none"
    >
      {name.trim().charAt(0) || <UserRound className="w-1/2 h-1/2" />}
    </span>
  )
}

interface CardProps {
  card: SceneCard
  index: number
  campaignId: number
  readOnly: boolean
  setCards: Dispatch<SetStateAction<SceneCard[]>>
  onAuthError: (err: unknown) => boolean
}

function BoardCard({ card, index, campaignId, readOnly, setCards, onAuthError }: CardProps) {
  const isNpc = card.kind === 'npc'
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(card.title)
  const [body, setBody] = useState(card.body)
  const [error, setError] = useState<string | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'fail'>('idle')
  const [uploading, setUploading] = useState(false)
  // Foto recolhida por padrão; só da tela.
  const [open, setOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const copyTimer = useRef<number | null>(null)

  const fail = (err: unknown) => {
    if (onAuthError(err)) return
    setError(errorMessage(err))
  }

  const patch = async (change: Parameters<typeof api.campaigns.updateSceneCard>[2]) => {
    setError(null)
    try {
      const out = await api.campaigns.updateSceneCard(campaignId, card.id, change)
      setCards((prev) => prev.map((c) => (c.id === out.id ? out : c)))
      return true
    } catch (err) {
      fail(err)
      return false
    }
  }

  const commitTitle = async () => {
    const clean = title.trim()
    if (!clean && !card.image_url) {
      setTitle(card.title)
      return
    }
    if (clean === card.title) return
    if (!(await patch({ title: clean }))) setTitle(card.title)
  }

  const commitBody = async () => {
    if (body === card.body) return
    if (!(await patch({ body }))) setBody(card.body)
  }

  const remove = async () => {
    setError(null)
    try {
      await api.campaigns.deleteSceneCard(campaignId, card.id)
      setCards((prev) => prev.filter((c) => c.id !== card.id))
    } catch (err) {
      fail(err)
    }
  }

  const swapPhoto = async (file: File) => {
    setUploading(true)
    setError(null)
    try {
      const img = await api.campaigns.uploadImage(campaignId, file, file.name)
      await patch({ image_id: img.id })
    } catch (err) {
      fail(err)
    } finally {
      setUploading(false)
    }
  }

  const copyPhoto = async () => {
    if (!card.image_url) return
    let next: 'done' | 'fail' = 'done'
    try {
      if (typeof ClipboardItem === 'undefined') throw new Error('sem suporte')
      await copyImageToClipboard(card.image_url)
    } catch {
      next = 'fail'
    }
    setCopyState(next)
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopyState('idle'), next === 'done' ? 1500 : 6000)
  }

  const photo = !isNpc && card.image_url
  const showPhoto = Boolean(photo) && (open || editing)
  const tilt = editing ? '' : index % 2 === 0 ? 'kob-scene-tilt-a' : 'kob-scene-tilt-b'
  const look = isNpc
    ? `rounded-lg border border-[#17111F]/70 ${card.revealed ? 'bg-[#E6F4F1]' : 'bg-[#FFFDF7]'}`
    : showPhoto && !editing
      ? `kob-scene-polaroid relative ${tilt}`
      : `kob-scene-note relative ${tilt} ${card.revealed ? 'kob-scene-note-found' : ''}`

  const actions = !readOnly && (
    <div className="mt-2 flex flex-wrap items-center justify-end gap-0.5">
      {photo && (
        <button
          type="button"
          data-testid="gm-scene-copy"
          aria-label="Copiar foto"
          title={copyState === 'done' ? 'Copiado' : 'Copiar foto'}
          onClick={() => void copyPhoto()}
          className={ICON_BTN}
        >
          {copyState === 'done' ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
        </button>
      )}
      <button
        type="button"
        data-testid="gm-scene-reveal"
        aria-pressed={card.revealed}
        aria-label={card.revealed ? 'Marcar como ainda escondido' : 'Marcar como descoberto pelos jogadores'}
        title={card.revealed ? 'Descoberto pelos jogadores' : 'Marcar como descoberto pelos jogadores'}
        onClick={() => void patch({ revealed: !card.revealed })}
        className={`${ICON_BTN} ${card.revealed ? '!text-[#0F4D46]' : ''}`}
      >
        {card.revealed ? <Eye className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" /> : <EyeOff className="w-4 h-4" aria-hidden="true" />}
      </button>
      <button
        type="button"
        data-testid="gm-scene-edit"
        aria-label={editing ? 'Concluir edição' : 'Editar cartão'}
        title={editing ? 'Concluir edição' : 'Editar cartão'}
        onClick={() => setEditing((v) => !v)}
        className={ICON_BTN}
      >
        {editing ? <Check className="w-4 h-4" aria-hidden="true" /> : <Pencil className="w-4 h-4" aria-hidden="true" />}
      </button>
      <button
        type="button"
        data-testid="gm-scene-archive"
        aria-label="Arquivar cartão"
        title="Arquivar cartão"
        onClick={() => void patch({ archived: true })}
        className={ICON_BTN}
      >
        <Archive className="w-4 h-4" aria-hidden="true" />
      </button>
      <ConfirmDeleteButton label="Excluir cartão" onConfirm={() => void remove()} />
    </div>
  )

  return (
    <div
      data-testid="gm-scene-card"
      data-id={card.id}
      data-revealed={card.revealed ? 'true' : 'false'}
      className={`${look} p-2.5 min-w-0`}
    >
      {!isNpc && !editing && <span className="kob-tape kob-scene-strip" aria-hidden="true" />}
      <div className="flex items-start gap-2 min-w-0">
        {isNpc && <Avatar url={card.portrait_url} name={card.title} />}
        {photo && !editing && !open && (
          <button
            type="button"
            aria-label="Mostrar foto"
            onClick={() => setOpen(true)}
            className="shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            <img src={card.image_url ?? ''} alt="" className="h-12 w-12 object-cover border-2 border-[#17111F]" />
          </button>
        )}
        <div className="flex-1 min-w-0">
          {card.revealed && <span className={REVEALED_STAMP}>{isNpc ? 'Descoberto' : 'Descoberta'}</span>}
          {editing ? (
            <input
              type="text"
              maxLength={80}
              value={title}
              aria-label="Título do cartão"
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => void commitTitle()}
              className={`${FIELD} font-bold`}
            />
          ) : isNpc ? (
            <p className="m-0 font-display text-lg uppercase tracking-wide leading-tight break-words">{card.title}</p>
          ) : showPhoto ? null : (
            <p className="m-0 text-[15px] font-bold leading-snug break-words">{card.title}</p>
          )}
        </div>
        {photo && !editing && (
          <button
            type="button"
            data-testid="gm-scene-photo-toggle"
            aria-expanded={open}
            aria-label={open ? 'Recolher foto' : 'Mostrar foto'}
            title={open ? 'Recolher foto' : 'Mostrar foto'}
            onClick={() => setOpen((v) => !v)}
            className={ICON_BTN}
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        )}
      </div>

      {showPhoto && (
        <a href={card.image_url ?? undefined} target="_blank" rel="noreferrer" className="mt-2 block">
          <img
            src={card.image_url ?? ''}
            alt={card.title || 'Foto da pista'}
            className="block w-full max-h-[22rem] object-contain bg-[#F3EADB] border border-[#17111F]/30"
          />
        </a>
      )}
      {showPhoto && !editing && card.title && (
        <p className="m-0 mt-2 font-brush text-xl leading-tight text-[#26153F] break-words">{card.title}</p>
      )}
      {copyState === 'fail' && (
        <p role="alert" className="m-0 mt-1 text-xs font-medium text-[#B8282E]">
          Não deu para copiar. Clique com o botão direito na foto e escolha Copiar imagem.
        </p>
      )}

      {editing ? (
        <div className="mt-2 flex flex-col gap-1.5">
          <textarea
            rows={3}
            maxLength={1000}
            value={body}
            aria-label="Texto do cartão"
            onChange={(e) => setBody(e.target.value)}
            onBlur={() => void commitBody()}
            className={`${FIELD} leading-snug resize-y`}
          />
          {!isNpc && (
            <div className="flex flex-wrap gap-2">
              <input
                ref={fileRef}
                type="file"
                accept={IMAGE_ACCEPT}
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (file) void swapPhoto(file)
                }}
              />
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
                className={`${FORM_BTN} bg-[#FFFDF7] hover:bg-[#F3EADB] text-[#17111F]`}
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="w-4 h-4" aria-hidden="true" />}
                {card.image_url ? 'Trocar foto' : 'Foto'}
              </button>
              {card.image_url && (
                <button
                  type="button"
                  onClick={() => void patch({ image_id: null })}
                  className={`${FORM_BTN} bg-[#FFFDF7] hover:bg-[#FBE3E1] text-[#8E2A2A]`}
                >
                  Tirar foto
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        (card.body || !photo) && (
          <p
            className={`m-0 mt-1 text-sm leading-snug break-words whitespace-pre-wrap ${
              card.body ? '' : 'text-[#6E5D80]'
            }`}
          >
            {card.body || 'Sem anotação'}
          </p>
        )
      )}
      {error && (
        <p role="alert" className="m-0 mt-1 text-xs font-medium text-[#B8282E]">
          {error}
        </p>
      )}
      {actions}
    </div>
  )
}

interface ListProps extends BoardProps {
  kind: SceneCard['kind']
  empty: string
}

/** Lista de cartões ativos em colunas independentes e a seção de arquivados. */
function CardList({ kind, empty, campaignId, archived, cards, setCards, onAuthError, expanded }: ListProps) {
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mine = cards.filter((c) => c.kind === kind)
  const active = mine.filter((c) => !c.archived)
  const stored = mine.filter((c) => c.archived)
  const columns = [active.filter((_, i) => i % 2 === 0), active.filter((_, i) => i % 2 === 1)]

  const restore = async (card: SceneCard) => {
    try {
      const out = await api.campaigns.updateSceneCard(campaignId, card.id, { archived: false })
      setCards((prev) => prev.map((c) => (c.id === out.id ? out : c)))
    } catch (err) {
      if (!onAuthError(err)) setError(errorMessage(err))
    }
  }

  const removeStored = async (card: SceneCard) => {
    try {
      await api.campaigns.deleteSceneCard(campaignId, card.id)
      setCards((prev) => prev.filter((c) => c.id !== card.id))
    } catch (err) {
      if (!onAuthError(err)) setError(errorMessage(err))
    }
  }

  return (
    <div className={`mt-3 ${SCROLL} ${expanded ? EXPANDED_LIST : ''}`}>
      {error && (
        <p role="alert" className="m-0 mt-2 text-xs font-medium text-[#B8282E]">
          {error}
        </p>
      )}
      {active.length === 0 ? (
        <p className="m-0 font-brush text-xl leading-tight text-[#5E4E70]">{empty}</p>
      ) : (
        <div className="grid grid-cols-1 min-[44rem]:grid-cols-2 gap-2.5 items-start">
          {columns.map((col, c) => (
            <div key={c} className="flex flex-col gap-2.5 min-w-0">
              {col.map((card) => (
                <BoardCard
                  key={card.id}
                  card={card}
                  index={active.indexOf(card)}
                  campaignId={campaignId}
                  readOnly={archived}
                  setCards={setCards}
                  onAuthError={onAuthError}
                />
              ))}
            </div>
          ))}
        </div>
      )}

      {stored.length > 0 && (
        <div data-testid="gm-scene-archived" className="mt-3">
          <button
            type="button"
            aria-expanded={archiveOpen}
            onClick={() => setArchiveOpen((v) => !v)}
            className="inline-flex items-center gap-1 min-h-[28px] max-[70rem]:min-h-[44px] text-[11px] font-bold uppercase tracking-wide text-[#5E4E70] cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            Arquivados
            <ChevronDown className={`w-4 h-4 transition-transform ${archiveOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {archiveOpen && (
            <ul className="m-0 mt-1 p-0 list-none flex flex-col gap-2">
              {stored.map((card) => (
                <li key={card.id} className="rounded-lg border border-[#17111F]/40 bg-[#F3EADB]/60 p-2.5 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    {kind === 'npc' && <Avatar url={card.portrait_url} name={card.title} />}
                    <p className="m-0 flex-1 min-w-0 text-[15px] font-bold leading-snug break-words">
                      {card.title || 'Foto'}
                    </p>
                    {!archived && (
                      <>
                        <button
                          type="button"
                          data-testid="gm-scene-restore"
                          aria-label="Restaurar cartão"
                          title="Restaurar cartão"
                          onClick={() => void restore(card)}
                          className={ICON_BTN}
                        >
                          <ArchiveRestore className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <ConfirmDeleteButton label="Excluir cartão" onConfirm={() => void removeStored(card)} />
                      </>
                    )}
                  </div>
                  {card.image_url && (
                    <img src={card.image_url} alt="" className="mt-1 block max-h-32 object-contain" />
                  )}
                  {card.body && (
                    <p className="m-0 mt-1 text-sm leading-snug break-words whitespace-pre-wrap">{card.body}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}

/** Cartão "Pistas da cena": pistas em texto ou foto. */
export function GmSceneClues(props: BoardProps) {
  const { campaignId, archived, setCards, onAuthError, expanded, onToggleExpand } = props
  const [title, setTitle] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const create = async (image?: File) => {
    const clean = title.trim()
    if ((!clean && !image) || adding) return
    setAdding(true)
    setError(null)
    try {
      const imageId = image ? (await api.campaigns.uploadImage(campaignId, image, image.name)).id : undefined
      const out = await api.campaigns.addSceneCard(campaignId, {
        kind: 'clue',
        title: clean || (image ? fileTitle(image) : ''),
        ...(imageId !== undefined ? { image_id: imageId } : {}),
      })
      setCards((prev) => (prev.some((c) => c.id === out.id) ? prev : [...prev, out]))
      setTitle('')
    } catch (err) {
      if (!onAuthError(err)) setError(errorMessage(err))
    } finally {
      setAdding(false)
    }
  }

  return (
    <section
      data-testid="gm-scene-clues"
      aria-labelledby="gm-scene-clues-h"
      className={SECTION}
    >
      <div className="flex items-center justify-between gap-2 shrink-0">
        <GmSceneTitle id="gm-scene-clues-h" icon={<Search aria-hidden="true" />} seal="text-[#0F6B60]">
          Pistas da cena
        </GmSceneTitle>
        <GmExpandButton label="Pistas da cena" expanded={expanded} onToggle={onToggleExpand} className="min-[70rem]:-my-2 max-[44rem]:hidden" />
      </div>

      {!archived && (
        <form
          className="mt-3 flex flex-wrap items-center gap-2 shrink-0"
          onSubmit={(e) => {
            e.preventDefault()
            void create()
          }}
        >
          <label className="flex-1 min-w-[10rem]">
            <span className="sr-only">Texto da pista</span>
            <input
              type="text"
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Texto da pista"
              className={INPUT}
            />
          </label>
          <button
            type="submit"
            data-testid="gm-clue-add"
            disabled={adding || !title.trim()}
            className={`${FORM_BTN} bg-[#3FB5A8] hover:bg-[#2F9E91]`}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Adicionar
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={IMAGE_ACCEPT}
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void create(file)
            }}
          />
          <button
            type="button"
            data-testid="gm-clue-photo"
            disabled={adding}
            onClick={() => fileRef.current?.click()}
            className={`${FORM_BTN} bg-[#FFFDF7] hover:bg-[#F3EADB] text-[#17111F]`}
          >
            {adding ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="w-4 h-4" aria-hidden="true" />}
            Foto
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="m-0 mt-2 text-xs font-medium text-[#B8282E]">
          {error}
        </p>
      )}

      <CardList
        {...props}
        kind="clue"
        empty="Nenhuma pista nesta cena."
      />
    </section>
  )
}

interface NpcsProps extends BoardProps {
  /** Avisa a guia de NPCs que um NPC novo foi criado aqui. */
  onNpcCreated: (npc: CampaignNpc) => void
}

/** Cartão "NPCs da cena": nome escrito ou NPC da lista da mesa. */
export function GmSceneNpcs(props: NpcsProps) {
  const { campaignId, archived, cards, setCards, onAuthError, onNpcCreated, expanded, onToggleExpand } = props
  const [name, setName] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)

  const add = async () => {
    const clean = name.trim()
    if (!clean || adding) return
    setAdding(true)
    setError(null)
    try {
      const out = await api.campaigns.addSceneCard(campaignId, { kind: 'npc', title: clean })
      setCards((prev) => (prev.some((c) => c.id === out.id) ? prev : [...prev, out]))
      setName('')
    } catch (err) {
      if (!onAuthError(err)) setError(errorMessage(err))
    } finally {
      setAdding(false)
    }
  }

  const pinNpc = async (npc: CampaignNpc) => {
    setError(null)
    try {
      await pinToScene(campaignId, npcSceneDraft(npc), setCards)
    } catch (err) {
      if (!onAuthError(err)) setError(errorMessage(err))
    }
  }

  return (
    <section
      data-testid="gm-scene-npcs"
      aria-labelledby="gm-scene-npcs-h"
      className={SECTION}
    >
      <div className="flex items-center justify-between gap-2 shrink-0">
        <GmSceneTitle id="gm-scene-npcs-h" icon={<Users aria-hidden="true" />} seal="text-[#6B3FA0]">
          NPCs da cena
        </GmSceneTitle>
        <GmExpandButton label="NPCs da cena" expanded={expanded} onToggle={onToggleExpand} className="min-[70rem]:-my-2 max-[44rem]:hidden" />
      </div>

      {!archived && (
        <form
          className="mt-3 flex flex-wrap items-center gap-2 shrink-0"
          onSubmit={(e) => {
            e.preventDefault()
            void add()
          }}
        >
          <label className="flex-1 min-w-[10rem]">
            <span className="sr-only">Nome do NPC</span>
            <input
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nome do NPC"
              className={INPUT}
            />
          </label>
          <button
            type="button"
            data-testid="gm-scene-npc-random"
            aria-label="Sortear nome"
            title="Sortear nome"
            onClick={() => setName(rollSceneName())}
            className={`${BTN_SQUARE} bg-[#F2C230] hover:bg-[#F7CF52] text-[#17111F]`}
          >
            <Dices className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
          </button>
          <button
            type="submit"
            data-testid="gm-scene-npc-add"
            disabled={adding || !name.trim()}
            className={`${FORM_BTN} bg-[#3FB5A8] hover:bg-[#2F9E91]`}
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Adicionar
          </button>
          <button
            type="button"
            data-testid="gm-scene-npc-pick"
            aria-haspopup="dialog"
            onClick={() => setPickerOpen(true)}
            className={`${FORM_BTN} bg-[#FFFDF7] hover:bg-[#F3EADB] text-[#17111F]`}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            NPC da lista
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="m-0 mt-2 text-xs font-medium text-[#B8282E]">
          {error}
        </p>
      )}

      {pickerOpen && !archived && (
        <MenuDialog
          kicker="NPCs da cena"
          title="NPCs da mesa"
          testId="gm-scene-npc-menu"
          onClose={() => setPickerOpen(false)}
          widthClass="max-w-2xl"
        >
          <div className="p-4">
            <GmNpcPicker
              campaignId={campaignId}
              onAuthError={onAuthError}
              isPicked={(npc) => isInScene(cards, 'npc', npc.id)}
              lockPicked
              onPick={(npc) => void pinNpc(npc)}
              onCreated={(npc) => {
                onNpcCreated(npc)
                void pinNpc(npc)
              }}
              listClass="max-h-[50vh]"
            />
          </div>
        </MenuDialog>
      )}

      <CardList
        {...props}
        kind="npc"
        empty="Nenhum NPC nesta cena."
      />
    </section>
  )
}
