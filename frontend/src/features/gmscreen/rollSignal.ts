const RETRY_MS = 1_000
const RETRY_MAX_MS = 30_000
/** Conexão que durou isto era boa: a próxima espera recomeça do mínimo. */
const STEADY_MS = 10_000
/** Sem acesso de mestre, ou trocada por outra aba da mesma conta: não adianta insistir. */
const FINAL_CODES = new Set([4401, 4408])

/** Id da rolagem avisada; qualquer outra coisa que chegue é ignorada. */
function readRollId(data: unknown): number | null {
  if (typeof data !== 'string') return null
  try {
    const message: unknown = JSON.parse(data)
    if (typeof message !== 'object' || message === null || !('rolls' in message)) return null
    const { rolls } = message
    return typeof rolls === 'number' && Number.isSafeInteger(rolls) && rolls > 0 ? rolls : null
  } catch {
    return null
  }
}

/**
 * Avisa na hora que há rolagem nova na mesa. É um extra: sem a conexão, a consulta periódica
 * continua trazendo tudo. Devolve a função que encerra.
 */
export function watchRolls(campaignId: number, onRoll: (rollId: number) => void): () => void {
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws'
  const url = `${scheme}://${window.location.host}/api/campaigns/${campaignId}/live`
  let socket: WebSocket | null = null
  let ended = false
  let attempts = 0
  let retryTimer = 0

  /** Espera crescente, com sorteio para as abas não voltarem todas juntas. */
  const retry = () => {
    const wait = RETRY_MS * 2 ** Math.min(attempts, 5) * (0.8 + Math.random() * 0.4)
    attempts += 1
    retryTimer = window.setTimeout(connect, Math.min(RETRY_MAX_MS, wait))
  }

  function connect() {
    window.clearTimeout(retryTimer)
    if (ended || socket || document.hidden) return
    let current: WebSocket
    try {
      current = new WebSocket(url)
    } catch {
      retry()
      return
    }
    socket = current
    let openedAt = 0
    current.onopen = () => {
      openedAt = performance.now()
    }
    current.onmessage = (e: MessageEvent<unknown>) => {
      const rollId = socket === current ? readRollId(e.data) : null
      if (rollId !== null) onRoll(rollId)
    }
    // Queda e recusa chegam as duas por aqui; o evento de erro não traz nada a mais.
    current.onclose = (e) => {
      if (socket !== current) return
      socket = null
      if (FINAL_CODES.has(e.code)) {
        ended = true
        return
      }
      if (openedAt > 0 && performance.now() - openedAt > STEADY_MS) attempts = 0
      retry()
    }
  }

  // Aba escondida não tenta de novo; a volta dela tenta na hora.
  document.addEventListener('visibilitychange', connect)
  connect()

  return () => {
    ended = true
    document.removeEventListener('visibilitychange', connect)
    window.clearTimeout(retryTimer)
    const open = socket
    socket = null
    open?.close()
  }
}
