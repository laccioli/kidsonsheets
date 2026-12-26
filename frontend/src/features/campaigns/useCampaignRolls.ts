import { useEffect, useRef, useState } from 'react'
import { api } from '../../lib/api'
import type { CampaignRoll } from '../../types/campaign'
import { watchRolls } from '../gmscreen/rollSignal'

const ROLLS_POLL_MS = 4_000
const FEED_LIMIT = 10

const NO_ROLLS: CampaignRoll[] = []
const NO_IDS: ReadonlySet<number> = new Set<number>()

interface Feed {
  /** Mesa de onde as rolagens vieram: trocar de mesa não mostra as da anterior. */
  campaignId: number
  rolls: CampaignRoll[]
  /** Chegaram depois da primeira leva; só elas entram com animação. */
  animatedIds: ReadonlySet<number>
}

/** Junta as novas na frente, sem repetir, até o limite do painel. */
function mergeRolls(incoming: CampaignRoll[], prev: CampaignRoll[]): CampaignRoll[] {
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
}

/**
 * Últimas rolagens da mesa: consulta a cada 4 s com a aba visível, na volta para a aba e na hora
 * em que chega o aviso ao vivo. Desligado, não consulta nem conecta.
 */
export function useCampaignRolls(
  campaignId: number,
  enabled: boolean,
  onError: (err: unknown) => void,
): { rolls: CampaignRoll[]; animatedIds: ReadonlySet<number> } {
  const [feed, setFeed] = useState<Feed | null>(null)

  // Em ref para que uma função nova da tela não derrube a conexão.
  const onErrorRef = useRef(onError)
  useEffect(() => {
    onErrorRef.current = onError
  }, [onError])

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let maxRollId = 0
    let newestRollId = 0
    let firstDone = false
    let inFlight = false
    /** Chegou aviso com uma consulta em andamento, que pode não trazer a rolagem avisada. */
    let pending = false

    const pollRolls = async () => {
      if (inFlight) return
      inFlight = true
      try {
        const { rolls: incoming } = await api.campaigns.rolls(campaignId, maxRollId, FEED_LIMIT)
        if (cancelled) return
        for (const item of incoming) maxRollId = Math.max(maxRollId, item.id)

        if (!firstDone) {
          firstDone = true
          setFeed({ campaignId, rolls: incoming.slice(0, FEED_LIMIT), animatedIds: NO_IDS })
          return
        }
        if (incoming.length === 0) return

        setFeed((prev) => ({
          campaignId,
          rolls: mergeRolls(incoming, prev?.rolls ?? NO_ROLLS),
          animatedIds: new Set([...(prev?.animatedIds ?? NO_IDS), ...incoming.map((r) => r.id)]),
        }))
      } catch (err) {
        if (!cancelled) onErrorRef.current(err)
      } finally {
        inFlight = false
        if (pending && !cancelled) {
          pending = false
          fetchNewest()
        }
      }
    }

    const fetchNewest = () => {
      if (newestRollId <= maxRollId) return
      if (inFlight) pending = true
      else void pollRolls()
    }

    const pollIfVisible = () => {
      if (document.visibilityState === 'visible') void pollRolls()
    }

    void pollRolls()
    const stopWatching = watchRolls(campaignId, (rollId) => {
      newestRollId = Math.max(newestRollId, rollId)
      fetchNewest()
    })
    const timer = window.setInterval(pollIfVisible, ROLLS_POLL_MS)
    document.addEventListener('visibilitychange', pollIfVisible)

    return () => {
      cancelled = true
      stopWatching()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', pollIfVisible)
    }
  }, [campaignId, enabled])

  const current = feed?.campaignId === campaignId ? feed : null
  return { rolls: current?.rolls ?? NO_ROLLS, animatedIds: current?.animatedIds ?? NO_IDS }
}
