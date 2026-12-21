import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Check, ChevronDown, ListFilter, Plus, Search, Users, X } from 'lucide-react'
import { GmSceneTitle } from './GmSceneTitle'
import { api, ApiError } from '../../lib/api'
import { nameKey } from '../../lib/text'
import type { CampaignNpc, PublicSheetCard, SceneCard } from '../../types/campaign'
import type { SetSceneCards } from './sceneCards'
import { FIXED_NPC_CATEGORIES } from './sceneSupport'
import type { Presets } from '../../types/presets'
import { GmNpcCard } from './GmNpcSheet'
import { GmNpcCategoryPicker } from './GmNpcCategoryPicker'

export interface NpcFormRequest {
  name: string
  note?: string
  nonce: number
}

interface FormState {
  name: string
  category: string
  note: string
  focusCategory: boolean
  key: number
}

interface NpcFormProps {
  initial: FormState
  categories: string[]
  saving: boolean
  error: string | null
  onSave: (value: { name: string; category: string; note: string }) => void
  onCancel: () => void
}

function NpcForm({ initial, categories, saving, error, onSave, onCancel }: NpcFormProps) {
  const [name, setName] = useState(initial.name)
  const [category, setCategory] = useState(initial.category)
  const [note, setNote] = useState(initial.note)
  const nameRef = useRef<HTMLInputElement | null>(null)
  const categoryGroupRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const group = categoryGroupRef.current
    const target = initial.focusCategory
      ? (group?.querySelector<HTMLElement>('button[aria-pressed="true"]') ??
        group?.querySelector<HTMLElement>('button'))
      : nameRef.current
    target?.focus()
  }, [initial.focusCategory])

  const valid = name.trim() !== '' && category.trim() !== ''
  const FIELD =
    'w-full min-h-[36px] max-[70rem]:min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 text-sm max-[70rem]:text-[16px] focus:outline-none focus:border-[#6B3FA0]'
  const LABEL = 'text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]'

  return (
    <form
      data-testid="gm-npc-form"
      className="mt-3 rounded-lg border border-[#17111F]/70 bg-[#FFFDF7] p-3 grid grid-cols-1 min-[44rem]:grid-cols-2 gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid && !saving) onSave({ name: name.trim(), category: category.trim(), note: note.trim() })
      }}
    >
      <label className="block min-w-0 min-[44rem]:col-span-2">
        <span className={LABEL}>Nome</span>
        <input
          ref={nameRef}
          type="text"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={FIELD}
        />
      </label>
      <div ref={categoryGroupRef} className="min-w-0 min-[44rem]:col-span-2">
        <GmNpcCategoryPicker
          idPrefix={`gm-npc-form-cat-${initial.key}`}
          categories={categories}
          value={category}
          onChange={setCategory}
        />
      </div>
      <label className="block min-w-0 min-[44rem]:col-span-2">
        <span className={LABEL}>Anotação</span>
        <textarea
          rows={2}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          className="w-full rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-1.5 text-sm max-[70rem]:text-[16px] resize-y focus:outline-none focus:border-[#6B3FA0]"
        />
      </label>
      {error && (
        <p role="alert" className="m-0 text-sm font-medium text-[#B8282E] min-[44rem]:col-span-2">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 min-[44rem]:col-span-2">
        <button
          type="submit"
          disabled={!valid || saving}
          className="min-h-[36px] max-[70rem]:min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] px-4 text-sm font-bold text-[#17111F] whitespace-nowrap shadow-[2px_2px_0_#17111F] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#E5348B]"
        >
          Salvar
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[36px] max-[70rem]:min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#F3EADB] px-3 max-[70rem]:px-4 text-sm font-bold text-[#17111F] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
        >
          Cancelar
        </button>
      </div>
    </form>
  )
}

interface GmNpcListProps {
  campaignId: number
  archived: boolean
  npcs: CampaignNpc[] | null
  setNpcs: Dispatch<SetStateAction<CampaignNpc[] | null>>
  loadError: string | null
  onRetry: () => void
  onAuthError: (err: unknown) => boolean
  /** Pedido para abrir o formulário com um nome (vindo do gerador). */
  request: NpcFormRequest | null
  /** Personagens de jogador da mesa (relações dos NPCs). */
  characters: PublicSheetCard[]
  presets: Presets | null
  sceneCards: SceneCard[]
  setSceneCards: SetSceneCards
}

interface CategoryFilterProps {
  /** 'all' ou a chave da categoria. */
  value: string
  options: { key: string; label: string }[]
  onPick: (key: string) => void
}

/** Filtro de categoria: botão com a escolha atual e a lista aberta logo abaixo. */
function CategoryFilter({ value, options, onPick }: CategoryFilterProps) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const all = [{ key: 'all', label: 'Todos' }, ...options]
  const current = all.find((o) => o.key === value) ?? all[0]
  const filtering = current.key !== 'all'

  return (
    <div ref={wrapRef} className="relative shrink-0 max-[44rem]:w-full">
      <button
        type="button"
        data-testid="gm-npc-filter"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Filtrar por categoria: ${current.label}`}
        onClick={() => setOpen((v) => !v)}
        className={`w-full max-w-[14rem] max-[44rem]:max-w-none min-h-[36px] max-[70rem]:min-h-[44px] inline-flex items-center gap-1.5 px-2.5 rounded-lg border-2 border-[#17111F] text-sm max-[70rem]:text-[16px] font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
          filtering ? 'bg-[#6B3FA0] text-[#FFFDF7]' : 'bg-[#FFFDF7] text-[#17111F] hover:bg-[#F3EADB]'
        }`}
      >
        <ListFilter className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 min-w-0 truncate text-left">{current.label}</span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Filtrar por categoria"
          className="absolute right-0 top-full z-30 mt-1.5 m-0 p-1 list-none min-w-full w-max max-w-[16rem] max-[44rem]:max-w-none max-h-64 overflow-y-auto rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] shadow-[2px_2px_0_#17111F]"
        >
          {all.map((o) => {
            const selected = o.key === current.key
            return (
              <li key={o.key} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onPick(o.key)
                    setOpen(false)
                  }}
                  className={`w-full min-h-[32px] max-[70rem]:min-h-[44px] flex items-center gap-2 px-2 rounded-md text-left text-sm max-[70rem]:text-[16px] font-bold text-[#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
                    selected ? 'bg-[#F2C230]' : 'hover:bg-[#F3EADB]'
                  }`}
                >
                  <Check
                    className={`w-3.5 h-3.5 shrink-0 ${selected ? '' : 'invisible'}`}
                    strokeWidth={3}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 truncate">{o.label}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** NPCs da mesa, agrupados por categoria. */
export function GmNpcList({
  campaignId,
  archived,
  npcs,
  setNpcs,
  loadError,
  onRetry,
  onAuthError,
  request,
  characters,
  presets,
  sceneCards,
  setSceneCards,
}: GmNpcListProps) {
  const [filter, setFilter] = useState<string>('all')
  // Busca: só filtro de tela, por nome, tropo ou anotação.
  const [query, setQuery] = useState('')
  const q = nameKey(query)
  const [form, setForm] = useState<FormState | null>(null)
  const [seenNonce, setSeenNonce] = useState(0)
  const [nextKey, setNextKey] = useState(1)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Categorias: as fixas primeiro e as outras da mesa em ordem alfabética; o nome mostrado é o primeiro digitado.
  const categories = useMemo(() => {
    const shown = new Map<string, string>()
    for (const c of FIXED_NPC_CATEGORIES) shown.set(nameKey(c), c)
    const extras = new Map<string, string>()
    for (const npc of npcs ?? []) {
      const key = nameKey(npc.category)
      if (!shown.has(key) && !extras.has(key)) extras.set(key, npc.category.trim())
    }
    const sorted = [...extras.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
    return [...shown.entries(), ...sorted].map(([key, label]) => ({ key, label }))
  }, [npcs])

  const activeFilter = categories.some((c) => c.key === filter) ? filter : 'all'
  const filterLabel = categories.find((c) => c.key === activeFilter)?.label ?? ''

  const groups = useMemo(() => {
    const list = npcs ?? []
    return categories
      .filter((c) => activeFilter === 'all' || c.key === activeFilter)
      .map((c) => ({
        ...c,
        items: list.filter(
          (n) =>
            nameKey(n.category) === c.key &&
            (q === '' || [n.name, n.trope, n.note].some((text) => nameKey(text).includes(q))),
        ),
      }))
      .filter((g) => g.items.length > 0)
  }, [categories, npcs, activeFilter, q])

  const openForm = (init: Partial<FormState>) => {
    setNextKey((k) => k + 1)
    setFormError(null)
    setForm({
      name: '',
      category: filterLabel,
      note: '',
      focusCategory: false,
      key: nextKey,
      ...init,
    })
  }

  if (request && request.nonce !== seenNonce && !archived) {
    setSeenNonce(request.nonce)
    openForm({ name: request.name, note: request.note ?? '', focusCategory: true })
  }

  const fail = (err: unknown, target: 'form' | 'list') => {
    if (onAuthError(err)) return
    const msg = err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.'
    if (target === 'form') setFormError(msg)
    else setError(msg)
  }

  const save = async (value: { name: string; category: string; note: string }) => {
    if (!form || archived) return
    setSaving(true)
    setFormError(null)
    try {
      const created = await api.campaigns.addNpc(campaignId, value)
      setNpcs((prev) => [...(prev ?? []), created])
      setForm(null)
    } catch (err) {
      fail(err, 'form')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (npc: CampaignNpc) => {
    setError(null)
    try {
      await api.campaigns.deleteNpc(campaignId, npc.id)
      setNpcs((prev) => prev?.filter((n) => n.id !== npc.id) ?? prev)
    } catch (err) {
      fail(err, 'list')
    }
  }

  return (
    <section
      data-testid="gm-npcs"
      aria-labelledby="gm-npcs-h"
      className="kob-paper-sheet rounded-xl p-4 text-[#17111F] min-w-0 min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:h-full min-[70rem]:min-h-0"
    >
      <div className="flex items-center justify-between gap-2">
        <GmSceneTitle id="gm-npcs-h" icon={<Users aria-hidden="true" />} seal="text-[#0F6B60]">
          NPCs
        </GmSceneTitle>
        {!archived && (
          <button
            type="button"
            data-testid="gm-npc-new"
            onClick={() => openForm({})}
            className="min-h-[36px] max-[70rem]:min-h-[44px] inline-flex items-center gap-1.5 px-3 max-[70rem]:px-3.5 text-sm font-bold whitespace-nowrap rounded-lg border-2 border-[#17111F] bg-[#3FB5A8] hover:bg-[#2F9E91] shadow-[2px_2px_0_#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Novo NPC
          </button>
        )}
      </div>

      {/* Busca e filtro de categoria na mesma linha; os cartões seguem agrupados por categoria. */}
      <div className="mt-3 flex flex-wrap items-center gap-2">
      <div className="relative flex-1 min-w-[12rem]">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5E4E70]"
          aria-hidden="true"
        />
        <input
          type="text"
          data-testid="gm-npc-search"
          aria-label="Buscar NPC"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por nome, tropo ou anotação..."
          className="w-full min-h-[36px] max-[70rem]:min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] pl-8 pr-9 max-[70rem]:pr-11 py-1 text-sm max-[70rem]:text-[16px] text-[#17111F] placeholder:text-[#7D6E8F] focus:outline-none focus:border-[#6B3FA0]"
        />
        {query && (
          <button
            type="button"
            data-testid="gm-npc-search-clear"
            aria-label="Limpar busca"
            onClick={() => setQuery('')}
            className="absolute right-1 max-[70rem]:right-0 top-1/2 -translate-y-1/2 h-7 w-7 max-[70rem]:h-11 max-[70rem]:w-11 inline-flex items-center justify-center rounded text-[#4A3B5C] hover:bg-[#EAE0CE] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
      <CategoryFilter value={activeFilter} options={categories} onPick={setFilter} />
      </div>

      {/* Em tela larga o cartão não cresce: formulário e lista rolam aqui dentro. */}
      <div className="min-[70rem]:flex-1 min-[70rem]:min-h-0 min-[70rem]:overflow-y-auto min-[70rem]:pr-1">
      {form && !archived && (
        <NpcForm
          key={form.key}
          initial={form}
          categories={categories.map((c) => c.label)}
          saving={saving}
          error={formError}
          onSave={(v) => void save(v)}
          onCancel={() => setForm(null)}
        />
      )}

      {error && (
        <p role="alert" className="mt-2 mb-0 text-sm font-medium text-[#B8282E]">
          {error}
        </p>
      )}

      <div className="mt-3 max-h-80 max-[44rem]:max-h-none min-[70rem]:max-h-none overflow-y-auto max-[44rem]:overflow-visible min-[70rem]:overflow-visible pr-1 max-[44rem]:pr-0 min-[70rem]:pr-0">
        {npcs === null ? (
          loadError ? (
            <p role="alert" className="m-0 text-sm font-medium text-[#B8282E]">
              {loadError}{' '}
              <button
                type="button"
                onClick={onRetry}
                className="font-bold underline underline-offset-2 cursor-pointer"
              >
                Tentar de novo
              </button>
            </p>
          ) : (
            <p className="m-0 text-sm text-[#4A3B5C]">Carregando...</p>
          )
        ) : npcs.length === 0 ? (
          <p className="m-0 font-brush text-xl leading-tight text-[#5E4E70]">Nenhum NPC anotado ainda.</p>
        ) : groups.length === 0 ? (
          <p data-testid="gm-npc-search-empty" className="m-0 font-brush text-xl leading-tight text-[#5E4E70]">
            {q ? 'Nenhum NPC encontrado.' : 'Nenhum NPC nessa categoria.'}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            {groups.map((group) => (
              <div key={group.key}>
                <h3 className="m-0 mb-1.5 flex items-center gap-2 font-brush text-xl text-[#B51766] leading-tight">
                  <span className="min-w-0 break-words">{group.label}</span>
                  <span className="flex-1 border-t-2 border-dashed border-[#C7B9A1]" aria-hidden="true" />
                </h3>
                {/* Duas colunas fixas por posição (pares e ímpares): abrir uma ficha não muda ninguém de coluna. */}
                <ul className="m-0 p-0 list-none flex flex-col gap-2 min-[44rem]:grid min-[44rem]:grid-cols-2 min-[44rem]:items-start">
                  {[0, 1].map((col) => (
                    <li key={col} className="contents min-[44rem]:flex min-[44rem]:flex-col min-[44rem]:gap-2 min-[44rem]:min-w-0">
                      <ul className="contents">
                        {group.items.map((npc, index) =>
                          index % 2 === col ? (
                            <li key={npc.id} style={{ order: index }} className="min-w-0 list-none">
                              <GmNpcCard
                                campaignId={campaignId}
                                archived={archived}
                                npc={npc}
                                characters={characters}
                                onChange={(next) =>
                                  setNpcs((prev) => prev?.map((n) => (n.id === next.id ? next : n)) ?? prev)
                                }
                                onError={setError}
                                onAuthError={onAuthError}
                                presets={presets}
                                sceneCards={sceneCards}
                                setSceneCards={setSceneCards}
                                categories={categories.map((c) => c.label)}
                                onDelete={() => void remove(npc)}
                              />
                            </li>
                          ) : null,
                        )}
                      </ul>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
    </section>
  )
}
