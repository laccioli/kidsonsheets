import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowDownAZ, ArrowDownZA, ArrowUp, ChevronDown, ChevronsDownUp, ChevronsUpDown, GripVertical, Plus, Search, Trash2, UserRound, X } from 'lucide-react'
import { AutoTextarea } from '../../../components/AutoTextarea'
import { nameKey } from '../../../lib/text'
import type { PresetRelationshipQuestion } from '../../../types/presets'
import type { RelationshipSort } from '../sheetReducer'
import type { Relationship, RelationshipIcon, RelationshipKind } from '../../../types/sheet'
import { PolyhedralDie } from '../dice/PolyhedralDie'
import { ArcadeHeart, ArcadeSkull } from '../icons/ArcadeMeter'
import { TabRelationshipsIcon } from '../icons/KobIcons'
import { nextFill } from '../sheetReducer'
import { usePointerReorder } from '../usePointerReorder'
import { MenuDialog } from './MenuDialog'
import type { CampaignSheetOption } from '../../../types/campaign'

interface RelationshipsTabProps {
  relationships: Relationship[]
  questionPresets: PresetRelationshipQuestion[]
  onAdd: (rel: Relationship) => void
  onUpdate: (id: string, patch: Partial<Omit<Relationship, 'id'>>) => void
  onRemove: (id: string) => void
  /** Move a relação gravada para a posição `toIndex` do vetor. */
  onMove: (id: string, toIndex: number) => void
  /** Ordena as relações gravadas de A a Z pelo nome. */
  onSort: (by: RelationshipSort) => void
  /** Personagens da mesa (sem a própria ficha). Vazio ou ausente: sem escolha de personagem. */
  campaignSheets?: CampaignSheetOption[]
  /** Id da ficha: chave do `localStorage` onde fica quais relações estão recolhidas. */
  sheetId?: string
}

const TAG_PRESETS = ['Mãe', 'Pai', 'Irmão', 'Irmã']

/** Preferência de tela (não vai para o servidor): ids das relações recolhidas, por ficha. */
function collapsedKey(sheetId: string): string {
  return `kob-sheets:relationships-collapsed:${sheetId}`
}

function loadCollapsed(sheetId?: string): Set<string> {
  if (!sheetId) return new Set()
  try {
    const raw = JSON.parse(localStorage.getItem(collapsedKey(sheetId)) ?? '[]') as unknown
    return new Set(Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [])
  } catch {
    return new Set()
  }
}

const KIND_LABEL: Record<RelationshipKind, string> = {
  positive: 'Positivo',
  negative: 'Negativo',
  unknown: 'Desconhecido',
}
const KIND_PLURAL: Record<RelationshipKind, string> = {
  positive: 'positivas',
  negative: 'negativas',
  unknown: 'desconhecidas',
}
const KIND_ORDER: RelationshipKind[] = ['positive', 'negative', 'unknown']
const DRAFT_NOTE = 'Rascunho: confira com o livro'

/** Sorteia uma pergunta do tipo que nenhuma outra relação usa; se todas estão em uso, qualquer uma. */
export function drawQuestion(
  presets: PresetRelationshipQuestion[],
  kind: RelationshipKind,
  usedByOthers: Set<string>,
  current: string,
  random: () => number = Math.random,
): PresetRelationshipQuestion | null {
  const ofKind = presets.filter((p) => p.kind === kind)
  if (ofKind.length === 0) return null
  const free = ofKind.filter((p) => !usedByOthers.has(nameKey(p.text)))
  let pool = free.length > 0 ? free : ofKind
  const others = pool.filter((p) => nameKey(p.text) !== nameKey(current))
  if (others.length > 0) pool = others
  return pool[Math.floor(random() * pool.length) % pool.length]
}

export function RelationshipsTab({
  relationships,
  questionPresets,
  onAdd,
  onUpdate,
  onRemove,
  onMove,
  onSort,
  campaignSheets,
  sheetId,
}: RelationshipsTabProps) {
  // Busca: só filtro de tela (não vai para a ficha nem é guardada).
  const [query, setQuery] = useState('')
  const q = nameKey(query)
  // Pergunta pronta pelo texto normalizado; com texto repetido vale a primeira da lista.
  const presetByKey = useMemo(() => {
    const map = new Map<string, PresetRelationshipQuestion>()
    for (const p of questionPresets) {
      const key = nameKey(p.text)
      if (!map.has(key)) map.set(key, p)
    }
    return map
  }, [questionPresets])
  /** Perguntas em uso nas outras relações. Calculado só ao sortear ou com a lista de perguntas aberta. */
  const usedByOthers = (id: string) =>
    new Set(relationships.filter((r) => r.id !== id && r.question).map((r) => nameKey(r.question)))
  const listRef = useRef<HTMLDivElement | null>(null)
  const barRef = useRef<HTMLDivElement | null>(null)
  // Relação recém-criada: a lista rola até ela e o nome recebe o foco.
  const justAddedId = useRef<string | null>(null)
  useEffect(() => {
    const id = justAddedId.current
    if (!id) return
    const card = listRef.current?.querySelector<HTMLElement>(`[data-rel-id="${id}"]`)
    if (!card) return
    justAddedId.current = null
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
    card.querySelector<HTMLElement>('[data-testid="relationship-name"]')?.focus({ preventScroll: true })
  }, [relationships.length])
  const { dragId, dragTo, registerCard, startDrag, moveDrag, endDrag } = usePointerReorder({
    ids: relationships.map((r) => r.id),
    listRef,
    barRef,
    onMove,
  })
  const [collapsed, setCollapsed] = useState<Set<string>>(() => loadCollapsed(sheetId))
  const updateCollapsed = (next: Set<string>) => {
    setCollapsed(next)
    if (!sheetId) return
    try {
      // Só as relações gravadas entram no armazenamento; o cartão da mesa vale só nesta sessão da aba.
      const saved = new Set(relationships.map((r) => r.id))
      const ids = [...next].filter((id) => saved.has(id))
      if (ids.length === 0) localStorage.removeItem(collapsedKey(sheetId))
      else localStorage.setItem(collapsedKey(sheetId), JSON.stringify(ids))
    } catch {
      // Sem armazenamento: a preferência vale só até recarregar.
    }
  }
  const toggleOne = (id: string) => {
    const next = new Set(collapsed)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    updateCollapsed(next)
  }
  // Personagens da mesa que nenhuma relação aponta: aparecem como cartões "da mesa" (em memória).
  const linkedIds = new Set(relationships.map((r) => r.target_sheet_id).filter((v): v is string => !!v))
  const pendingSheets = (campaignSheets ?? [])
    .filter((s) => !linkedIds.has(s.id))
    .slice(0, Math.max(0, 50 - relationships.length))
  const savedIds = new Set(relationships.map((r) => r.id))
  // Id estável por personagem pendente (o mesmo com que a relação é gravada na primeira edição, para o
  // cartão não remontar). Um id que virou relação gravada é descartado: se o vínculo for desfeito, o
  // personagem volta a ficar pendente com id novo.
  const [pendingIds, setPendingIds] = useState<Record<string, string>>({})
  const stale = pendingSheets.filter((s) => !pendingIds[s.id] || savedIds.has(pendingIds[s.id]))
  if (stale.length > 0) {
    const fresh: Record<string, string> = {}
    for (const s of stale) fresh[s.id] = crypto.randomUUID()
    setPendingIds((prev) => ({ ...prev, ...fresh }))
  }
  const pendingCards = stale.length > 0 ? [] : pendingSheets
  const baseEntries = [
    ...relationships.map((rel, savedIndex) => ({ rel, virtual: false, savedIndex })),
    ...pendingCards.map((s) => ({
      rel: {
        id: pendingIds[s.id],
        target_sheet_id: s.id,
        name: s.name.trim().slice(0, 80),
        description: '',
        hearts: 0,
        icon: 'heart',
        kind: null,
        question: '',
        answer: '',
        tag: '',
      } as Relationship,
      virtual: true,
      savedIndex: -1,
    })),
  ]
  const ownerOf = (r: Relationship) =>
    (campaignSheets ?? []).find((c) => c.id === r.target_sheet_id)?.owner_username ?? ''
  const entries = baseEntries.filter(({ rel: r }) => {
    if (!q) return true
    return [r.name, r.tag, r.description, r.question, r.answer, ownerOf(r)].some((t) => nameKey(t ?? '').includes(q))
  })
  const reorderOff = !!q
  // Última ordenação pedida: o mesmo botão passa a oferecer o sentido contrário (A–Z vira Z–A, mais vira menos).
  const [lastSort, setLastSort] = useState<RelationshipSort | null>(null)
  const applySort = (by: RelationshipSort) => {
    setLastSort(by)
    onSort(by)
  }
  const nameNext: RelationshipSort = lastSort === 'name' ? 'name-desc' : 'name'
  const allIds = [...relationships.map((r) => r.id), ...pendingCards.map((s) => pendingIds[s.id])]
  const allCollapsed = allIds.length > 0 && allIds.every((id) => collapsed.has(id))

  return (
    <div className="space-y-3.5">
      {/* Preso no alto da rolagem da aba (painel com rolagem interna no desktop; página no celular, abaixo da barra da ficha). */}
      <div
        ref={barRef}
        data-testid="relationships-bar"
        className="sticky -top-4 max-lg:top-[62px] z-10 -mx-3.5 sm:-mx-4 -mt-3.5 sm:-mt-4 px-3.5 sm:px-4 pt-3.5 sm:pt-4 pb-2 bg-paper border-b-2 border-line/15 flex flex-col gap-2"
      >
        {/* Linha 1: contador (encolhe e quebra) e o botão de adicionar, sempre na ponta direita. */}
        <div className="flex items-center justify-between gap-2">
          <p className="min-w-0 flex-1 text-sm tracking-[-0.01em] text-muted font-medium">
            Amigos de bicicleta, irmãos, vizinhos ou rivais ({relationships.length}/50).
          </p>
          <button
            type="button"
            data-testid="relationship-add"
            disabled={relationships.length >= 50}
            onClick={() => {
              const id = crypto.randomUUID()
              justAddedId.current = id
              // Com busca ligada a relação nova (sem nome) ficaria escondida.
              setQuery('')
              onAdd({
                id,
                target_sheet_id: null,
                name: '',
                description: '',
                hearts: 0,
                icon: 'heart',
                kind: null,
                question: '',
                answer: '',
                tag: '',
              })
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border-2 border-line bg-[#3FB5A8] hover:bg-[#2F9E91] disabled:opacity-50 font-display text-base uppercase tracking-wide text-ink shadow-[2px_2px_0_#17111F] cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Nova relação</span>
          </button>
        </div>
        {/* Linha 2: recolher/abrir (largura fixa) à esquerda; filtros e A–Z juntos à direita. */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            data-testid="relationships-collapse-all"
            disabled={allIds.length === 0}
            onClick={() => updateCollapsed(allCollapsed ? new Set() : new Set(allIds))}
            className="w-[40px] sm:w-[10.5rem] min-h-[40px] inline-flex items-center justify-center gap-1.5 px-0 sm:px-2 py-1.5 rounded-lg border-2 border-line bg-card hover:bg-well disabled:opacity-50 text-sm font-bold text-ink cursor-pointer shrink-0"
          >
            {allCollapsed ? <ChevronsUpDown className="w-4 h-4" aria-hidden="true" /> : <ChevronsDownUp className="w-4 h-4" aria-hidden="true" />}
            <span className="max-sm:sr-only">{allCollapsed ? 'Abrir todas' : 'Recolher todas'}</span>
          </button>
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Ordenar de uma vez pelo medidor. A seta diz o que o clique faz: para baixo, os mais cheios primeiro;
                para cima, os menos. Depois de um clique o botão passa a oferecer o sentido contrário. */}
            {(['loved', 'hated'] as const).map((kind) => {
              const next: RelationshipSort = lastSort === kind ? `${kind}-asc` : kind
              const most = next === kind
              const label = `${most ? 'Mais' : 'Menos'} ${kind === 'loved' ? 'amados' : 'odiados'} primeiro`
              return (
                <button
                  key={kind}
                  type="button"
                  data-testid={`relationships-sort-${kind}`}
                  data-next={next}
                  aria-label={label}
                  title={label}
                  disabled={relationships.length < 2}
                  onClick={() => applySort(next)}
                  className="h-[40px] inline-flex items-center justify-center gap-0.5 rounded-lg border-2 border-line bg-card hover:bg-well disabled:opacity-50 pl-1.5 pr-1 cursor-pointer text-ink focus-visible:outline-3 focus-visible:outline-[#E5348B]"
                >
                  <span className="block h-6 w-6">{kind === 'loved' ? <ArcadeHeart filled /> : <ArcadeSkull filled />}</span>
                  {most ? <ArrowDown className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" /> : <ArrowUp className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />}
                </button>
              )
            })}
            <button
              type="button"
              data-testid="relationships-sort"
              data-next={nameNext}
              title={nameNext === 'name' ? 'Organizar de A a Z' : 'Organizar de Z a A'}
              aria-label={nameNext === 'name' ? 'Organizar de A a Z' : 'Organizar de Z a A'}
              disabled={relationships.length < 2}
              onClick={() => applySort(nameNext)}
              className="min-h-[40px] min-w-[4.6rem] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border-2 border-line bg-card hover:bg-well disabled:opacity-50 text-sm font-bold text-ink cursor-pointer shrink-0"
            >
              {nameNext === 'name' ? <ArrowDownAZ className="w-4 h-4" aria-hidden="true" /> : <ArrowDownZA className="w-4 h-4" aria-hidden="true" />}
              <span>{nameNext === 'name' ? 'A–Z' : 'Z–A'}</span>
            </button>
          </div>
        </div>
        {/* Linha 3: busca na largura toda. */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
          <input
            type="text"
            data-testid="relationships-search"
            aria-label="Buscar relações"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome, parentesco ou texto..."
            className="w-full min-h-[38px] max-lg:min-h-[44px] rounded-lg border-2 border-line bg-card pl-8 pr-9 max-lg:pr-11 py-1 text-[15px] max-lg:text-[16px] text-ink placeholder:text-fainter focus:outline-none focus:border-[#6B3FA0]"
          />
          {query && (
            <button
              type="button"
              data-testid="relationships-search-clear"
              aria-label="Limpar busca"
              onClick={() => setQuery('')}
              className="absolute right-1 max-lg:right-0 top-1/2 -translate-y-1/2 h-8 w-8 max-lg:h-11 max-lg:w-11 inline-flex items-center justify-center rounded text-muted hover:bg-well cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {relationships.length === 0 && pendingCards.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-rule bg-sheet/70 p-6 text-center">
          <TabRelationshipsIcon className="w-10 h-10 mx-auto mb-2" />
          <p className="text-[15px] font-medium text-subtle">
            Nenhuma relação ainda. Quem pedala ao seu lado quando as luzes piscam?
          </p>
        </div>
      ) : (
        <div
          ref={listRef}
          data-drag-to={dragTo ?? undefined}
          className="space-y-2.5"
        >
          {/* Um array só: a key (id da relação) só é preservada dentro do mesmo array, e é ela que
              impede o cartão da mesa de remontar (e perder o foco) quando a primeira edição o grava. */}
          {entries.length === 0 && (
            <p data-testid="relationships-search-empty" className="text-[15px] italic text-subtle py-2">
              Nenhuma relação encontrada.
            </p>
          )}
          {entries.map(({ rel, virtual, savedIndex }, idx) => (
            <RelationshipCard
              key={rel.id}
              rel={rel}
              idx={idx}
              presets={questionPresets}
              presetByKey={presetByKey}
              usedByOthers={usedByOthers}
              // Cartão da mesa: a primeira edição grava a relação completa (mesmo id); nada é despachado ao montar.
              onUpdate={virtual ? (_id, patch) => onAdd({ ...rel, ...patch }) : onUpdate}
              onRemove={onRemove}
              campaignSheets={campaignSheets}
              virtual={virtual}
              collapsed={collapsed.has(rel.id)}
              onToggle={() => toggleOne(rel.id)}
              dragging={dragId === rel.id}
              registerEl={registerCard}
              order={
                virtual || reorderOff
                  ? undefined
                  : {
                      index: savedIndex,
                      last: relationships.length - 1,
                      onMoveTo: (id, to) => onMove(id, to),
                      onDragStart: (e) => startDrag(rel.id, e),
                      onDragMove: moveDrag,
                      onDragEnd: (e) => endDrag(e, true),
                      onDragCancel: (e) => endDrag(e, false),
                    }
              }
            />
          ))}
        </div>
      )}
    </div>
  )
}


function RelationshipCard({
  rel,
  idx,
  presets,
  presetByKey,
  usedByOthers,
  onUpdate,
  onRemove,
  campaignSheets,
  virtual,
  collapsed,
  onToggle,
  order,
  dragging,
  registerEl,
}: {
  virtual: boolean
  collapsed: boolean
  onToggle: () => void
  /** Controles de ordem (só relação gravada e sem busca ativa). */
  order?: {
    index: number
    last: number
    onMoveTo: (id: string, toIndex: number) => void
    onDragStart: (e: ReactPointerEvent<HTMLElement>) => void
    onDragMove: (e: ReactPointerEvent<HTMLElement>) => void
    onDragEnd: (e: ReactPointerEvent<HTMLElement>) => void
    onDragCancel: (e: ReactPointerEvent<HTMLElement>) => void
  }
  dragging: boolean
  registerEl: (id: string, el: HTMLElement | null) => void
  rel: Relationship
  idx: number
  presets: PresetRelationshipQuestion[]
  presetByKey: Map<string, PresetRelationshipQuestion>
  usedByOthers: (id: string) => Set<string>
  onUpdate: (id: string, patch: Partial<Omit<Relationship, 'id'>>) => void
  onRemove: (id: string) => void
  campaignSheets?: CampaignSheetOption[]
}) {
  const [tab, setTab] = useState<'about' | 'question'>('about')
  const linked = rel.target_sheet_id
    ? (campaignSheets ?? []).find((s) => s.id === rel.target_sheet_id) ?? null
    : null
  const [listOpen, setListOpen] = useState(false)
  const [pending, setPending] = useState<PresetRelationshipQuestion | null>(null)
  const [qKey, setQKey] = useState(0)
  const questionKey = useMemo(() => nameKey(rel.question), [rel.question])
  const current = presetByKey.get(questionKey)
  const usedKeys = listOpen && rel.kind ? usedByOthers(rel.id) : null
  const kindIsDraft = !!rel.kind && presets.some((p) => p.kind === rel.kind && p.draft)

  const setKind = (kind: RelationshipKind) => {
    if (rel.kind === kind) return
    // A pergunta é do tipo antigo: sai com ele (a resposta fica).
    onUpdate(rel.id, current && current.kind !== kind ? { kind, question: '' } : { kind })
  }
  const swap = (p: PresetRelationshipQuestion) => {
    setQKey((n) => n + 1)
    onUpdate(rel.id, { question: p.text.slice(0, 300) })
    setPending(null)
  }
  // Com pergunta e resposta escritas, trocar pede confirmação curta (a resposta fica).
  const request = (p: PresetRelationshipQuestion) => {
    if (rel.question && rel.answer.trim()) setPending(p)
    else swap(p)
  }
  const roll = () => {
    if (!rel.kind) return
    const p = drawQuestion(presets, rel.kind, usedByOthers(rel.id), rel.question)
    if (p) request(p)
  }

  const tag = rel.tag ?? ''
  const isCustomTag = tag !== '' && !TAG_PRESETS.includes(tag)
  const [editingTag, setEditingTag] = useState(false)
  const [tagDraft, setTagDraft] = useState('')
  const cancelTagRef = useRef(false)
  const startTagEdit = () => {
    cancelTagRef.current = false
    setTagDraft(isCustomTag ? tag : '')
    setEditingTag(true)
  }
  // Confirma (Enter ou sair do campo): uma etiqueta só por relação, então só troca o valor de `tag`.
  const commitTag = () => {
    if (cancelTagRef.current) return
    const v = tagDraft.trim().slice(0, 30)
    setEditingTag(false)
    if (!v) return
    const preset = TAG_PRESETS.find((p) => nameKey(p) === nameKey(v))
    onUpdate(rel.id, { tag: preset ?? v })
  }
  const hasRemove = !collapsed && !virtual && !linked
  const collapseBtn = (
    <button
      type="button"
      data-testid="relationship-collapse"
      aria-expanded={!collapsed}
      aria-label={collapsed ? 'Abrir relação' : 'Recolher relação'}
      title={collapsed ? 'Abrir' : 'Recolher'}
      onClick={onToggle}
      className={`max-lg:order-2 lg:order-0 min-h-[34px] min-w-[34px] max-lg:min-w-[44px] ${hasRemove ? '' : 'max-lg:ml-auto'} inline-flex items-center justify-center rounded text-ink hover:bg-well cursor-pointer shrink-0 focus-visible:outline-3 focus-visible:outline-[#E5348B]`}
    >
      <ChevronDown className={`w-5 h-5 kob-chevron ${collapsed ? '-rotate-90' : ''}`} aria-hidden="true" />
    </button>
  )
  const orderCtl = order ? (
    <span className="inline-flex items-center shrink-0">
      <span className="inline-flex lg:flex-col">
      <button
        type="button"
        data-testid="relationship-move-up"
        aria-label="Mover para cima"
        title="Mover para cima"
        disabled={order.index <= 0}
        onClick={() => order.onMoveTo(rel.id, order.index - 1)}
        className="min-h-[34px] min-w-[44px] lg:min-h-0 lg:h-[17px] lg:min-w-[22px] inline-flex items-center justify-center rounded text-ink hover:bg-well disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
      >
        <ArrowUp className="w-4 h-4" aria-hidden="true" />
      </button>
      <button
        type="button"
        data-testid="relationship-move-down"
        aria-label="Mover para baixo"
        title="Mover para baixo"
        disabled={order.index >= order.last}
        onClick={() => order.onMoveTo(rel.id, order.index + 1)}
        className="min-h-[34px] min-w-[44px] lg:min-h-0 lg:h-[17px] lg:min-w-[22px] inline-flex items-center justify-center rounded text-ink hover:bg-well disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
      >
        <ArrowDown className="w-4 h-4" aria-hidden="true" />
      </button>
      </span>
      <span
        data-testid="relationship-drag"
        title="Arrastar para mudar a ordem"
        aria-hidden="true"
        onPointerDown={order.onDragStart}
        onPointerMove={order.onDragMove}
        onPointerUp={order.onDragEnd}
        onPointerCancel={order.onDragCancel}
        onLostPointerCapture={order.onDragCancel}
        style={{ touchAction: 'none' }}
        className="inline-flex min-h-[34px] max-lg:min-h-[44px] min-w-[44px] lg:min-w-[22px] items-center justify-center rounded text-subtle hover:bg-well cursor-grab active:cursor-grabbing"
      >
        <GripVertical className="w-4 h-4" aria-hidden="true" />
      </span>
    </span>
  ) : null
  const nameInput = (extra: string) => (
    <input
      type="text"
      data-testid="relationship-name"
      maxLength={80}
      aria-label={`Nome da relação ${idx + 1}`}
      value={rel.name}
      onChange={(e) => onUpdate(rel.id, { name: e.target.value })}
      placeholder="Nome da pessoa..."
      className={`kob-ink-field flex-1 min-w-0 px-1.5 py-0.5 font-display text-xl tracking-wide text-ink ${extra}`}
    />
  )
  const tagChip = tag ? (
    <span
      data-testid="relationship-tag"
      className="block shrink-0 min-w-0 max-w-[calc(100%-13rem)] lg:max-w-[9rem] truncate whitespace-nowrap rounded-full border-2 border-line bg-[#F2C230] px-2.5 py-0 text-xs leading-5 font-bold text-ink max-lg:order-5 max-lg:ml-auto"
    >
      {tag}
    </span>
  ) : null
  const tabBtn = (id: 'about' | 'question', label: string, testId: string, extra?: ReactNode) => (
    <button
      type="button"
      role="tab"
      id={`rel-${rel.id}-${id}`}
      data-testid={testId}
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={`h-[30px] inline-flex items-center gap-1.5 px-3 rounded-t-md border-2 border-b-0 text-sm font-bold cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
        tab === id
          ? 'bg-card border-line text-ink'
          : 'bg-well border-line/30 text-subtle hover:text-ink'
      }`}
    >
      {label}
      {extra}
    </button>
  )

  return (
    <div
      ref={(el) => registerEl(rel.id, el)}
      data-testid="relationship-card"
      data-rel-id={rel.id}
      data-virtual={virtual ? 'true' : 'false'}
      data-collapsed={collapsed ? 'true' : 'false'}
      data-dragging={dragging ? 'true' : 'false'}
      className={`relative kob-slide-in rounded-lg border-2 border-line bg-sheet p-3 space-y-1 ${
        dragging ? 'shadow-[6px_8px_0_#17111F]' : 'shadow-[2px_2px_0_#17111F]'
      }`}
    >
      {collapsed ? (
        <div className="flex flex-wrap lg:flex-nowrap items-center gap-x-2 gap-y-1">
          {orderCtl}
          {collapseBtn}
          {nameInput('max-lg:order-3 max-lg:flex-[1_0_100%] max-lg:w-full truncate')}
          {tagChip}
          <Hearts inline value={rel.hearts ?? 0} icon={rel.icon ?? 'heart'} onChange={(slot) => onUpdate(rel.id, { hearts: nextFill(rel.hearts ?? 0, slot) })} />
        </div>
      ) : (
      <>
      <div className="flex flex-wrap lg:flex-nowrap items-center gap-x-2 gap-y-0.5">
        {orderCtl}
        {collapseBtn}
        {nameInput('max-lg:order-3 max-lg:flex-[1_0_100%] max-lg:w-full lg:order-1')}
        <Hearts value={rel.hearts ?? 0} icon={rel.icon ?? 'heart'} onChange={(slot) => onUpdate(rel.id, { hearts: nextFill(rel.hearts ?? 0, slot) })} />
        {/* Relação ligada a personagem da mesa não se apaga: a mesa traria o cartão de volta. */}
        {!virtual && !linked && (
          <button
            type="button"
            data-testid="relationship-remove"
            aria-label={`Remover relação ${rel.name || idx + 1}`}
            onClick={() => onRemove(rel.id)}
            className="max-lg:order-1 max-lg:ml-auto max-lg:min-w-[44px] lg:order-3 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded text-cherry hover:bg-blush cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {(linked || virtual) && (
        <div className="flex flex-wrap items-center gap-2 pb-1">
          {linked && (
            <span
              data-testid="relationship-linked"
              data-target-id={linked.id}
              title={`Ficha de ${linked.owner_username}`}
              className="inline-flex min-w-0 items-center gap-2 rounded-full border-2 border-line bg-card py-0.5 pl-0.5 pr-3 text-sm font-bold text-ink"
            >
              <span className="h-7 w-7 shrink-0 overflow-hidden rounded-full border border-line bg-well flex items-center justify-center text-grape">
                {linked.portrait_url ? (
                  <img src={linked.portrait_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              {/* Nome de usuário do dono: o nome do personagem já está no campo do cartão. */}
              <span className="truncate">{linked.owner_username}</span>
            </span>
          )}
          {virtual && (
            <p data-testid="relationship-virtual-hint" className="text-xs font-semibold text-subtle">
              Da sua mesa. Preencha para guardar na ficha.
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5 pb-1" role="group" aria-label="Parentesco">
        <span className="max-sm:basis-full text-xs font-bold uppercase tracking-wide text-subtle mr-1">Parentesco</span>
        {TAG_PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            data-testid="relationship-tag-preset"
            aria-pressed={rel.tag === p}
            onClick={() => onUpdate(rel.id, { tag: rel.tag === p ? '' : p })}
            className={`min-h-[34px] max-sm:min-h-[44px] whitespace-nowrap px-3 max-sm:px-2.5 rounded-full border-2 text-sm font-bold cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
              rel.tag === p
                ? 'bg-[#F2C230] border-line text-ink'
                : 'bg-card border-line/40 text-muted hover:border-line'
            }`}
          >
            {p}
          </button>
        ))}
        {isCustomTag && !editingTag && (
          <button
            type="button"
            data-testid="relationship-tag-custom-chip"
            aria-pressed="true"
            title="Clique para remover"
            onClick={() => onUpdate(rel.id, { tag: '' })}
            className="min-h-[34px] max-sm:min-h-[44px] whitespace-nowrap max-w-full truncate px-3 max-sm:px-2.5 rounded-full border-2 text-sm font-bold cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] bg-[#F2C230] border-line text-ink"
          >
            {tag}
          </button>
        )}
        {editingTag ? (
          <input
            type="text"
            data-testid="relationship-tag-input"
            maxLength={30}
            autoFocus
            aria-label="Parentesco personalizado"
            value={tagDraft}
            onChange={(e) => setTagDraft(e.target.value)}
            onBlur={commitTag}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commitTag()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                cancelTagRef.current = true
                setEditingTag(false)
              }
            }}
            placeholder="Amigo, tio, vizinha..."
            className="kob-ink-field min-w-0 w-40 max-lg:min-h-[44px] px-1.5 py-0.5 text-[15px] max-lg:text-[16px] text-ink-soft"
          />
        ) : (
          <button
            type="button"
            data-testid="relationship-tag-custom"
            aria-label="Personalizar parentesco"
            title="Escrever outro parentesco"
            onClick={startTagEdit}
            className="min-h-[34px] min-w-[34px] max-sm:min-h-[44px] max-sm:min-w-[44px] inline-flex items-center justify-center rounded-full border-2 text-sm font-bold cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] bg-card border-line/40 text-muted hover:border-line"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
          </button>
        )}
      </div>

      <div role="tablist" aria-label={`Relação ${idx + 1}`} className="flex items-end gap-1 pt-1 border-b-2 border-line/25">
        {tabBtn('about', 'Laço', 'relationship-tab-about')}
        {tabBtn(
          'question',
          'Pergunta',
          'relationship-tab-question',
          <>
            <PolyhedralDie die="d6" className="w-5 h-5" />
            {rel.question && (
              <span
                data-testid="relationship-question-dot"
                aria-label="Tem pergunta"
                className="h-2 w-2 rounded-full bg-[#E5348B] border border-line"
              />
            )}
          </>,
        )}
        <div role="group" aria-label="Ícone do medidor" className="ml-auto mb-1 inline-flex gap-1">
          {(['heart', 'skull'] as RelationshipIcon[]).map((ic) => {
            const on = (rel.icon ?? 'heart') === ic
            return (
              <button
                key={ic}
                type="button"
                data-testid={`relationship-icon-${ic}`}
                aria-pressed={on}
                aria-label={ic === 'heart' ? 'Medidor com corações' : 'Medidor com caveiras'}
                title={ic === 'heart' ? 'Corações' : 'Caveiras'}
                onClick={() => onUpdate(rel.id, { icon: ic })}
                className={`h-[30px] w-[30px] max-lg:h-11 max-lg:w-11 inline-flex items-center justify-center rounded-md border-2 p-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                  on
                    ? 'bg-card border-line shadow-[2px_2px_0_#17111F] ring-2 ring-[#F2C230]'
                    : 'bg-card/60 border-line/55 hover:bg-card hover:border-line'
                }`}
              >
                <span className="block h-5 w-5">{ic === 'heart' ? <ArcadeHeart filled={on} /> : <ArcadeSkull filled={on} />}</span>
              </button>
            )
          })}
        </div>
      </div>

      {tab === 'about' ? (
        <AutoTextarea
          minRows={2}
          maxLength={1000}
          aria-label={`Descrição da relação ${idx + 1}`}
          value={rel.description}
          onValueChange={(v) => onUpdate(rel.id, { description: v })}
          placeholder="Como se conheceram, segredos em comum ou rixas..."
          className="kob-ink-field w-full px-1.5 py-1 text-[15px] max-lg:text-[16px] text-ink-soft leading-snug"
        />
      ) : (
        <div role="tabpanel" className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Tipo da relação" className="flex flex-wrap gap-1.5">
              {KIND_ORDER.map((k) => (
                <button
                  key={k}
                  type="button"
                  data-testid={`relationship-kind-${k}`}
                  aria-pressed={rel.kind === k}
                  onClick={() => setKind(k)}
                  className={`min-h-[36px] px-3 rounded-full border-2 text-sm font-bold cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                    rel.kind === k
                      ? k === 'positive'
                        ? 'bg-[#3FB5A8] border-line text-ink'
                        : k === 'negative'
                          ? 'bg-[#E5348B] border-line text-ink'
                          : 'bg-[#A77BD9] border-line text-ink'
                      : 'bg-card border-line/40 text-muted hover:border-line'
                  }`}
                >
                  {KIND_LABEL[k]}
                </button>
              ))}
            </div>
            <button
              type="button"
              data-testid="relationship-question-roll"
              disabled={!rel.kind}
              onClick={roll}
              title={rel.kind ? 'Sortear uma pergunta do livro' : 'Escolha o tipo primeiro'}
              className="min-h-[36px] inline-flex items-center gap-1.5 pl-2 pr-3 rounded-lg border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-45 disabled:cursor-not-allowed text-sm font-bold text-ink shadow-[2px_2px_0_#17111F] cursor-pointer"
            >
              <PolyhedralDie die="d6" className="w-6 h-6" />
              <span>Sortear</span>
            </button>
            <button
              type="button"
              data-testid="relationship-question-list"
              disabled={!rel.kind}
              aria-haspopup="dialog"
              onClick={() => setListOpen(true)}
              className="min-h-[36px] px-3 rounded-lg border-2 border-line bg-card hover:bg-well disabled:opacity-45 disabled:cursor-not-allowed text-sm font-bold text-ink cursor-pointer"
            >
              Escolher da lista
            </button>
          </div>

          {kindIsDraft && (
            <p data-testid="relationship-question-draft" className="text-xs font-semibold text-amber-deep">
              {DRAFT_NOTE}
            </p>
          )}

          {pending && (
            <div
              role="alert"
              data-testid="relationship-question-confirm"
              className="rounded-lg border-2 border-[#9E5B04] bg-cream px-3 py-2 text-[14px] leading-snug text-muted"
            >
              <p>Trocar a pergunta? A sua resposta fica.</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="relationship-question-confirm-yes"
                  onClick={() => swap(pending)}
                  className="min-h-[34px] px-3 rounded-md border-2 border-line bg-[#F2C230] text-sm font-bold text-ink cursor-pointer"
                >
                  Trocar
                </button>
                <button
                  type="button"
                  data-testid="relationship-question-confirm-no"
                  onClick={() => setPending(null)}
                  className="min-h-[34px] px-3 rounded-md border-2 border-line bg-card text-sm font-bold text-ink cursor-pointer"
                >
                  Manter
                </button>
              </div>
            </div>
          )}

          {rel.question ? (
            <p
              key={qKey}
              data-testid="relationship-question"
              data-number={current?.number ?? ''}
              className="kob-q-in text-[15px] font-semibold leading-snug text-ink"
            >
              {current && <span className="font-brush text-lg text-[#E5348B] mr-1.5">nº {current.number}</span>}
              {rel.question}
            </p>
          ) : (
            <p className="text-[14px] italic text-subtle">
              {rel.kind ? 'Sorteie uma pergunta ou escolha da lista.' : 'Escolha o tipo para sortear uma pergunta.'}
            </p>
          )}

          <AutoTextarea
            minRows={2}
            maxLength={1000}
            data-testid="relationship-answer"
            aria-label={`Resposta da relação ${idx + 1}`}
            value={rel.answer}
            onValueChange={(v) => onUpdate(rel.id, { answer: v })}
            placeholder="Escreva a resposta..."
            className="kob-ink-field w-full px-1.5 py-1 text-[15px] max-lg:text-[16px] text-ink-soft leading-snug"
          />
        </div>
      )}

      </>
      )}

      {listOpen && rel.kind && (
        <MenuDialog
          kicker={`Perguntas ${KIND_PLURAL[rel.kind]}`}
          title="Escolher pergunta"
          testId="relationship-question-menu"
          widthClass="max-w-2xl"
          onClose={() => setListOpen(false)}
        >
          {kindIsDraft && (
            <p data-testid="relationship-question-draft-list" className="px-4 pt-3 text-xs font-semibold text-amber-deep">
              {DRAFT_NOTE}
            </p>
          )}
          <ul className="p-4 space-y-2">
            {presets
              .filter((p) => p.kind === rel.kind)
              .map((p) => {
                const key = nameKey(p.text)
                const used = usedKeys?.has(key) ?? false
                const mine = key === questionKey
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      data-testid={`relationship-question-option-${p.id}`}
                      data-used={used ? 'true' : 'false'}
                      onClick={() => {
                        setListOpen(false)
                        if (!mine) request(p)
                      }}
                      className={`w-full text-left flex items-start gap-2.5 rounded-lg border-2 px-3 py-2 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                        used
                          ? 'bg-well/80 border-rule-deep hover:border-line'
                          : 'bg-sheet border-line shadow-[2px_2px_0_#17111F] hover:bg-card'
                      }`}
                    >
                      <span className="font-brush text-lg leading-none mt-1 shrink-0 text-[#E5348B]">nº {p.number}</span>
                      <span
                        className={`flex-1 min-w-0 text-[15px] font-semibold leading-snug ${
                          used ? 'line-through text-faint' : 'text-ink'
                        }`}
                      >
                        {p.text}
                      </span>
                      {(used || mine) && (
                        <span className="text-xs font-bold text-muted border border-rule-deep rounded-full px-2 py-0.5 shrink-0">
                          {mine ? 'Esta relação' : 'Em uso'}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
          </ul>
        </MenuDialog>
      )}
    </div>
  )
}

/** Cinco corações em sequência: clicar no n enche do 1 ao n; clicar no n com exatamente n cheios deixa n - 1. */
function Hearts({ value, icon, onChange, inline = false }: { value: number; icon: RelationshipIcon; onChange: (slot: number) => void; inline?: boolean }) {
  const [pop, setPop] = useState<{ n: number; from: number; to: number } | null>(null)
  const click = (slot: number) => {
    const to = nextFill(value, slot)
    setPop((p) => ({ n: (p?.n ?? 0) + 1, from: Math.min(value, to), to: Math.max(value, to) }))
    onChange(slot)
  }
  return (
    <div data-testid="relationship-hearts" data-hearts={value} role="group" data-icon={icon} aria-label={`${icon === 'skull' ? 'Ódio' : 'Afeto'}: ${value} de 5 ${icon === 'skull' ? 'caveiras' : 'corações'}`} className={`order-4 ${inline ? '' : 'max-lg:basis-full'} lg:order-2 flex items-center shrink-0`}>
      {[1, 2, 3, 4, 5].map((slot) => {
        const filled = slot <= value
        const popping = pop !== null && slot > pop.from && slot <= pop.to
        return (
          <button
            key={popping ? `${slot}-${pop.n}` : slot}
            type="button"
            data-testid={`relationship-heart-${slot}`}
            aria-pressed={filled}
            aria-label={`${slot} de 5 ${icon === 'skull' ? 'caveiras' : 'corações'}`}
            onClick={() => click(slot)}
            className="h-8 w-8 max-lg:h-11 max-lg:w-10 inline-flex items-center justify-center rounded-md p-0 bg-transparent border-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B]"
          >
            <span className={`block h-7 w-7 ${popping ? 'kob-heart-pop' : ''}`}>
              {icon === 'skull' ? <ArcadeSkull filled={filled} /> : <ArcadeHeart filled={filled} />}
            </span>
          </button>
        )
      })}
    </div>
  )
}
