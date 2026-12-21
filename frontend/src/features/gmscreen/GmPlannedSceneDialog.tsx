import { useRef, useState, type ReactNode } from 'react'
import { Dices, ImagePlus, Loader2, Plus, StickyNote, Users, X } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import type { CampaignNpc, PlannedScene, PlannedSceneClue, PlannedSceneNpc } from '../../types/campaign'
import { MenuDialog } from '../sheet/components/MenuDialog'
import { GmNpcPicker } from './GmNpcPicker'
import { GmTimeField } from './GmTimeField'
import { BTN_ACTION, BTN_SQUARE, FIELD_BESIDE, completeTime, fileTitle, isValidTime, legacyTime, rollSceneName } from './sceneSupport'

const MAX_ITEMS = 20
const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp'

const FIELD = FIELD_BESIDE
const LABEL = 'text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]'
const BTN = BTN_ACTION
const X_BTN =
  'h-8 w-8 max-[70rem]:h-11 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center rounded-lg text-[#8E2A2A] hover:bg-[#FBE3E1] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]'

interface GmPlannedSceneDialogProps {
  campaignId: number
  /** Presente na edição. */
  scene?: PlannedScene
  onClose: () => void
  onSaved: (scene: PlannedScene) => void
  onAuthError: (err: unknown) => boolean
  /** Avisa a guia de NPCs que um NPC novo foi criado aqui. */
  onNpcCreated: (npc: CampaignNpc) => void
}

function SectionLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="text-[#6B3FA0]" aria-hidden="true">
        {icon}
      </span>
      <span className={LABEL}>{children}</span>
    </span>
  )
}

/** Janela de criação e edição de uma cena planejada. */
export function GmPlannedSceneDialog({
  campaignId,
  scene,
  onClose,
  onSaved,
  onAuthError,
  onNpcCreated,
}: GmPlannedSceneDialogProps) {
  const [title, setTitle] = useState(scene?.title ?? '')
  const [time, setTime] = useState(legacyTime(scene?.time ?? ''))
  const [timeError, setTimeError] = useState(false)
  const [description, setDescription] = useState(scene?.description ?? '')
  const [npcs, setNpcs] = useState<PlannedSceneNpc[]>(scene?.npcs ?? [])
  const [clues, setClues] = useState<PlannedSceneClue[]>(scene?.clues ?? [])
  const [npcName, setNpcName] = useState('')
  const [clueText, setClueText] = useState('')
  const [listOpen, setListOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const fail = (err: unknown) => {
    if (onAuthError(err)) return
    setError(err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.')
  }

  const addNpc = () => {
    const name = npcName.trim()
    if (!name || npcs.length >= MAX_ITEMS) return
    setNpcs((prev) => [...prev, { name: name.slice(0, 80), npc_id: null }])
    setNpcName('')
  }

  const addClue = () => {
    const text = clueText.trim()
    if (!text || clues.length >= MAX_ITEMS) return
    setClues((prev) => [...prev, { title: text.slice(0, 80), text: '', image_id: null, image_url: null }])
    setClueText('')
  }

  // A foto é enviada na hora; o que estiver no campo vira a legenda.
  const addPhoto = async (file: File) => {
    if (clues.length >= MAX_ITEMS) return
    setUploading(true)
    setError(null)
    try {
      const img = await api.campaigns.uploadImage(campaignId, file, file.name)
      setClues((prev) => [
        ...prev,
        { title: clueText.trim().slice(0, 80) || fileTitle(file), text: '', image_id: img.id, image_url: img.url },
      ])
      setClueText('')
    } catch (err) {
      fail(err)
    } finally {
      setUploading(false)
    }
  }

  const toggleListNpc = (npc: CampaignNpc) =>
    setNpcs((prev) =>
      prev.some((n) => n.npc_id === npc.id)
        ? prev.filter((n) => n.npc_id !== npc.id)
        : prev.length >= MAX_ITEMS
          ? prev
          : [...prev, { name: npc.name.slice(0, 80), npc_id: npc.id }],
    )

  const updateClue = (index: number, change: Partial<PlannedSceneClue>) =>
    setClues((prev) => prev.map((c, j) => (j === index ? { ...c, ...change } : c)))

  const save = async () => {
    const clean = title.trim()
    if (!clean || saving) return
    const doneTime = completeTime(time)
    if (!isValidTime(doneTime)) {
      setTime(doneTime)
      setTimeError(true)
      return
    }
    setSaving(true)
    setError(null)
    // O que ficou escrito nos campos sem clicar em "Adicionar" entra junto, para não se perder.
    const pendingNpc = npcName.trim().slice(0, 80)
    const pendingClue = clueText.trim().slice(0, 80)
    const allClues =
      pendingClue && clues.length < MAX_ITEMS
        ? [...clues, { title: pendingClue, text: '', image_id: null, image_url: null }]
        : clues
    const body = {
      title: clean,
      time: doneTime,
      description: description.trim(),
      npcs: pendingNpc && npcs.length < MAX_ITEMS ? [...npcs, { name: pendingNpc, npc_id: null }] : npcs,
      clues: allClues
        .filter((c) => c.title.trim() || c.text.trim() || c.image_id !== null)
        .map((c) => ({ title: c.title.trim(), text: c.text.trim(), image_id: c.image_id })),
    }
    try {
      const out = scene
        ? await api.campaigns.updatePlannedScene(campaignId, scene.id, body)
        : await api.campaigns.addPlannedScene(campaignId, body)
      onSaved(out)
      onClose()
    } catch (err) {
      fail(err)
      setSaving(false)
    }
  }

  const footer = (
    <div className="flex flex-col gap-2">
      {error && (
        <p role="alert" className="m-0 text-xs font-medium text-[#B8282E]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className={`${BTN} bg-[#FFFDF7] hover:bg-[#F3EADB] text-[#17111F]`}>
          Cancelar
        </button>
        <button
          type="button"
          data-testid="gm-plan-save"
          disabled={!title.trim() || saving}
          onClick={() => void save()}
          className={`${BTN} bg-[#3FB5A8] hover:bg-[#2F9E91] text-[#17111F] shadow-[2px_2px_0_#17111F]`}
        >
          Salvar cena
        </button>
      </div>
    </div>
  )

  return (
    <MenuDialog
      kicker="Cenas planejadas"
      title={scene ? 'Editar cena' : 'Nova cena'}
      testId="gm-plan-dialog"
      onClose={onClose}
      widthClass="max-w-2xl"
      footer={footer}
    >
      <div className="p-4 flex flex-col gap-4">
        <div className="flex flex-col gap-2 min-[44rem]:flex-row min-[44rem]:items-start">
          <label className="block min-w-0 min-[44rem]:flex-1">
            <span className={LABEL}>Nome da cena</span>
            <input
              type="text"
              data-testid="gm-plan-title"
              data-autofocus
              maxLength={80}
              value={title}
              placeholder="Baile da Escola"
              onChange={(e) => setTitle(e.target.value)}
              className={FIELD}
            />
          </label>
          <label className="block min-w-0 min-[44rem]:w-36 min-[44rem]:shrink-0">
            <span className={LABEL}>Horário</span>
            <GmTimeField
              testId="gm-plan-time"
              value={time}
              onChange={(v) => {
                setTime(v)
                setTimeError(false)
              }}
              onComplete={(v) => setTimeError(!isValidTime(v))}
              className={FIELD}
            />
            {timeError && <span className="block text-xs font-medium text-[#B8282E]">Use o formato 00:00.</span>}
          </label>
        </div>

        <label className="block min-w-0">
          <span className={LABEL}>Descrição</span>
          <textarea
            data-testid="gm-plan-description"
            rows={2}
            maxLength={500}
            value={description}
            placeholder="O que acontece nesta cena"
            onChange={(e) => setDescription(e.target.value)}
            className={`${FIELD} py-1.5 leading-snug resize-y`}
          />
        </label>

        <div className="border-t-2 border-dashed border-[#17111F]/30 pt-3">
          <SectionLabel icon={<Users className="w-4 h-4" />}>NPCs</SectionLabel>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <input
              type="text"
              data-testid="gm-plan-npc-name"
              maxLength={80}
              value={npcName}
              aria-label="Nome do NPC"
              placeholder="Nome do NPC"
              onChange={(e) => setNpcName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addNpc()
                }
              }}
              className={`${FIELD} flex-1 min-w-[10rem]`}
            />
            <button
              type="button"
              data-testid="gm-plan-npc-random"
              aria-label="Sortear nome"
              title="Sortear nome"
              onClick={() => setNpcName(rollSceneName())}
              className={`${BTN_SQUARE} bg-[#F2C230] hover:bg-[#F7CF52] text-[#17111F]`}
            >
              <Dices className="w-5 h-5" strokeWidth={2.5} aria-hidden="true" />
            </button>
            <button
              type="button"
              data-testid="gm-plan-npc-add"
              disabled={!npcName.trim() || npcs.length >= MAX_ITEMS}
              onClick={addNpc}
              className={`${BTN} bg-[#3FB5A8] hover:bg-[#2F9E91] text-[#17111F] shadow-[2px_2px_0_#17111F]`}
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Adicionar
            </button>
            <button
              type="button"
              data-testid="gm-plan-npc-list"
              aria-expanded={listOpen}
              onClick={() => setListOpen((v) => !v)}
              className={`${BTN} bg-[#FFFDF7] hover:bg-[#F3EADB] text-[#17111F] shadow-[2px_2px_0_#17111F]`}
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              NPC da lista
            </button>
          </div>

          {listOpen && (
            <div className="mt-2 rounded-lg border-2 border-[#17111F] bg-[#F3EADB] p-2.5">
              <GmNpcPicker
                campaignId={campaignId}
                onAuthError={onAuthError}
                isPicked={(npc) => npcs.some((n) => n.npc_id === npc.id)}
                full={npcs.length >= MAX_ITEMS}
                onPick={toggleListNpc}
                onCreated={(npc) => {
                  onNpcCreated(npc)
                  toggleListNpc(npc)
                }}
              />
            </div>
          )}

          {npcs.length > 0 && (
            <ul className="m-0 mt-2 p-0 list-none flex flex-wrap gap-1.5">
              {npcs.map((n, i) => (
                <li
                  key={`${n.npc_id ?? 'x'}-${n.name}-${i}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] pl-1.5 text-sm font-bold shadow-[2px_2px_0_#17111F]"
                >
                  <span
                    aria-hidden="true"
                    className="h-6 w-6 shrink-0 rounded-full border-2 border-[#17111F] bg-[#EAE0CE] text-[#6B3FA0] inline-flex items-center justify-center font-display text-sm uppercase leading-none"
                  >
                    {n.name.trim().charAt(0)}
                  </span>
                  <span className="break-words min-w-0">{n.name}</span>
                  {n.npc_id !== null && <Users className="w-3 h-3 text-[#6B3FA0]" aria-hidden="true" />}
                  <button
                    type="button"
                    aria-label="Tirar NPC"
                    title="Tirar NPC"
                    onClick={() => setNpcs((prev) => prev.filter((_, j) => j !== i))}
                    className={X_BTN}
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="border-t-2 border-dashed border-[#17111F]/30 pt-3">
          <SectionLabel icon={<StickyNote className="w-4 h-4" />}>Pistas</SectionLabel>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <input
              type="text"
              data-testid="gm-plan-clue-text"
              maxLength={80}
              value={clueText}
              aria-label="Nome da pista"
              placeholder="Nome da pista"
              onChange={(e) => setClueText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addClue()
                }
              }}
              className={`${FIELD} flex-1 min-w-[10rem]`}
            />
            <button
              type="button"
              data-testid="gm-plan-clue-add"
              disabled={!clueText.trim() || clues.length >= MAX_ITEMS}
              onClick={addClue}
              className={`${BTN} bg-[#3FB5A8] hover:bg-[#2F9E91] text-[#17111F] shadow-[2px_2px_0_#17111F]`}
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
                if (file) void addPhoto(file)
              }}
            />
            <button
              type="button"
              data-testid="gm-plan-clue-photo"
              disabled={uploading || clues.length >= MAX_ITEMS}
              onClick={() => fileRef.current?.click()}
              className={`${BTN} bg-[#FFFDF7] hover:bg-[#F3EADB] text-[#17111F] shadow-[2px_2px_0_#17111F]`}
            >
              {uploading ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <ImagePlus className="w-4 h-4" aria-hidden="true" />
              )}
              Foto
            </button>
          </div>
          {clues.length > 0 && (
            <ul className="m-0 mt-2 p-0 list-none grid grid-cols-1 min-[44rem]:grid-cols-2 gap-2">
              {clues.map((c, i) => (
                <li
                  key={i}
                  className="flex items-start gap-1.5 rounded-md border-2 border-[#17111F] bg-[#FFF3BF] p-1.5 text-sm"
                >
                  {c.image_url && (
                    <img
                      src={c.image_url}
                      alt=""
                      className="h-14 w-14 shrink-0 border-2 border-[#FFFDF7] bg-[#FFFDF7] object-cover shadow-[1px_1px_0_#17111F]"
                    />
                  )}
                  <span className="flex-1 min-w-0 flex flex-col gap-1">
                    <input
                      type="text"
                      maxLength={80}
                      value={c.title}
                      aria-label="Nome da pista"
                      placeholder="Nome da pista"
                      onChange={(e) => updateClue(i, { title: e.target.value })}
                      className={FIELD}
                    />
                    <textarea
                      rows={2}
                      maxLength={1000}
                      value={c.text}
                      aria-label="Descrição da pista"
                      placeholder="Descrição (opcional)"
                      onChange={(e) => updateClue(i, { text: e.target.value })}
                      className={`${FIELD} py-1.5 leading-snug resize-y`}
                    />
                  </span>
                  <button
                    type="button"
                    aria-label="Tirar pista"
                    title="Tirar pista"
                    onClick={() => setClues((prev) => prev.filter((_, j) => j !== i))}
                    className={X_BTN}
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </MenuDialog>
  )
}
