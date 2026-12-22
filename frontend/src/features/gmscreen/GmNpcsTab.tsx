import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { useSessionChoice } from '../../lib/sessionChoice'
import { api, ApiError } from '../../lib/api'
import type { Presets } from '../../types/presets'
import type { CampaignHook, CampaignNpc, PublicSheetCard, SceneCard, Threat } from '../../types/campaign'
import type { SetSceneCards } from './sceneCards'
import { GmHooksTable } from './GmHooksTable'
import { GmNameGenerator } from './GmNameGenerator'
import { GmThreatPanel } from './GmThreatPanel'
import { GmNpcList, type NpcFormRequest } from './GmNpcList'

/** Em tela larga, o cartão expandido toma a coluna e os vizinhos somem (sem desmontar). */
const HIDDEN = 'min-[70rem]:!hidden'
const LEFT = ['none', 'hooks', 'threats'] as const

interface GmNpcsTabProps {
  campaignId: number
  archived: boolean
  /** Personagens de jogador da mesa, para as relações dos NPCs. */
  characters: PublicSheetCard[]
  /** Trata erro de sessão (401); devolve verdadeiro se já tratou. */
  onAuthError: (err: unknown) => boolean
  sceneCards: SceneCard[]
  setSceneCards: SetSceneCards
  threats: Threat[]
  setThreats: Dispatch<SetStateAction<Threat[]>>
  /** NPCs criados na guia Cenas: entram na lista sem recarregar. */
  newNpcs: CampaignNpc[]
}

function loadMessage(err: unknown): string {
  return err instanceof ApiError ? err.message : 'Não foi possível carregar.'
}

/** Guia "NPCs" do escudo: gerador de nomes, rumores e lista de NPCs. */
export function GmNpcsTab({ campaignId, archived, characters, onAuthError, sceneCards, setSceneCards, threats, setThreats, newNpcs }: GmNpcsTabProps) {
  const [npcs, setNpcs] = useState<CampaignNpc[] | null>(null)
  const [hooks, setHooks] = useState<CampaignHook[] | null>(null)
  const [npcsError, setNpcsError] = useState<string | null>(null)
  const [hooksError, setHooksError] = useState<string | null>(null)
  const [request, setRequest] = useState<NpcFormRequest | null>(null)
  const [reload, setReload] = useState(0)
  // Rumores ou ameaças na altura toda da coluna.
  const [left, setLeft] = useSessionChoice<(typeof LEFT)[number]>(`kob:gm-npcs-left:${campaignId}`, LEFT, 'none')
  const [presets, setPresets] = useState<Presets | null>(null)

  // NPC criado na guia Cenas entra na lista já carregada, sem refazer a guia.
  const [seenNew, setSeenNew] = useState(newNpcs)
  if (seenNew !== newNpcs) {
    setSeenNew(newNpcs)
    if (npcs) setNpcs([...npcs, ...newNpcs.filter((n) => !npcs.some((p) => p.id === n.id))])
  }

  useEffect(() => {
    let cancelled = false
    api.campaigns
      .npcs(campaignId)
      .then((out) => {
        if (cancelled) return
        setNpcs(out.npcs)
        setNpcsError(null)
      })
      .catch((err) => {
        if (cancelled || onAuthError(err)) return
        setNpcsError(loadMessage(err))
      })
    api.campaigns
      .hooks(campaignId)
      .then((out) => {
        if (cancelled) return
        setHooks(out.hooks)
        setHooksError(null)
      })
      .catch((err) => {
        if (cancelled || onAuthError(err)) return
        setHooksError(loadMessage(err))
      })
    return () => {
      cancelled = true
    }
  }, [campaignId, onAuthError, reload])
  // Faixas etárias e tropos: carregados uma vez; sem eles a ficha só perde bônus e a lista de tropos.
  useEffect(() => {
    let cancelled = false
    api.presets
      .get()
      .then((p) => {
        if (!cancelled) setPresets(p)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])


  const retry = useCallback(() => setReload((n) => n + 1), [])

  return (
    <div className="flex flex-col gap-3 min-w-0 min-[70rem]:grid min-[70rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] min-[70rem]:grid-rows-[minmax(0,1fr)] min-[70rem]:h-[calc((100dvh-13rem)/1.1)] min-[70rem]:min-h-[36rem]">
      <div className="contents min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:gap-3 min-[70rem]:min-w-0 min-[70rem]:min-h-0">
        <div className={`order-1 min-w-0 min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:shrink-0 min-[70rem]:min-h-0 min-[70rem]:max-h-[55%] ${left !== 'none' ? HIDDEN : ''}`}>
          <GmNameGenerator
            onCreateNpc={
              archived
                ? undefined
                : (name, note) => setRequest({ name, note, nonce: (request?.nonce ?? 0) + 1 })
            }
          />
        </div>
        <div className={`order-3 min-w-0 min-[70rem]:flex-[1_1_0] min-[70rem]:min-h-0 ${left !== 'none' && left !== 'hooks' ? HIDDEN : ''}`}>
          <GmHooksTable
            expanded={left === 'hooks'}
            onToggleExpand={() => setLeft(left === 'hooks' ? 'none' : 'hooks')}
            campaignId={campaignId}
            archived={archived}
            hooks={hooks}
            setHooks={setHooks}
            loadError={hooksError}
            onRetry={retry}
            onAuthError={onAuthError}
            sceneCards={sceneCards}
            setSceneCards={setSceneCards}
          />
        </div>
        <div className={`order-4 min-w-0 min-[70rem]:flex-[1_1_0] min-[70rem]:min-h-0 ${left !== 'none' && left !== 'threats' ? HIDDEN : ''}`}>
          <GmThreatPanel
            expanded={left === 'threats'}
            onToggleExpand={() => setLeft(left === 'threats' ? 'none' : 'threats')}
            campaignId={campaignId}
            archived={archived}
            threats={threats}
            setThreats={setThreats}
            onAuthError={onAuthError}
          />
        </div>
      </div>

      <div className="contents min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:gap-3 min-[70rem]:min-w-0 min-[70rem]:min-h-0">
        <div className="order-2 min-w-0 min-[70rem]:flex-1 min-[70rem]:min-h-0">
          <GmNpcList
            campaignId={campaignId}
            archived={archived}
            npcs={npcs}
            setNpcs={setNpcs}
            loadError={npcsError}
            onRetry={retry}
            onAuthError={onAuthError}
            request={request}
            characters={characters}
            presets={presets}
            sceneCards={sceneCards}
            setSceneCards={setSceneCards}
          />
        </div>
      </div>
    </div>
  )
}
