import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Home, Loader2, Shield } from 'lucide-react'
import { AppNav } from '../../components/AppNav'
import { api, ApiError } from '../../lib/api'
import { usePageTitle } from '../../lib/title'
import type { CampaignOut, CampaignRoll } from '../../types/campaign'
import { useAuth } from '../auth/AuthContext'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'
import { GmMiniCard } from './GmMiniCard'
import { GmRollFeed } from './GmRollFeed'

const ROLLS_POLL_MS = 4_000
const CAMPAIGN_POLL_MS = 15_000
const FEED_LIMIT = 10

type GmSubmenuId = 'home'

const GM_SUBMENUS: ReadonlyArray<{
  id: GmSubmenuId
  label: string
  testId: string
  Icon: typeof Home
}> = [{ id: 'home', label: 'Início', testId: 'gm-tab-home', Icon: Home }]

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
  const [activeTab, setActiveTab] = useState<GmSubmenuId>('home')
  const [loading, setLoading] = useState(validId)
  const [notFound, setNotFound] = useState(!validId)
  const [loadError, setLoadError] = useState<string | null>(null)

  usePageTitle(campaign ? `Escudo do mestre — ${campaign.name}` : 'Escudo do mestre')

  const maxRollIdRef = useRef(0)
  const initialRollsDoneRef = useRef(false)
  const rollsInFlightRef = useRef(false)
  const campaignInFlightRef = useRef(false)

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
            rollsInFlightRef.current = false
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
  }, [campaignId, validId, handleAuthError])

  const isGm = campaign?.role === 'gm'

  // Atualização periódica (4 s rolagens, 15 s mesa) e imediata ao voltar para a aba visível.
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
        rollsInFlightRef.current = false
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
      window.clearInterval(rollsTimer)
      window.clearInterval(campaignTimer)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [campaignId, validId, isGm, handleAuthError])

  if (campaign && campaign.role !== 'gm') {
    return <Navigate to={`/campaigns/${campaignId}`} replace />
  }

  const shell = (children: ReactNode, withNav = true) => (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col">
      <SuburbanNightBackdrop variant="list" />
      {withNav && <AppNav active="campaigns" />}
      {/* O escudo (sem a barra) é desenhado 10% maior; por isso os pontos de quebra do painel Início também são 10% maiores. */}
      <main
        className={`relative z-10 flex-1 flex flex-col max-w-[1416px] w-full mx-auto px-4 sm:px-6 py-8 ${
          withNav ? '' : '[zoom:1.1]'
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
          className="relative kob-paper-sheet rounded-xl p-6 sm:p-10 text-center max-w-xl w-full kob-rise-in"
        >
          <div
            className="kob-tape absolute -top-3 left-1/2 -translate-x-1/2 w-28 h-6 rotate-1 rounded-[2px]"
            aria-hidden="true"
          />
          <h1 className="font-display text-3xl uppercase tracking-wide text-[#17111F]">
            Mesa não encontrada
          </h1>
          <p className="mt-2 text-[15px] text-[#4A3B5C] leading-relaxed">
            Ela não existe mais ou você não faz parte dela.
          </p>
          <Link
            to="/campaigns"
            className="mt-6 min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-xl uppercase tracking-wide text-[#17111F] shadow-[3px_3px_0_#17111F] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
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

        <header className="min-w-0 sm:text-right">
          <p
            data-testid="gm-screen-title"
            className="mb-1.5 inline-flex items-center gap-1.5 text-sm font-bold uppercase tracking-[0.2em] text-[#F2C230]"
          >
            <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
            Escudo do mestre
          </p>
          <h1 className="font-display text-3xl sm:text-4xl uppercase tracking-wide text-[#FFFDF7] kob-title-shadow kob-title-in leading-none break-words min-w-0">
            {campaign.name}
          </h1>
        </header>
      </div>

      {/* Barra de submenus (mesmo desenho de role="tablist" da ficha) */}
      <div
        role="tablist"
        aria-label="Submenus do escudo do mestre"
        className="mb-4 self-start inline-flex flex-wrap rounded-xl bg-[#26153F] border-[2.5px] border-[#17111F] shadow-[3px_3px_0_#11081F] overflow-hidden max-w-full"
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
              className={`min-h-[48px] px-5 py-2 flex items-center justify-center gap-2 border-r last:border-r-0 border-[#17111F] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F2C230] ${
                active
                  ? 'bg-[#F3EADB] text-[#17111F] shadow-[inset_0_4px_0_#E5348B]'
                  : 'text-[#E4D6F8] hover:bg-[#372059] hover:text-[#FFFDF7]'
              }`}
            >
              <IconComp className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="font-display text-base sm:text-lg uppercase tracking-wide leading-none whitespace-nowrap">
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
              <p className="text-[15px] font-medium text-[#C7AFE8]">
                Ninguém vinculou ficha ainda.
              </p>
            )}
          </section>
        </div>
      )}
    </>,
    false,
  )
}
