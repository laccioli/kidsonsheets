import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Camera, Check, ChevronDown, Copy, Loader2, Minus, Pencil, Plus, RefreshCw, UserRound } from 'lucide-react'
import { api, ApiError, type NpcPatchBody } from '../../lib/api'
import { ScenePinButton } from './GmHooksTable'
import { isInScene, npcSceneDraft, pinToScene, unpinFromScene, type SetSceneCards } from './sceneCards'
import { copyImageToClipboard } from './sceneSupport'
import type {
  CampaignNpc,
  NpcAttributes,
  NpcRelation,
  PublicSheetCard,
  SceneCard,
} from '../../types/campaign'
import type { PresetArchetype, Presets } from '../../types/presets'
import {
  AGE_GROUP_LABELS,
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  type Attributes,
  type AttributeId,
  type DieType,
} from '../../types/sheet'
import { PortraitCropDialog } from '../sheet/components/PortraitCropDialog'
import { DiePickerPopover } from '../sheet/dice/DiePickerPopover'
import { PolyhedralDie } from '../sheet/dice/PolyhedralDie'
import { formatBreakdown, rollExploding } from '../sheet/dice/roll'
import { ArcadeHeart, ArcadeSkull } from '../sheet/icons/ArcadeMeter'
import { nextFill } from '../sheet/sheetReducer'
import { GmNpcCategoryPicker } from './GmNpcCategoryPicker'
import { GmNpcTropeMenu } from './GmNpcTropeMenu'
import { ConfirmDeleteButton } from './GmHooksTable'

const ATTRIBUTE_SHORT: Record<AttributeId, string> = {
  brains: 'CÉR',
  brawn: 'MÚS',
  fight: 'LUT',
  flight: 'FUG',
  charm: 'CHA',
  grit: 'COR',
}


const LABEL = 'text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]'
const INK = 'kob-ink-field min-w-0 px-1.5 py-0.5 text-[#17111F]'
const AGE_STEP =
  'h-[22px] w-[22px] max-[70rem]:h-11 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center rounded border-[1.5px] border-[#17111F] bg-[#EAE0CE] hover:bg-[#F2C230] text-[#17111F] cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-[#EAE0CE] focus-visible:outline-2 focus-visible:outline-[#E5348B]'
const MAX_AGE = 120

function formatBonus(n: number): string {
  if (n === 0) return '0'
  return n > 0 ? `+${n}` : `\u2212${Math.abs(n)}`
}

/** Dados do NPC no formato que o seletor de dados da ficha espera. */
function toSheetAttributes(attrs: NpcAttributes): Attributes {
  const out = {} as Attributes
  for (const id of ATTRIBUTE_ORDER) out[id] = { die: attrs[id], bonus: 0 }
  return out
}

function Avatar({ url, name, size }: { url: string | null; name: string; size: string }) {
  return url ? (
    <img
      src={url}
      alt=""
      className={`${size} shrink-0 rounded-full object-cover border-2 border-[#17111F] bg-[#26153F]`}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`${size} shrink-0 rounded-full border-2 border-[#17111F] bg-[#EAE0CE] text-[#6B3FA0] inline-flex items-center justify-center font-display uppercase leading-none`}
    >
      {name.trim().charAt(0) || <UserRound className="w-1/2 h-1/2" />}
    </span>
  )
}

interface RollResult {
  attr: AttributeId
  die: DieType
  faces: number[]
  bonus: number
}

interface GmNpcCardProps {
  campaignId: number
  archived: boolean
  npc: CampaignNpc
  /** Personagens de jogador da mesa, para as relações. */
  characters: PublicSheetCard[]
  presets: Presets | null
  categories: string[]
  onChange: (npc: CampaignNpc) => void
  onError: (message: string) => void
  onAuthError: (err: unknown) => boolean
  onDelete: () => void
  sceneCards: SceneCard[]
  setSceneCards: SetSceneCards
}

/** Cartão de NPC: linha fechada e ficha simplificada que abre (e edita) no mesmo lugar. */
export function GmNpcCard({
  campaignId,
  archived,
  npc,
  characters,
  presets,
  categories,
  onChange,
  onError,
  onAuthError,
  onDelete,
  sceneCards,
  setSceneCards,
}: GmNpcCardProps) {
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [relationsOpen, setRelationsOpen] = useState(() => npc.relations.some((r) => r.hearts > 0 || r.text.trim() !== ''))
  const [iconDraft, setIconDraft] = useState<Record<string, 'heart' | 'skull'>>({})
  const [picker, setPicker] = useState<AttributeId | null>(null)
  const [tropeMenu, setTropeMenu] = useState(false)
  const [result, setResult] = useState<RollResult | null>(null)
  const [name, setName] = useState(npc.name)
  const [trope, setTrope] = useState(npc.trope)
  const [age, setAge] = useState(npc.age)
  const [note, setNote] = useState(npc.note)
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(npc.relations.map((r) => [r.sheet_id, r.text])),
  )
  const [cropFile, setCropFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [copyState, setCopyState] = useState<'idle' | 'done' | 'fail'>('idle')
  const fileRef = useRef<HTMLInputElement | null>(null)
  const copyTimer = useRef<number | null>(null)
  const bodyId = `gm-npc-body-${npc.id}`
  const relationsId = `gm-npc-rel-${npc.id}`
  const canEdit = editing && !archived

  const group = npc.age_group ? (presets?.age_groups.find((g) => g.id === npc.age_group) ?? null) : null
  // Na edição a linha da faixa acompanha o que está no campo, antes mesmo de gravar.
  const draftGroup =
    age && presets ? (presets.age_groups.find((g) => +age >= g.min_age && +age <= g.max_age) ?? null) : null
  const shownGroup = canEdit ? draftGroup : group
  const shownBonus = shownGroup
    ? ATTRIBUTE_ORDER.filter((id) => (shownGroup.bonuses[id] ?? 0) !== 0)
        .map((id) => `+${shownGroup.bonuses[id]} ${ATTRIBUTE_LABELS[id]}`)
        .join(', ')
    : ''
  const bonusOf = (id: AttributeId): number => group?.bonuses[id] ?? 0
  const bonusText = group
    ? ATTRIBUTE_ORDER.filter((id) => bonusOf(id) !== 0)
        .map((id) => `+${bonusOf(id)} ${ATTRIBUTE_LABELS[id]}`)
        .join(', ')
    : ''

  const fail = (err: unknown) => {
    if (onAuthError(err)) return
    onError(err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.')
  }

  // Alfinete: copia o NPC para o quadro da cena (uma vez só: o servidor devolve o cartão que já existe).
  const inScene = isInScene(sceneCards, 'npc', npc.id)

  const patch = async (body: NpcPatchBody, optimistic: CampaignNpc) => {
    if (archived) return
    const previous = npc
    onChange(optimistic)
    try {
      onChange(await api.campaigns.updateNpc(campaignId, npc.id, body))
    } catch (err) {
      onChange(previous)
      fail(err)
    }
  }

  const commitName = () => {
    const clean = name.trim()
    if (!clean) {
      setName(npc.name)
      return
    }
    if (clean !== npc.name) void patch({ name: clean }, { ...npc, name: clean })
  }

  const commitTrope = () => {
    const clean = trope.trim()
    if (clean !== npc.trope) void patch({ trope: clean }, { ...npc, trope: clean })
  }

  const commitNote = () => {
    const clean = note.trim()
    if (clean !== npc.note) void patch({ note: clean }, { ...npc, note: clean })
  }

  // A faixa acompanha a idade quando ela cai numa das faixas conhecidas.
  const commitAge = () => {
    const clean = age.replace(/\D/g, '').slice(0, 3)
    setAge(clean)
    const found =
      clean && presets
        ? presets.age_groups.find((g) => +clean >= g.min_age && +clean <= g.max_age)
        : null
    const nextGroup = found ? found.id : null
    if (clean === npc.age && nextGroup === npc.age_group) return
    void patch({ age: clean, age_group: nextGroup }, { ...npc, age: clean, age_group: nextGroup })
  }

  // Menos e mais: o campo muda na hora e a gravação espera os cliques pararem.
  const [ageStep, setAgeStep] = useState(0)
  const ageNumber = age ? Math.min(+age, 999) : 0
  const stepAge = (delta: number) => {
    const next = Math.max(0, Math.min(MAX_AGE, ageNumber + delta))
    setAge(next === 0 ? '' : String(next))
    setAgeStep((n) => n + 1)
  }
  useEffect(() => {
    if (ageStep === 0) return
    const timer = window.setTimeout(commitAge, 400)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ageStep])

  const pickCategory = (category: string) => {
    if (category === npc.category) return
    void patch({ category }, { ...npc, category })
  }

  const pickDie = (id: AttributeId, die: DieType | null) => {
    void patch({ attributes: { [id]: die } }, { ...npc, attributes: { ...npc.attributes, [id]: die } })
  }

  const pickTrope = (archetype: PresetArchetype) => {
    const attributes: NpcAttributes = { ...npc.attributes }
    for (const id of ATTRIBUTE_ORDER) attributes[id] = archetype.dice[id]
    setTrope(archetype.name)
    setTropeMenu(false)
    void patch({ trope: archetype.name, attributes }, { ...npc, trope: archetype.name, attributes })
  }

  const rollAttribute = (id: AttributeId) => {
    const die = npc.attributes[id]
    if (!die) return
    setResult({ attr: id, die, faces: rollExploding(die), bonus: bonusOf(id) })
  }

  const relationOf = (sheetId: string): NpcRelation => {
    const stored = npc.relations.find((r) => r.sheet_id === sheetId)
    const icon = iconDraft[sheetId] ?? stored?.icon ?? 'heart'
    return { sheet_id: sheetId, text: stored?.text ?? '', icon, hearts: stored?.hearts ?? 0 }
  }

  // O servidor descarta a relação sem texto e sem marcas; a tela faz o mesmo na hora.
  const saveRelation = (next: NpcRelation) => {
    setIconDraft((prev) => ({ ...prev, [next.sheet_id]: next.icon }))
    const rest = npc.relations.filter((r) => r.sheet_id !== next.sheet_id)
    const keep = next.text.trim() !== '' || next.hearts > 0
    const relations = keep ? [...rest, { ...next, text: next.text.trim() }] : rest
    void patch({ relations }, { ...npc, relations })
  }

  const commitRelationText = (sheetId: string) => {
    const current = relationOf(sheetId)
    const text = (drafts[sheetId] ?? current.text).trim()
    if (text !== current.text) saveRelation({ ...current, text })
  }

  const upload = async (blob: Blob, filename: string) => {
    setUploading(true)
    try {
      onChange(await api.campaigns.uploadNpcPortrait(campaignId, npc.id, blob, filename))
    } catch (err) {
      if (!onAuthError(err)) throw err
    } finally {
      setUploading(false)
    }
    setCropFile(null)
  }

  const removePhoto = async () => {
    try {
      await api.campaigns.deleteNpcPortrait(campaignId, npc.id)
      onChange({ ...npc, portrait_url: null })
    } catch (err) {
      fail(err)
    }
  }

  const copyPhoto = async () => {
    if (!npc.portrait_url) return
    let next: 'done' | 'fail' = 'done'
    try {
      if (typeof ClipboardItem === 'undefined') throw new Error('sem suporte')
      await copyImageToClipboard(npc.portrait_url)
    } catch {
      next = 'fail'
    }
    setCopyState(next)
    if (copyTimer.current !== null) window.clearTimeout(copyTimer.current)
    copyTimer.current = window.setTimeout(() => setCopyState('idle'), next === 'done' ? 1500 : 6000)
  }

  const ageLine = [npc.age ? `${npc.age} anos` : '', npc.age_group ? AGE_GROUP_LABELS[npc.age_group] : '']
    .filter(Boolean)
    .join(' · ')
  const subtitle = [npc.trope, ageLine].filter((s) => s.trim()).join(' · ')
  const hasDie = ATTRIBUTE_ORDER.some((id) => npc.attributes[id] !== null)

  const iconBtn =
    'h-7 w-7 max-[70rem]:h-11 max-[70rem]:w-10 inline-flex items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]'

  const relationRows = canEdit
    ? characters
    : characters.filter((c) => {
        const r = relationOf(c.id)
        return r.text !== '' || r.hearts > 0
      })

  return (
    <div
      data-testid="gm-npc-item"
      data-id={npc.id}
      data-open={open}
      className="rounded-lg border border-[#17111F]/70 bg-[#FFFDF7] p-2.5 min-w-0"
    >
      <div
        className={`flex items-center gap-2 cursor-pointer ${canEdit ? 'max-[70rem]:flex-wrap' : ''}`}
        onClick={() => setOpen((v) => !v)}
      >
        <Avatar url={npc.portrait_url} name={npc.name} size="h-9 w-9 text-base" />
        <div
          className={`min-w-0 flex-1 ${canEdit ? 'max-[70rem]:order-3 max-[70rem]:basis-full' : ''}`}
          onClick={canEdit ? (e) => e.stopPropagation() : undefined}
        >
          {canEdit ? (
            <input
              type="text"
              aria-label="Nome do NPC"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={commitName}
              className={`${INK} w-full max-[70rem]:min-h-[44px] font-display text-lg uppercase tracking-wide leading-tight`}
            />
          ) : (
            <>
              <h4 className="m-0 font-display text-lg uppercase tracking-wide leading-tight break-words">
                {npc.name}
              </h4>
              {subtitle && (
                <p className="m-0 text-xs text-[#4A3B5C] leading-snug break-words">{subtitle}</p>
              )}
            </>
          )}
        </div>
        <div
          className={`flex items-center gap-0.5 shrink-0 ${canEdit ? 'max-[70rem]:ml-auto' : ''}`}
          onClick={(e) => e.stopPropagation()}
        >
          {!archived && (
            <>
              <ScenePinButton
                testId="gm-npc-pin"
                inScene={inScene}
                onPin={() => void pinToScene(campaignId, npcSceneDraft(npc), setSceneCards).catch(fail)}
                onUnpin={() =>
                  void unpinFromScene(campaignId, sceneCards, 'npc', npc.id, setSceneCards).catch(fail)
                }
                className={`${iconBtn} text-[#6B3FA0] hover:bg-[#F3EADB]`}
              />
              <button
                type="button"
                data-testid="gm-npc-edit"
                aria-pressed={editing}
                aria-label={editing ? `Concluir edição de ${npc.name}` : `Editar ${npc.name}`}
                title={editing ? 'Concluir' : 'Editar a ficha'}
                onClick={() => {
                  if (editing) {
                    setEditing(false)
                  } else {
                    setEditing(true)
                    setOpen(true)
                    setName(npc.name)
                  }
                }}
                className={`${iconBtn} ${
                  editing
                    ? 'border-2 border-[#17111F] bg-[#F2C230] text-[#17111F]'
                    : 'text-[#6B3FA0] hover:bg-[#F3EADB]'
                }`}
              >
                {editing ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Pencil className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <ConfirmDeleteButton label={`Excluir ${npc.name}`} onConfirm={onDelete} />
            </>
          )}
          <button
            type="button"
            data-testid="gm-npc-toggle"
            aria-expanded={open}
            aria-controls={bodyId}
            aria-label={open ? `Recolher ${npc.name}` : `Abrir ficha de ${npc.name}`}
            onClick={() => setOpen((v) => !v)}
            className={`${iconBtn} text-[#6B3FA0] hover:bg-[#F3EADB]`}
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {open && (
        <div id={bodyId} className="mt-2.5 pt-2.5 border-t border-dashed border-[#C7B9A1] flex flex-col gap-3">
          <div className="flex max-[70rem]:flex-col items-start max-[70rem]:items-stretch gap-3">
            <div className="shrink-0 w-24 max-[70rem]:self-start flex flex-col items-center">
              <div className="relative">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) setCropFile(file)
                  }}
                />
                <button
                  type="button"
                  data-testid="gm-npc-photo"
                  disabled={archived || uploading}
                  onClick={() => fileRef.current?.click()}
                  aria-label={`Trocar a foto de ${npc.name}`}
                  className="relative h-24 w-24 bg-[#FFFDF7] p-1 border-2 border-[#17111F] shadow-[2px_2px_0_#17111F] flex items-center justify-center overflow-hidden cursor-pointer disabled:cursor-default focus-visible:outline-3 focus-visible:outline-[#E5348B]"
                >
                  {npc.portrait_url ? (
                    <img
                      src={npc.portrait_url}
                      alt={`Foto de ${npc.name}`}
                      className="w-full h-full object-cover bg-[#26153F]"
                    />
                  ) : (
                    <span className="w-full h-full bg-[#EAE0CE] flex flex-col items-center justify-center gap-1 text-[#5E4E70]">
                      <Camera className="w-6 h-6 text-[#6B3FA0]" aria-hidden="true" />
                      <span className="text-[11px] font-bold">Colar foto</span>
                    </span>
                  )}
                  {uploading && (
                    <span className="absolute inset-0 bg-[#17111F]/60 flex items-center justify-center">
                      <Loader2 className="w-5 h-5 animate-spin text-[#F2C230]" aria-hidden="true" />
                    </span>
                  )}
                </button>
                {npc.portrait_url && (
                  <button
                    type="button"
                    data-testid="gm-npc-photo-copy"
                    aria-label={copyState === 'done' ? 'Foto copiada' : 'Copiar foto'}
                    title={copyState === 'done' ? 'Copiada' : 'Copiar foto'}
                    onClick={() => void copyPhoto()}
                    className="group absolute -top-1.5 -right-1.5 max-[70rem]:-top-4 max-[70rem]:-right-4 h-6 w-6 max-[70rem]:h-11 max-[70rem]:w-11 inline-flex items-center justify-center rounded-full bg-transparent border-0 p-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                  >
                    <span className="h-6 w-6 inline-flex items-center justify-center rounded-full border-2 border-[#17111F] bg-[#F2C230] group-hover:bg-[#F7CF52]">
                      {copyState === 'done' ? (
                        <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                    </span>
                  </button>
                )}
              </div>
              {npc.portrait_url && !archived && (
                <button
                  type="button"
                  onClick={() => void removePhoto()}
                  className="mt-1.5 max-[70rem]:mt-0.5 max-[70rem]:min-h-[44px] max-[70rem]:px-2 inline-flex items-center justify-center text-xs font-bold text-[#B8282E] hover:underline cursor-pointer"
                >
                  Remover foto
                </button>
              )}
            </div>

            <div className="min-w-0 flex-1 max-[70rem]:w-full flex flex-col gap-2">
              {canEdit ? (
                <>
                  {/* Tropo e idade lado a lado; a Lista fica na linha do rótulo. */}
                  <div className="flex items-end gap-2.5 min-w-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 min-h-[22px]">
                        <span className={LABEL}>Tropo</span>
                        <button
                          type="button"
                          data-testid="gm-npc-trope-menu"
                          aria-haspopup="dialog"
                          disabled={!presets}
                          onClick={() => setTropeMenu(true)}
                          title="Escolher da lista"
                          className="relative h-[22px] px-2.5 rounded-full border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] text-[11px] font-bold uppercase tracking-wide text-[#17111F] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#E5348B] max-[70rem]:after:absolute max-[70rem]:after:-inset-3"
                        >
                          Lista
                        </button>
                      </div>
                      <input
                        type="text"
                        maxLength={80}
                        value={trope}
                        onChange={(e) => setTrope(e.target.value)}
                        onBlur={commitTrope}
                        placeholder="Escreva o tropo"
                        aria-label="Tropo"
                        className={`${INK} w-full h-[30px] max-[70rem]:h-11 text-[15px] max-[70rem]:text-[16px] font-bold`}
                      />
                    </div>
                    <div className="shrink-0">
                      <span className={`${LABEL} flex items-center min-h-[22px]`}>Idade</span>
                      <div
                        data-testid="gm-npc-age"
                        className="h-[30px] max-[70rem]:h-auto max-[70rem]:p-0.5 shrink-0 inline-flex items-center gap-0.5 rounded-md border-2 border-[#17111F] bg-[#FAF5EC] px-0.5 focus-within:border-[#6B3FA0]"
                      >
                        <button
                          type="button"
                          data-testid="gm-npc-age-minus"
                          aria-label="Diminuir idade"
                          disabled={ageNumber <= 0}
                          onClick={() => stepAge(-1)}
                          className={AGE_STEP}
                        >
                          <Minus className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={3}
                          value={age}
                          onChange={(e) => setAge(e.target.value.replace(/\D/g, ''))}
                          onBlur={commitAge}
                          placeholder="0"
                          aria-label="Idade"
                          className="w-9 max-[70rem]:w-11 min-w-0 bg-transparent border-0 p-0 text-center text-[15px] max-[70rem]:text-[16px] font-bold text-[#17111F] placeholder:text-[#6E5D80] focus:outline-none"
                        />
                        <button
                          type="button"
                          data-testid="gm-npc-age-plus"
                          aria-label="Aumentar idade"
                          disabled={ageNumber >= MAX_AGE}
                          onClick={() => stepAge(1)}
                          className={AGE_STEP}
                        >
                          <Plus className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                  {shownGroup && (
                    <p
                      data-testid="gm-npc-age-bonus"
                      className="m-0 min-w-0 text-xs font-bold text-[#0F4D46] leading-snug"
                    >
                      {AGE_GROUP_LABELS[shownGroup.id]}{shownBonus ? ` · ${shownBonus}` : ''}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <div className="min-w-0">
                    <span className={LABEL}>Tropo</span>
                    <p className="m-0 text-[15px] font-bold leading-snug break-words">
                      {npc.trope || <span className="font-normal text-[#6E5D80]">Sem tropo</span>}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <span className={LABEL}>Idade</span>
                    <p className="m-0 text-[15px] font-bold leading-snug">
                      {ageLine || <span className="font-normal text-[#6E5D80]">Sem idade</span>}
                    </p>
                    {group && (
                      <p
                        data-testid="gm-npc-age-bonus"
                        className="m-0 mt-1 text-xs font-bold text-[#0F4D46] leading-snug"
                      >
                        {AGE_GROUP_LABELS[group.id]}{bonusText ? ` · ${bonusText}` : ''}
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {copyState === 'fail' && (
            <p role="alert" className="m-0 text-xs font-medium text-[#B8282E]">
              Não deu para copiar. Clique com o botão direito na foto e escolha Copiar imagem.
            </p>
          )}

          {canEdit && (
            <GmNpcCategoryPicker
              idPrefix={`gm-npc-cat-${npc.id}`}
              categories={categories}
              value={npc.category}
              onChange={pickCategory}
            />
          )}

          <div>
            <ul data-testid="gm-npc-dice" className="m-0 p-0 list-none grid grid-cols-6 gap-1">
              {ATTRIBUTE_ORDER.map((id) => {
                const die = npc.attributes[id]
                const disabled = !canEdit && die === null
                return (
                  <li key={id} className="min-w-0">
                    <button
                      type="button"
                      disabled={disabled}
                      title={disabled ? 'Defina o dado na edição (lápis)' : ATTRIBUTE_LABELS[id]}
                      aria-label={
                        canEdit
                          ? `Escolher dado de ${ATTRIBUTE_LABELS[id]}`
                          : `Rolar ${ATTRIBUTE_LABELS[id]}${die ? ` (${die})` : ''}`
                      }
                      onClick={() => (canEdit ? setPicker(id) : rollAttribute(id))}
                      className="w-full flex flex-col items-center gap-0.5 rounded-md hover:bg-[#F3EADB] px-0.5 py-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                    >
                      <span
                        className="text-[10px] font-bold uppercase tracking-wide text-[#5E4E70]"
                        aria-hidden="true"
                      >
                        {ATTRIBUTE_SHORT[id]}
                      </span>
                      <span className={`block ${canEdit ? 'kob-die-jiggle' : ''}`}>
                        <PolyhedralDie die={die} className="w-8 h-8" />
                      </span>
                      <span aria-hidden="true" className="text-xs font-bold leading-none text-[#17111F]">
                        {formatBonus(bonusOf(id))}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            {!canEdit && !hasDie && (
              <p className="m-0 mt-1 text-xs text-[#6E5D80]">
                Defina os dados no lápis ou pela Lista de tropos.
              </p>
            )}

            {result && (
              <p
                data-testid="gm-npc-roll-result"
                aria-live="polite"
                className="mt-2 mb-0 flex items-baseline justify-between gap-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230]/30 px-2.5 py-1.5 text-sm"
              >
                <span className="min-w-0 break-words">
                  <span className="font-display uppercase tracking-wide">{ATTRIBUTE_LABELS[result.attr]}</span>{' '}
                  <span className="text-xs font-semibold text-[#4A3B5C]">
                    {result.die}
                    {result.faces.length > 1 || result.bonus !== 0
                      ? ` · ${formatBreakdown(result.faces, result.bonus)}`
                      : ''}
                  </span>
                </span>
                <span className="shrink-0 font-display text-2xl leading-none tabular-nums text-[#6B3FA0]">
                  {result.faces.reduce((a, b) => a + b, 0) + result.bonus}
                </span>
              </p>
            )}
          </div>

          <div data-testid="gm-npc-relations">
            <button
              type="button"
              aria-expanded={relationsOpen}
              aria-controls={relationsId}
              onClick={() => setRelationsOpen((v) => !v)}
              className="max-[70rem]:min-h-[44px] inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wide text-[#5E4E70] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] rounded"
            >
              Relações
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${relationsOpen ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
            {relationsOpen && (
              <div id={relationsId} className="mt-1.5">
                {characters.length === 0 ? (
                  <p className="m-0 text-sm text-[#4A3B5C]">Nenhum personagem na mesa ainda.</p>
                ) : relationRows.length === 0 ? (
                  <p className="m-0 text-sm text-[#4A3B5C]">Nenhuma relação anotada.</p>
                ) : (
                  <ul className="m-0 p-0 list-none flex flex-col gap-2">
                    {relationRows.map((c) => {
                      const rel = relationOf(c.id)
                      const next = rel.icon === 'heart' ? 'skull' : 'heart'
                      const marks = (
                        <div
                          data-testid="gm-npc-relation-hearts"
                          data-hearts={rel.hearts}
                          role="group"
                          aria-label={`${rel.icon === 'skull' ? 'Ódio' : 'Afeto'}: ${rel.hearts} de 3`}
                          className="flex items-center shrink-0"
                        >
                          {[1, 2, 3].map((slot) => {
                            const filled = slot <= rel.hearts
                            const glyph = (
                              <span className="block h-5 w-5">
                                {rel.icon === 'skull' ? <ArcadeSkull filled={filled} /> : <ArcadeHeart filled={filled} />}
                              </span>
                            )
                            return canEdit ? (
                                <button
                                key={slot}
                                type="button"
                                data-testid={`gm-npc-relation-heart-${slot}`}
                                aria-pressed={filled}
                                aria-label={`${slot} de 3 ${rel.icon === 'skull' ? 'caveiras' : 'corações'}`}
                                onClick={() => saveRelation({ ...rel, hearts: nextFill(rel.hearts, slot) })}
                                className="h-7 w-7 max-[70rem]:h-11 max-[70rem]:w-10 inline-flex items-center justify-center rounded-md p-0 bg-transparent border-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                              >
                                {glyph}
                              </button>
                            ) : (
                              <span key={slot} className="h-6 w-6 inline-flex items-center justify-center">
                                {glyph}
                              </span>
                            )
                          })}
                        </div>
                      )
                      const swapIcon = <RefreshCw className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
                      return (
                        <li key={c.id} className="min-w-0">
                          <div className="flex max-[70rem]:flex-wrap items-center gap-2 max-[70rem]:gap-y-1 min-w-0">
                            <Avatar url={c.portrait_url} name={c.name} size="h-7 w-7 text-xs" />
                            <span
                              className="flex-1 min-w-0 max-[70rem]:min-w-[6.5rem] text-sm font-bold truncate max-[70rem]:whitespace-normal max-[70rem]:overflow-visible max-[70rem]:break-words"
                              title={c.name}
                            >
                              {c.name || 'Sem nome'}
                            </span>
                            <div className="flex items-center gap-2 shrink-0 max-[70rem]:ml-auto">
                              {marks}
                              {canEdit && (
                                <button
                                  type="button"
                                  data-testid="gm-npc-relation-icon"
                                  aria-label={next === 'skull' ? 'Trocar para caveira' : 'Trocar para coração'}
                                  title={next === 'skull' ? 'Trocar para caveira' : 'Trocar para coração'}
                                  onClick={() => saveRelation({ ...rel, icon: next })}
                                  className="h-[30px] w-[30px] max-[70rem]:h-11 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center rounded-md border-2 border-[#17111F] bg-[#FFFDF7] shadow-[2px_2px_0_#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                                >
                                  {swapIcon}
                                </button>
                              )}
                            </div>
                          </div>
                          {canEdit ? (
                            <input
                              type="text"
                              maxLength={500}
                              aria-label={`Relação com ${c.name || 'personagem'}`}
                              placeholder="Como é a relação dos dois?"
                              value={drafts[c.id] ?? rel.text}
                              onChange={(e) => setDrafts((prev) => ({ ...prev, [c.id]: e.target.value }))}
                              onBlur={() => commitRelationText(c.id)}
                              className={`${INK} mt-1 w-full max-[70rem]:min-h-[44px] text-sm max-[70rem]:text-[16px]`}
                            />
                          ) : (
                            rel.text && (
                              <p className="m-0 mt-0.5 pl-9 text-sm leading-snug break-words">{rel.text}</p>
                            )
                          )}
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>

          {(canEdit || npc.note) && (
            <div>
              <span className={LABEL}>Anotação</span>
              {canEdit ? (
                <textarea
                  rows={2}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  onBlur={commitNote}
                  aria-label="Anotação"
                  className={`${INK} w-full text-sm max-[70rem]:text-[16px] leading-snug resize-y`}
                />
              ) : (
                <p className="m-0 text-sm leading-snug break-words">{npc.note}</p>
              )}
            </div>
          )}
        </div>
      )}

      {picker &&
        createPortal(
          <DiePickerPopover
            attributeId={picker}
            attributes={toSheetAttributes(npc.attributes)}
            onSelect={(die) => pickDie(picker, die)}
            onClose={() => setPicker(null)}
          />,
          document.body,
        )}
      {tropeMenu &&
        presets &&
        createPortal(
          <GmNpcTropeMenu
            archetypes={presets.archetypes}
            willReplace={hasDie}
            onPick={pickTrope}
            onClose={() => setTropeMenu(false)}
          />,
          document.body,
        )}
      {cropFile &&
        createPortal(
          <PortraitCropDialog file={cropFile} onCancel={() => setCropFile(null)} onConfirm={upload} />,
          document.body,
        )}
    </div>
  )
}
