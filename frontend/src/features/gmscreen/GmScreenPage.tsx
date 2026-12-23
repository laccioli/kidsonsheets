import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, BookMarked, Clapperboard, Home, Loader2, Shield, Users } from 'lucide-react'
import { AppNav } from '../../components/AppNav'
import { api, ApiError } from '../../lib/api'
import { usePageTitle } from '../../lib/title'
import type { CampaignNpc, CampaignOut, CampaignRoll, SceneCard, Threat } from '../../types/campaign'
import { useAuth } from '../auth/AuthContext'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'
import { GmMiniCard } from './GmMiniCard'
import { GmQuickRules } from './GmQuickRules'
import { GmNpcsTab } from './GmNpcsTab'
import { GmAtmosphereTab } from './GmAtmosphereTab'
import { upsertCard } from './sceneCards'
import { useSessionChoice } from '../../lib/sessionChoice'
import { GmRollFeed } from './GmRollFeed'
import { watchRolls } from './rollSignal'

const ROLLS_POLL_MS = 4_000
const CAMPAIGN_POLL_MS = 15_000
const FEED_LIMIT = 10

type GmSubmenuId = 'home' | 'rules' | 'npcs' | 'atmosphere'

const GM_TAB_IDS: readonly GmSubmenuId[] = ['home', 'rules', 'npcs', 'atmosphere']

const GM_SUBMENUS: ReadonlyArray<{
  id: GmSubmenuId
  label: string
  testId: string
  Icon: typeof Home
}> = [
  { id: 'home', label: 'Início', testId: 'gm-tab-home', Icon: Home },
  { id: 'rules', label: 'Regras rápidas', testId: 'gm-tab-rules', Icon: BookMarked },
  { id: 'npcs', label: 'NPCs', testId: 'gm-tab-npcs', Icon: Users },
  { id: 'atmosphere', label: 'Cenas', testId: 'gm-tab-atmosphere', Icon: Clapperboard },
]

export function GmScreenPage() {
  const { id: idParam } = useParams<{ id: string }>()
  const campaignId = Number(idParam)
  const validId = Number.isInteger(campaignId) && campaignId > 0
  return <GmScreenView key={idParam ?? ''} campaignId={campaignId} validId={validId} />
}

function GmScreenView({
  campaignId,
  validId,
}: {
  campaignId: number
  validId: boolean
}) {
  const { clearSession } = useAuth()
  const navigate = useNavigate()

  const [campaign, setCampaign] = useState<CampaignOut | null>(null)
  const [rolls, setRolls] = useState<CampaignRoll[]>([])
  const [animatedRollIds, setAnimatedRollIds] = useState<ReadonlySet<number>>(
    () => new Set<number>(),
  )
  // A guia aberta sobrevive a recarregar a página.
  const [activeTab, setActiveTab] = useSessionChoice<GmSubmenuId>(
    validId ? `kob:gm-tab:${campaignId}` : null,
    GM_TAB_IDS,
    'home',
  )
  const [npcsOpened, setNpcsOpened] = useState(false)
  const [atmosphereOpened, setAtmosphereOpened] = useState(false)
  // Cartões da cena: lista única, usada pelo quadro da Atmosfera e pelos alfinetes da guia de NPCs.
  const [sceneCards, setSceneCardsState] = useState<SceneCard[] | null>(null)
  const setSceneCards = useCallback<Dispatch<SetStateAction<SceneCard[]>>>(
    (update) =>
      setSceneCardsState((prev) => (typeof update === 'function' ? update(prev ?? []) : update)),
    [],
  )
  // Ameaças: lista única, no mesmo esquema dos cartões (qualquer guia que carregar primeiro entrega).
  const [threats, setThreats] = useState<Threat[]>([])
  // NPCs criados na guia Cenas; a guia de NPCs os junta à lista sem remontar.
  const [newNpcs, setNewNpcs] = useState<CampaignNpc[]>([])
  // O painel de NPCs fica montado depois da primeira abertura, para não perder o que foi digitado.
  if (activeTab === 'npcs' && !npcsOpened) setNpcsOpened(true)
  if (activeTab === 'atmosphere' && !atmosphereOpened) setAtmosphereOpened(true)
  const [loading, setLoading] = useState(validId)
  const [notFound, setNotFound] = useState(!validId)
  const [loadError, setLoadError] = useState<string | null>(null)

  usePageTitle(campaign ? `Escudo do mestre — ${campaign.name}` : 'Escudo do mestre')

  const maxRollIdRef = useRef(0)
  const initialRollsDoneRef = useRef(false)
  const rollsInFlightRef = useRef(false)
  /** Consulta pedida por um aviso enquanto outra estava em andamento. */
  const nextRollsRef = useRef<(() => void) | null>(null)
  const campaignInFlightRef = useRef(false)

  /** Fim de uma consulta de rolagens: faz a que foi pedida no meio dela. */
  const finishRolls = useCallback(() => {
    rollsInFlightRef.current = false
    const next = nextRollsRef.current
    nextRollsRef.current = null
    next?.()
  }, [])

  const handleAuthError = useCallback(
    (err: unknown): boolean => {
      if (err instanceof ApiError && err.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
        return true
      }
      return false
    },
    [clearSession, navigate],
  )

  // Guia de NPCs aberta antes da Atmosfera: busca os cartões para os alfinetes saberem o que já está na cena.
  useEffect(() => {
    if (!validId || !npcsOpened || atmosphereOpened) return
    let cancelled = false
    api.campaigns
      .atmosphere(campaignId)
      .then((out) => {
        // Cartão jogado na cena antes de a lista chegar não se perde: entra por cima dela.
        if (!cancelled) {
          setSceneCardsState((prev) => (prev ?? []).reduce(upsertCard, out.cards))
          // Ameaça criada antes de a lista chegar não se perde.
          setThreats((prev) => [...out.threats, ...prev.filter((t) => !out.threats.some((o) => o.id === t.id))])
        }
      })
      .catch((err) => {
        if (!cancelled) handleAuthError(err)
      })
    return () => {
      cancelled = true
    }
  }, [validId, campaignId, npcsOpened, atmosphereOpened, handleAuthError])

  // Carrega a mesa e a primeira leva de rolagens (somente se for o mestre).
  useEffect(() => {
    if (!validId) return
    let cancelled = false

    async function initLoad() {
      campaignInFlightRef.current = true
      try {
        const data = await api.campaigns.get(campaignId)
        if (cancelled) return
        setCampaign(data)
        setNotFound(false)
        setLoadError(null)

        if (data.role === 'gm') {
          rollsInFlightRef.current = true
          try {
            const out = await api.campaigns.rolls(campaignId, 0, FEED_LIMIT)
            if (cancelled) return
            let maxId = 0
            for (const item of out.rolls) {
              if (item.id > maxId) maxId = item.id
            }
            maxRollIdRef.current = maxId
            initialRollsDoneRef.current = true
            setRolls(out.rolls.slice(0, FEED_LIMIT))
          } catch (rollErr) {
            if (!cancelled) handleAuthError(rollErr)
          } finally {
            finishRolls()
          }
        }
      } catch (err) {
        if (cancelled || handleAuthError(err)) return
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true)
          setCampaign(null)
        } else {
          setLoadError(
            err instanceof ApiError ? err.message : 'Não foi possível carregar a mesa.',
          )
        }
      } finally {
        campaignInFlightRef.current = false
        if (!cancelled) setLoading(false)
      }
    }

    void initLoad()
    return () => {
      cancelled = true
    }
  }, [campaignId, validId, handleAuthError, finishRolls])

  const isGm = campaign?.role === 'gm'

  // Atualização periódica (4 s rolagens, 15 s mesa) e imediata ao voltar para a aba visível ou ao
  // chegar aviso de rolagem nova.
  useEffect(() => {
    if (!validId || !isGm) return
    let cancelled = false

    const pollRolls = async () => {
      if (rollsInFlightRef.current) return
      rollsInFlightRef.current = true
      try {
        const after = initialRollsDoneRef.current ? maxRollIdRef.current : 0
        const out = await api.campaigns.rolls(campaignId, after, FEED_LIMIT)
        if (cancelled) return
        const incoming = out.rolls
        for (const item of incoming) {
          if (item.id > maxRollIdRef.current) {
            maxRollIdRef.current = item.id
          }
        }

        if (!initialRollsDoneRef.current) {
          initialRollsDoneRef.current = true
          setRolls(incoming.slice(0, FEED_LIMIT))
          return
        }

        if (incoming.length === 0) return

        setAnimatedRollIds((prev) => {
          const next = new Set(prev)
          for (const item of incoming) next.add(item.id)
          return next
        })
        setRolls((prev) => {
          const seen = new Set<number>()
          const merged: CampaignRoll[] = []
          for (const item of [...incoming, ...prev]) {
            if (!seen.has(item.id)) {
              seen.add(item.id)
              merged.push(item)
            }
            if (merged.length >= FEED_LIMIT) break
          }
          return merged
        })
      } catch (err) {
        if (!cancelled) handleAuthError(err)
      } finally {
        finishRolls()
      }
    }

    const pollCampaign = async () => {
      if (campaignInFlightRef.current) return
      campaignInFlightRef.current = true
      try {
        const fresh = await api.campaigns.get(campaignId)
        if (!cancelled) setCampaign(fresh)
      } catch (err) {
        if (!cancelled) handleAuthError(err)
      } finally {
        campaignInFlightRef.current = false
      }
    }

    let newestRollId = 0
    const fetchNewest = () => {
      if (newestRollId <= maxRollIdRef.current) return
      if (rollsInFlightRef.current) nextRollsRef.current = fetchNewest
      else void pollRolls()
    }
    const stopWatching = watchRolls(campaignId, (rollId) => {
      newestRollId = Math.max(newestRollId, rollId)
      fetchNewest()
    })

    const rollsTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollRolls()
      }
    }, ROLLS_POLL_MS)

    const campaignTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void pollCampaign()
      }
    }, CAMPAIGN_POLL_MS)

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void pollRolls()
        void pollCampaign()
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)
    return () => {
      cancelled = true
      nextRollsRef.current = null
      stopWatching()
      window.clearInterval(rollsTimer)
      window.clearInterval(campaignTimer)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [campaignId, validId, isGm, handleAuthError, finishRolls])

  if (campaign && campaign.role !== 'gm') {
    return <Navigate to={`/campaigns/${campaignId}`} replace />
  }

  const shell = (children: ReactNode, withNav = true) => (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col">
      <SuburbanNightBackdrop variant="list" />
      {withNav && <AppNav active="campaigns" />}
      {/* O escudo (sem a barra) é desenhado 10% maior; por isso os pontos de quebra do painel Início também são 10% maiores. */}
      <main
        className={`relative z-10 flex-1 flex flex-col max-w-[1416px] w-full mx-auto px-4 min-[44rem]:px-6 py-8 max-[44rem]:py-4 ${
          withNav ? '' : 'min-[44rem]:[zoom:1.1]'
        }`}
      >
        {children}
      </main>
    </div>
  )

  if (notFound) {
    return shell(
      <div className="flex-1 flex items-center justify-center py-6">
        <div
          data-testid="campaign-not-found"
          className="relative kob-paper-sheet rounded-xl p-6 min-[44rem]:p-10 text-center max-w-xl w-full kob-rise-in"
        >
          <div
            className="kob-tape absolute -top-3 left-1/2 -translate-x-1/2 w-28 h-6 rotate-1 rounded-[2px]"
            aria-hidden="true"
          />
          <h1 className="font-display text-3xl uppercase tracking-wide text-ink">
            Mesa não encontrada
          </h1>
          <p className="mt-2 text-[15px] text-muted leading-relaxed">
            Ela não existe mais ou você não faz parte dela.
          </p>
          <Link
            to="/campaigns"
            className="mt-6 min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 rounded-lg border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] font-display text-xl uppercase tracking-wide text-ink shadow-[3px_3px_0_#17111F] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            Voltar às mesas
          </Link>
        </div>
      </div>,
    )
  }

  if (loading && !campaign) {
    return shell(
      <div className="py-16 flex items-center justify-center gap-3 text-[#C7AFE8]">
        <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
        <span className="text-base font-medium">Carregando mesa...</span>
      </div>,
      false,
    )
  }

  if (!campaign) {
    return shell(
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-lg border-2 border-[#EF5B5B] bg-[#3B1528] px-4 py-3 text-[15px] font-medium text-[#FDECEB]"
      >
        <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-[#EF5B5B]" aria-hidden="true" />
        <span>{loadError ?? 'Não foi possível carregar a mesa.'}</span>
      </div>,
    )
  }

  // Mesmo filtro e ordem da página da mesa: mestre sem ficha vinculada não entra.
  const visibleMembers = campaign.members.filter(
    (member) => member.role !== 'gm' || member.sheet !== null,
  )
  const hasAnyLinkedSheet = visibleMembers.some((member) => member.sheet !== null)

  return shell(
    <>
      <div className="mt-2 mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 min-w-0">
        <Link
          to={`/campaigns/${campaign.id}`}
          data-testid="gm-screen-back"
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border-2 border-[#6B3FA0] bg-[#26153F] hover:bg-[#38205C] text-[15px] font-bold text-[#F3EADB] shadow-[3px_3px_0_#11081F] focus-visible:outline-2 focus-visible:outline-[#F2C230]"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Voltar à mesa</span>
        </Link>

        <header className="min-w-0 min-[44rem]:text-right">
          <p
            data-testid="gm-screen-title"
            className="mb-1.5 inline-flex items-center gap-1.5 text-sm font-bold uppercase tracking-[0.2em] text-[#F2C230]"
          >
            <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
            Escudo do mestre
          </p>
          <h1 className="font-display text-3xl min-[44rem]:text-4xl uppercase tracking-wide text-[#FFFDF7] kob-title-shadow kob-title-in leading-none break-words min-w-0">
            {campaign.name}
          </h1>
        </header>
      </div>

      {/* Barra de submenus (mesmo desenho de role="tablist" da ficha) */}
      <div
        role="tablist"
        aria-label="Submenus do escudo do mestre"
        className="mb-4 self-start max-[44rem]:self-stretch inline-flex max-[44rem]:flex flex-wrap max-[44rem]:flex-nowrap rounded-xl bg-[#26153F] border-[2.5px] border-line shadow-[3px_3px_0_#11081F] overflow-hidden max-[44rem]:overflow-x-auto max-[44rem]:[scrollbar-width:none] max-[44rem]:[&::-webkit-scrollbar]:hidden max-w-full"
      >
        {GM_SUBMENUS.map((tab) => {
          const active = activeTab === tab.id
          const IconComp = tab.Icon
          return (
            <button
              key={tab.id}
              id={`gm-tab-btn-${tab.id}`}
              type="button"
              role="tab"
              data-testid={tab.testId}
              aria-selected={active}
              aria-controls={`gm-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[48px] px-5 max-[44rem]:px-2.5 max-[44rem]:flex-1 max-[44rem]:shrink-0 py-2 flex items-center justify-center gap-2 max-[44rem]:gap-1.5 border-r last:border-r-0 border-line transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F2C230] ${
                active
                  ? 'bg-paper text-ink shadow-[inset_0_4px_0_#E5348B]'
                  : 'text-[#E4D6F8] hover:bg-[#372059] hover:text-[#FFFDF7]'
              }`}
            >
              <IconComp className="w-5 h-5 max-[44rem]:w-4 max-[44rem]:h-4 shrink-0" aria-hidden="true" />
              <span className="font-display text-base min-[44rem]:text-lg uppercase tracking-wide leading-none whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          )
        })}
      </div>

      {activeTab === 'home' && (
        <div
          id="gm-panel-home"
          role="tabpanel"
          aria-labelledby="gm-tab-btn-home"
          className="flex flex-col gap-3 min-[70rem]:grid min-[70rem]:grid-cols-[minmax(0,1fr)_18rem] min-w-0"
        >
          {/* Painel acompanha a altura do bloco de fichas e rola por dentro. */}
          <section
            aria-labelledby="gm-rolls-heading"
            className="relative min-w-0 order-1 min-[70rem]:order-2 min-[70rem]:min-h-[16rem]"
          >
            <GmRollFeed
              headingId="gm-rolls-heading"
              rolls={rolls}
              animatedIds={animatedRollIds}
            />
          </section>

          <section aria-labelledby="gm-sheets-heading" className="min-w-0 order-2 min-[70rem]:order-1">
            <h2 id="gm-sheets-heading" className="sr-only">
              Fichas
            </h2>

            {hasAnyLinkedSheet ? (
              <div
                data-testid="gm-mini-grid"
                className="grid grid-cols-1 min-[44rem]:grid-cols-2 min-[70rem]:grid-cols-3 min-[88rem]:grid-cols-4 min-[70rem]:auto-rows-fr gap-3"
              >
                {visibleMembers.map((member) => (
                  <GmMiniCard
                    key={member.user_id}
                    campaignId={campaign.id}
                    member={member}
                    canOpen={!campaign.archived}
                  />
                ))}
              </div>
            ) : (
              <p className="m-0 font-brush text-xl leading-tight text-[#C7AFE8]">
                Ninguém vinculou ficha ainda.
              </p>
            )}
          </section>
        </div>
      )}

      {activeTab === 'rules' && (
        <div id="gm-panel-rules" role="tabpanel" aria-labelledby="gm-tab-btn-rules" className="min-w-0">
          <GmQuickRules />
        </div>
      )}

      {npcsOpened && (
        <div
          id="gm-panel-npcs"
          role="tabpanel"
          aria-labelledby="gm-tab-btn-npcs"
          hidden={activeTab !== 'npcs'}
          className="min-w-0"
        >
          <GmNpcsTab
            campaignId={campaign.id}
            archived={campaign.archived}
            characters={visibleMembers.flatMap((m) => (m.sheet ? [m.sheet] : []))}
            onAuthError={handleAuthError}
            sceneCards={sceneCards ?? []}
            setSceneCards={setSceneCards}
            threats={threats}
            setThreats={setThreats}
            newNpcs={newNpcs}
          />
        </div>
      )}

      {atmosphereOpened && (
        <div
          id="gm-panel-atmosphere"
          role="tabpanel"
          aria-labelledby="gm-tab-btn-atmosphere"
          hidden={activeTab !== 'atmosphere'}
          className="min-w-0"
        >
          <GmAtmosphereTab
            onNpcCreated={(npc) => setNewNpcs((prev) => [...prev, npc])}
            setThreats={setThreats}
            sceneCards={sceneCards ?? []}
            setSceneCards={setSceneCards}
            campaignId={campaign.id}
            archived={campaign.archived}
            onAuthError={handleAuthError}
          />
        </div>
      )}
    </>,
    false,
  )
}
