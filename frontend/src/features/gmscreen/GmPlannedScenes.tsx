import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { Check, Clapperboard, Pencil, Play, Plus, Square } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import type { CampaignNpc, PlannedScene, SceneState } from '../../types/campaign'
import { ConfirmDeleteButton } from './GmHooksTable'
import { GmExpandButton } from './GmExpandButton'
import { GmSceneTitle } from './GmSceneTitle'
import { EXPANDED_LIST, formatElapsed } from './sceneSupport'
import { GmPlannedSceneDialog } from './GmPlannedSceneDialog'

interface GmPlannedScenesProps {
  campaignId: number
  archived: boolean
  scenes: PlannedScene[]
  setScenes: Dispatch<SetStateAction<PlannedScene[]>>
  /** Estado inteiro depois de tocar, parar ou excluir: atualiza relógio, quadro e lista. */
  onState: (state: SceneState) => void
  onAuthError: (err: unknown) => boolean
  onNpcCreated: (npc: CampaignNpc) => void
  expanded: boolean
  onToggleExpand: () => void
}

const ICON_BTN =
  'h-8 w-8 max-[70rem]:h-11 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center rounded-lg cursor-pointer text-[#6B3FA0] hover:bg-[#F3EADB] focus-visible:outline-2 focus-visible:outline-[#E5348B]'

/** Cartão "Cenas planejadas": lista com tocar, parar, feita, editar e excluir. */
export function GmPlannedScenes({ campaignId, archived, scenes, setScenes, onState, onAuthError, onNpcCreated, expanded, onToggleExpand }: GmPlannedScenesProps) {
  const [dialog, setDialog] = useState<{ scene?: PlannedScene } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Um só intervalo, ligado só enquanto há cena tocando.
  const [now, setNow] = useState(() => Date.now())
  const anyPlaying = scenes.some((s) => s.playing && s.started_at)
  useEffect(() => {
    if (!anyPlaying) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [anyPlaying])

  const fail = (err: unknown) => {
    if (onAuthError(err)) return
    setError(err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.')
  }

  const run = async (action: () => Promise<SceneState>) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      onState(await action())
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  const toggleDone = async (scene: PlannedScene) => {
    setError(null)
    const done = !scene.done
    setScenes((prev) => prev.map((s) => (s.id === scene.id ? { ...s, done } : s)))
    try {
      const out = await api.campaigns.updatePlannedScene(campaignId, scene.id, { done })
      setScenes((prev) => prev.map((s) => (s.id === out.id ? out : s)))
    } catch (err) {
      setScenes((prev) => prev.map((s) => (s.id === scene.id ? { ...s, done: scene.done } : s)))
      fail(err)
    }
  }

  // Expandido, o texto da cena aparece inteiro e maior.
  const detail = expanded ? 'mt-1 text-sm whitespace-pre-line' : 'text-xs line-clamp-2'

  const saved = (scene: PlannedScene) =>
    setScenes((prev) =>
      prev.some((s) => s.id === scene.id) ? prev.map((s) => (s.id === scene.id ? scene : s)) : [...prev, scene],
    )

  return (
    <section
      data-testid="gm-plan"
      aria-labelledby="gm-plan-h"
      className="kob-paper-sheet rounded-xl p-4 text-[#17111F] min-w-0 min-[70rem]:h-full min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:min-h-0"
    >
      <div className="flex items-center justify-between gap-2 shrink-0">
        <GmSceneTitle id="gm-plan-h" icon={<Clapperboard aria-hidden="true" />} seal="text-[#B51766]">
          Cenas planejadas
        </GmSceneTitle>
        <div className="flex items-center gap-2 shrink-0">
        {!archived && (
          <button
            type="button"
            data-testid="gm-plan-add"
            onClick={() => setDialog({})}
            className="min-h-[36px] max-[70rem]:min-h-[44px] inline-flex items-center gap-1.5 px-3 max-[70rem]:px-3.5 text-sm font-bold whitespace-nowrap rounded-lg border-2 border-[#17111F] bg-[#3FB5A8] hover:bg-[#2F9E91] shadow-[2px_2px_0_#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Nova cena
          </button>
        )}
        <GmExpandButton label="Cenas planejadas" expanded={expanded} onToggle={onToggleExpand} className="" />
        </div>
      </div>

      {error && (
        <p role="alert" className="m-0 mt-2 text-xs font-medium text-[#B8282E]">
          {error}
        </p>
      )}

      {scenes.length === 0 ? (
        <p className="m-0 mt-3 font-brush text-xl leading-tight text-[#5E4E70]">Nenhuma cena planejada.</p>
      ) : (
        <ul className={`m-0 mt-3 list-none flex flex-col gap-2 min-[70rem]:flex-1 min-[70rem]:min-h-0 min-[70rem]:overflow-y-auto max-[70rem]:min-[44rem]:max-h-80 max-[70rem]:min-[44rem]:overflow-y-auto pr-2 pb-1 pt-0 ${expanded ? EXPANDED_LIST : ''}`}>
          {scenes.map((scene) => {
            const meta = [scene.time, scene.description].filter(Boolean).join(' · ')
            const clues = scene.clues.map((c) => c.title || c.text || 'Foto').join(' · ')
            return (
              <li
                key={scene.id}
                data-testid="gm-plan-row"
                data-id={scene.id}
                data-playing={scene.playing ? 'true' : 'false'}
                data-done={scene.done ? 'true' : 'false'}
                className={`flex items-start gap-2 rounded-lg border border-[#17111F]/70 border-l-[6px] p-2.5 min-w-0 ${
                  scene.playing ? 'bg-[#FFF3BF] border-l-[#E5348B]' : 'bg-[#FFFDF7] border-l-[#6B3FA0]'
                }`}
              >
                {!archived && (
                  <button
                    type="button"
                    data-testid="gm-plan-play"
                    disabled={busy}
                    aria-label={scene.playing ? 'Parar cena' : 'Tocar cena'}
                    title={scene.playing ? 'Parar cena' : 'Tocar cena'}
                    onClick={() =>
                      void run(() =>
                        scene.playing
                          ? api.campaigns.stopPlannedScene(campaignId, scene.id)
                          : api.campaigns.playPlannedScene(campaignId, scene.id),
                      )
                    }
                    className={`h-9 w-9 max-[70rem]:h-11 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center rounded-lg border-2 border-[#17111F] cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
                      scene.playing ? 'bg-[#E5348B] text-[#FFFDF7]' : 'bg-[#3FB5A8] text-[#17111F]'
                    }`}
                  >
                    {scene.playing ? (
                      <Square className="w-4 h-4" fill="currentColor" aria-hidden="true" />
                    ) : (
                      <Play className="w-4 h-4" fill="currentColor" aria-hidden="true" />
                    )}
                  </button>
                )}
                <div className={`flex-1 min-w-0 ${scene.done ? 'opacity-60' : ''}`}>
                  <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className={`text-[15px] font-bold leading-snug break-words ${scene.done ? 'line-through' : ''}`}>
                      {scene.title}
                    </span>
                    {scene.playing && (
                      <span className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide bg-[#E5348B] text-[#FFFDF7]">
                        <span className="kob-scene-pulse" aria-hidden="true" />
                        Em cena
                      </span>
                    )}
                    {scene.playing && scene.started_at && (
                      <span data-testid="gm-plan-timer" className="kob-scene-visor text-xs">
                        {formatElapsed(now - new Date(scene.started_at).getTime())}
                      </span>
                    )}
                  </p>
                  {meta && <p className={`m-0 text-[#4A3B5C] leading-snug break-words ${detail}`}>{meta}</p>}
                  {clues && <p className={`m-0 text-[#4A3B5C] leading-snug break-words ${detail}`}>{clues}</p>}
                </div>
                {!archived && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      data-testid="gm-plan-done"
                      aria-pressed={scene.done}
                      aria-label={scene.done ? 'Desmarcar como feita' : 'Marcar como feita'}
                      title={scene.done ? 'Desmarcar como feita' : 'Marcar como feita'}
                      onClick={() => void toggleDone(scene)}
                      className={`${ICON_BTN} ${scene.done ? '!text-[#0F4D46] bg-[#E6F4F1]' : ''}`}
                    >
                      <Check className="w-4 h-4" strokeWidth={scene.done ? 3 : 2} aria-hidden="true" />
                    </button>
                    {!scene.playing && (
                      <button
                        type="button"
                        data-testid="gm-plan-edit"
                        aria-label="Editar cena"
                        title="Editar cena"
                        onClick={() => setDialog({ scene })}
                        className={ICON_BTN}
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                    <ConfirmDeleteButton
                      label="Excluir cena"
                      disabled={busy}
                      onConfirm={() => void run(() => api.campaigns.deletePlannedScene(campaignId, scene.id))}
                    />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {dialog && !archived && (
        <GmPlannedSceneDialog
          campaignId={campaignId}
          scene={dialog.scene}
          onClose={() => setDialog(null)}
          onSaved={saved}
          onAuthError={onAuthError}
          onNpcCreated={onNpcCreated}
        />
      )}
    </section>
  )
}
