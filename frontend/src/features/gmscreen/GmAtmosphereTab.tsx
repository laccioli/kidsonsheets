import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { GmPileTabs } from './GmPileTabs'
import { useCardStack } from './useCardStack'
import { api, ApiError } from '../../lib/api'
import type {
  AtmosphereClock,
  CampaignNpc,
  CampaignAtmosphere,
  PlannedScene,
  SceneCard,
  SceneState,
  Threat,
} from '../../types/campaign'
import { GmSceneClues, GmSceneNpcs } from './GmSceneBoard'
import { GmSecretNotes } from './GmSecretNotes'
import { GmSessionClock } from './GmSessionClock'
import { GmPlannedScenes } from './GmPlannedScenes'

interface GmAtmosphereTabProps {
  campaignId: number
  archived: boolean
  /** Trata erro de sessão (401); devolve verdadeiro se já tratou. */
  onAuthError: (err: unknown) => boolean
  /** Cartões da cena: a lista mora na página, porque a guia de NPCs também a usa. */
  sceneCards: SceneCard[]
  setSceneCards: Dispatch<SetStateAction<SceneCard[]>>
  /** As ameaças moram na página e aparecem na guia de NPCs; esta guia só entrega o que carregou. */
  setThreats: Dispatch<SetStateAction<Threat[]>>
  /** Avisa a guia de NPCs de um NPC criado aqui, sem recarregar nada. */
  onNpcCreated: (npc: CampaignNpc) => void
}

/** Guia "Cenas" do escudo: relógio, cenas planejadas, pistas, NPCs da cena e notas secretas. */
export function GmAtmosphereTab({
  campaignId,
  archived,
  onAuthError,
  sceneCards: cards,
  setSceneCards: setCards,
  setThreats,
  onNpcCreated,
}: GmAtmosphereTabProps) {
  const [data, setData] = useState<CampaignAtmosphere | null>(null)
  const [clock, setClock] = useState<AtmosphereClock | null>(null)
  const [clockKey, setClockKey] = useState(0)
  const [scenes, setScenes] = useState<PlannedScene[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  // Um cartão expandido por coluna; o relógio continua à vista.
  const left = useCardStack(`kob:gm-scenes-left:${campaignId}`, ['plan', 'notes'])
  const right = useCardStack(`kob:gm-scenes-right:${campaignId}`, ['clues', 'npcs'])

  useEffect(() => {
    let cancelled = false
    api.campaigns
      .atmosphere(campaignId)
      .then((out) => {
        if (cancelled) return
        setData(out)
        setCards(out.cards)
        setThreats(out.threats)
        setClock(out.clock)
        setScenes(out.scenes ?? [])
        setLoadError(null)
      })
      .catch((err) => {
        if (cancelled || onAuthError(err)) return
        setLoadError(err instanceof ApiError ? err.message : 'Não foi possível carregar as cenas.')
      })
    return () => {
      cancelled = true
    }
  }, [campaignId, onAuthError, reload, setCards, setThreats])

  const retry = useCallback(() => {
    setLoadError(null)
    setReload((n) => n + 1)
  }, [])

  // Tocar, parar ou excluir uma cena muda relógio, quadro e lista.
  const applyState = (state: SceneState) => {
    // Só refaz o relógio se a marcação mudou, para não fechar uma edição à toa.
    const changed =
      !clock ||
      clock.day !== state.clock.day ||
      clock.time !== state.clock.time ||
      clock.scene !== state.clock.scene ||
      clock.date !== state.clock.date
    setClock(state.clock)
    if (changed) setClockKey((k) => k + 1)
    setCards(state.cards)
    setScenes(state.scenes)
  }

  if (!data || !clock) {
    if (loadError) {
      return (
        <div role="alert" className="kob-paper-sheet rounded-xl p-4 text-sm text-[#17111F]">
          <p className="m-0">Não foi possível carregar as cenas.</p>
          <button
            type="button"
            onClick={retry}
            className="mt-2 min-h-[36px] max-[70rem]:min-h-[44px] px-3 rounded-full border-2 border-[#17111F] bg-[#F2C230] text-sm font-bold text-[#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            Tentar de novo
          </button>
        </div>
      )
    }
    return <p className="m-0 text-sm text-[#E4D6F8]">Carregando...</p>
  }

  return (
    <div className="flex flex-col gap-3 min-w-0 min-[70rem]:grid min-[70rem]:grid-cols-2 min-[70rem]:grid-rows-[minmax(0,1fr)] min-[70rem]:h-[calc((100dvh-13rem)/1.1)] min-[70rem]:min-h-[36rem]">
      <div className="contents min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:gap-3 min-[70rem]:min-w-0 min-[70rem]:min-h-0">
        <div className="order-1 min-w-0 min-[70rem]:shrink-0">
          <GmSessionClock
            key={clockKey}
            campaignId={campaignId}
            archived={archived}
            initial={clock}
            onAuthError={onAuthError}
          />
        </div>
        <div ref={left.pileRef} className={`contents min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:gap-3 min-[70rem]:min-w-0 min-[70rem]:min-h-0 min-[70rem]:flex-1 min-[70rem]:order-2 ${left.pileClass}`}>
          <GmPileTabs
            open={left.open}
            onPick={left.pick}
            tabs={[
              { card: 'plan', label: 'Cenas', color: 'bg-[#B51766] text-[#FFFDF7]' },
              { card: 'notes', label: 'Notas', color: 'bg-[#F2C230] text-[#17111F]' },
            ]}
          />
          <div {...left.wrap('order-2 min-w-0 min-[70rem]:flex-[2_1_0] min-[70rem]:min-h-0', 'plan')}>
            <GmPlannedScenes
              expanded={left.open === 'plan'}
              onToggleExpand={() => left.toggle('plan')}
              campaignId={campaignId}
              archived={archived}
              scenes={scenes}
              setScenes={setScenes}
              onState={applyState}
              onAuthError={onAuthError}
              onNpcCreated={onNpcCreated}
            />
          </div>
          <div {...left.wrap('order-5 min-w-0 min-[70rem]:flex-[3_1_0] min-[70rem]:min-h-0', 'notes')}>
            <GmSecretNotes
              expanded={left.open === 'notes'}
              onToggleExpand={() => left.toggle('notes')}
              campaignId={campaignId}
              archived={archived}
              initial={data.notes}
              onAuthError={onAuthError}
            />
          </div>
        </div>
      </div>
      <div ref={right.pileRef} className={`contents min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:gap-3 min-[70rem]:min-w-0 min-[70rem]:min-h-0 ${right.pileClass}`}>
        <GmPileTabs
          open={right.open}
          onPick={right.pick}
          tabs={[
            { card: 'clues', label: 'Pistas', color: 'bg-[#0F6B60] text-[#FFFDF7]' },
            { card: 'npcs', label: 'NPCs', color: 'bg-[#6B3FA0] text-[#FFFDF7]' },
          ]}
        />
        <div {...right.wrap('order-3 min-w-0 min-[70rem]:flex-[6_1_0] min-[70rem]:min-h-0', 'clues')}>
          <GmSceneClues
            expanded={right.open === 'clues'}
            onToggleExpand={() => right.toggle('clues')}
            campaignId={campaignId}
            archived={archived}
            cards={cards}
            setCards={setCards}
            onAuthError={onAuthError}
          />
        </div>
        <div {...right.wrap('order-4 min-w-0 min-[70rem]:flex-[7_1_0] min-[70rem]:min-h-0', 'npcs')}>
          <GmSceneNpcs
            expanded={right.open === 'npcs'}
            onToggleExpand={() => right.toggle('npcs')}
            campaignId={campaignId}
            archived={archived}
            cards={cards}
            setCards={setCards}
            onAuthError={onAuthError}
            onNpcCreated={onNpcCreated}
          />
        </div>
      </div>
    </div>
  )
}
