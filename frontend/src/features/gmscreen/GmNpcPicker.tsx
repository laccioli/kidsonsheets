import { useEffect, useId, useMemo, useState } from 'react'
import { Check, Dices, Plus, Search, Users } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import type { CampaignNpc } from '../../types/campaign'
import { GmNpcCategoryPicker } from './GmNpcCategoryPicker'
import { BTN_ACTION, BTN_SQUARE, FIELD_BESIDE, groupNpcs, rollSceneName } from './sceneSupport'

interface GmNpcPickerProps {
  campaignId: number
  onAuthError: (err: unknown) => boolean
  /** O NPC já está na cena? */
  isPicked: (npc: CampaignNpc) => boolean
  /** Clicar numa linha: nas duas telas, quem decide se põe ou tira. */
  onPick: (npc: CampaignNpc) => void
  /** Desabilita as linhas ainda não escolhidas (limite de itens). */
  full?: boolean
  /** Linha já escolhida fica parada (sem tirar). */
  lockPicked?: boolean
  /** Depois de criar o NPC: quem chama usa o NPC e avisa a guia de NPCs. */
  onCreated: (npc: CampaignNpc) => void
  /** Altura máxima da lista rolável. */
  listClass?: string
}

const LABEL = 'text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]'
const FIELD = FIELD_BESIDE
const BTN = BTN_ACTION

/** Lista de NPCs da mesa com busca, categorias e "Criar NPC" no lugar. Usada na janela do quadro e no modal de cena. */
export function GmNpcPicker({
  campaignId,
  onAuthError,
  isPicked,
  onPick,
  full = false,
  lockPicked = false,
  onCreated,
  listClass = 'max-h-64',
}: GmNpcPickerProps) {
  const [list, setList] = useState<CampaignNpc[] | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const formId = useId()

  // A lista é buscada quando o seletor abre.
  useEffect(() => {
    let cancelled = false
    api.campaigns
      .npcs(campaignId)
      .then((out) => {
        if (!cancelled) setList(out.npcs)
      })
      .catch((err) => {
        if (cancelled || onAuthError(err)) return
        setLoadError(true)
      })
    return () => {
      cancelled = true
    }
  }, [campaignId, onAuthError])

  const { groups, categories } = useMemo(() => groupNpcs(list ?? [], query), [list, query])

  const create = async () => {
    const clean = name.trim()
    if (!clean || saving) return
    setSaving(true)
    setError(null)
    try {
      const npc = await api.campaigns.addNpc(campaignId, { name: clean.slice(0, 80), category, note: '' })
      setList((prev) => [...(prev ?? []), npc])
      setCreating(false)
      setName('')
      onCreated(npc)
    } catch (err) {
      if (!onAuthError(err)) {
        setError(err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.')
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative block flex-1 min-w-[10rem]">
          <span className="sr-only">Buscar NPC</span>
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B3FA0]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar NPC..."
            className={`${FIELD} pl-9`}
          />
        </label>
        <button
          type="button"
          data-testid="gm-npc-quick-new"
          aria-expanded={creating}
          onClick={() => setCreating((v) => !v)}
          className={`${BTN} bg-[#3FB5A8] hover:bg-[#2F9E91] text-[#17111F] shadow-[2px_2px_0_#17111F]`}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          Criar NPC
        </button>
      </div>

      {creating && (
        <form
          data-testid="gm-npc-quick-form"
          className="rounded-lg border-2 border-dashed border-[#17111F]/60 bg-[#FFFDF7] p-2.5 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void create()
          }}
        >
          <label className="block min-w-0">
            <span className={LABEL}>Nome</span>
            <span className="flex items-center gap-2">
              <input
                type="text"
                maxLength={80}
                value={name}
                data-autofocus
                onChange={(e) => setName(e.target.value)}
                className={FIELD}
              />
              <button
                type="button"
                aria-label="Sortear nome"
                title="Sortear nome"
                onClick={() => setName(rollSceneName())}
                className={`${BTN_SQUARE} bg-[#F2C230] hover:bg-[#F7CF52] text-[#17111F]`}
              >
                <Dices className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
              </button>
            </span>
          </label>
          <div>
            <span id={`${formId}-label`} className={LABEL}>
              Categoria
            </span>
            <GmNpcCategoryPicker idPrefix={formId} categories={categories} value={category} onChange={setCategory} />
          </div>
          {error && (
            <p role="alert" className="m-0 text-xs font-medium text-[#B8282E]">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)} className={`${BTN} bg-[#FFFDF7] hover:bg-[#F3EADB] text-[#17111F]`}>
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!name.trim() || saving}
              className={`${BTN} bg-[#3FB5A8] hover:bg-[#2F9E91] text-[#17111F] shadow-[2px_2px_0_#17111F]`}
            >
              Criar e adicionar
            </button>
          </div>
        </form>
      )}

      {list === null ? (
        <p className="m-0 text-sm text-[#4A3B5C]">{loadError ? 'Não foi possível carregar.' : 'Carregando...'}</p>
      ) : list.length === 0 ? (
        <p className="m-0 text-[15px] text-[#5E4E70] italic py-2 text-center">Nenhum NPC nesta mesa ainda.</p>
      ) : groups.length === 0 ? (
        <p className="m-0 text-[15px] text-[#5E4E70] italic py-2 text-center">Nenhum NPC encontrado.</p>
      ) : (
        <div className={`${listClass} overflow-y-auto flex flex-col gap-2 pr-1`}>
          {groups.map((g) => (
            <div key={g.key}>
              <p className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]">{g.label}</p>
              <ul className="m-0 mt-1 p-0 list-none flex flex-col gap-1.5">
                {g.items.map((npc) => {
                  const picked = isPicked(npc)
                  return (
                    <li key={npc.id}>
                      <button
                        type="button"
                        aria-pressed={picked}
                        disabled={(picked && lockPicked) || (!picked && full)}
                        onClick={() => onPick(npc)}
                        className={`w-full min-h-[44px] flex items-center gap-2 text-left rounded-lg border-2 border-[#17111F] px-3 py-1.5 cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
                          picked ? 'bg-[#E6F4F1]' : 'bg-[#FFFDF7] hover:bg-[#F3EADB] disabled:opacity-50'
                        }`}
                      >
                        <Users className="w-4 h-4 shrink-0 text-[#6B3FA0]" aria-hidden="true" />
                        <span className="flex-1 min-w-0">
                          <span className="block text-[15px] font-bold leading-snug break-words">{npc.name}</span>
                          {npc.trope && (
                            <span className="block text-xs text-[#4A3B5C] leading-snug break-words">{npc.trope}</span>
                          )}
                        </span>
                        {picked && (
                          <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-[#0F4D46]">
                            <Check className="w-4 h-4" aria-hidden="true" />
                            {lockPicked ? 'Na cena' : ''}
                          </span>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
