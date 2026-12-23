import { useEffect, useState, type RefObject } from 'react'
import type { BoardMotion, Point } from './boardMotion'
import type { BoardSync } from './useBoardSync'

/** No máximo 12 posições por segundo. */
const SEND_MS = 84
const RETRY_MS = 1_000
const RETRY_MAX_MS = 30_000
/** Conexão que durou isto era boa: a próxima espera recomeça do mínimo. */
const STEADY_MS = 10_000
/** Sem acesso à mesa, ou trocada por outra aba da mesma conta: não adianta insistir. */
const FINAL_CODES = new Set([4401, 4408])
const NAME_MAX = 60
const COLORS = 8
/** Peças por pessoa, no que vai e no que vem. */
const HOLD_MAX = 60
/** O que o servidor supõe de quem acabou de entrar. */
const NOTHING = JSON.stringify({ sel: [] })

/** Outra pessoa com o quadro aberto. A posição fica fora daqui: ela não passa pelo React. */
export interface BoardPeer {
  id: number
  name: string
  color: number
}

/** Quem mais está mexendo numa peça, por ordem de chegada; a cor é a do primeiro. */
export interface BoardHold {
  color: number
  people: { id: number; name: string; write: boolean }[]
}

/** Peças (ids do servidor) em que uma pessoa está mexendo. */
interface Grip {
  items: number[]
  write: boolean
}

interface Arrival {
  peer: BoardPeer
  spot: Point | null
  grip: Grip
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function isId(value: unknown): value is number {
  return Number.isSafeInteger(value)
}

function readSpot(x: unknown, y: unknown): Point | null {
  return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

function readGrip(items: unknown, write: unknown): Grip {
  // Id negativo é de peça criada aqui que o servidor ainda não conhece: ninguém de fora fala dela.
  const ids = listOf(items).slice(0, HOLD_MAX).filter((id) => isId(id) && id > 0) as number[]
  return { items: [...new Set(ids)], write: write === true }
}

function sameHold(a: BoardHold, b: BoardHold): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

function readPeer(value: unknown): Arrival | null {
  if (!isRecord(value) || !isId(value.id)) return null
  const { id, name, color } = value
  return {
    peer: {
      id,
      name: typeof name === 'string' ? [...name.trim()].slice(0, NAME_MAX).join('') : '',
      color: isId(color) && color >= 0 && color < COLORS ? color : 0,
    },
    spot: readSpot(value.x, value.y),
    grip: readGrip(value.sel, value.write),
  }
}

/**
 * Ponteiros das outras pessoas e aviso de mudança no quadro, por uma conexão só. É um extra: sem
 * ela o quadro segue igual, pela consulta periódica. Posição nova vai direto para o elemento.
 */
export class BoardLive {
  private readonly campaignId: number
  private readonly sync: BoardSync
  private readonly motion: BoardMotion

  private socket: WebSocket | null = null
  private running = false
  /** O servidor mandou parar de vez. */
  private ended = false
  private attempts = 0
  private openedAt = 0
  private retryTimer = 0

  private me: number | null = null
  private peers: BoardPeer[] = []
  private listeners = new Set<() => void>()
  private spots = new Map<number, Point | null>()
  private els = new Map<number, HTMLElement>()
  /** Onde cada pessoa está mexendo e, virado ao contrário, quem está em cada peça. */
  private grips = new Map<number, Grip>()
  private holds = new Map<number, BoardHold>()

  /** Ponteiro daqui, em px da tela; `null` fora do quadro. */
  private pointer: Point | null = null
  /** Última posição enviada; `null` depois de esconder. */
  private sent: Point | null = null
  private sentAt = 0
  private sendTimer = 0
  /** Peças em que se está mexendo aqui, já como mensagem, e a última que o servidor recebeu. */
  private mine = NOTHING
  private told = NOTHING

  constructor(campaignId: number, sync: BoardSync, motion: BoardMotion) {
    this.campaignId = campaignId
    this.sync = sync
    this.motion = motion
  }

  getPeers = (): BoardPeer[] => this.peers

  /** Quem está mexendo na peça; o objeto só muda quando algo dela muda. */
  holdOn(itemId: number): BoardHold | undefined {
    return this.holds.get(itemId)
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  // --- conexão ---------------------------------------------------------------------------

  start(): void {
    if (this.running) return
    this.running = true
    document.addEventListener('visibilitychange', this.onVisibility)
    this.connect()
  }

  stop(): void {
    this.running = false
    document.removeEventListener('visibilitychange', this.onVisibility)
    window.clearTimeout(this.retryTimer)
    const { socket } = this
    this.socket = null
    this.reset()
    socket?.close()
  }

  private onVisibility = (): void => {
    if (document.hidden) this.hide()
    else this.connect()
  }

  private connect(): void {
    window.clearTimeout(this.retryTimer)
    if (!this.running || this.ended || this.socket || document.hidden) return
    const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws'
    let socket: WebSocket
    try {
      socket = new WebSocket(`${scheme}://${window.location.host}/api/campaigns/${this.campaignId}/board/live`)
    } catch {
      this.retry()
      return
    }
    this.socket = socket
    this.openedAt = 0
    socket.onopen = () => {
      if (this.socket !== socket) return
      this.openedAt = performance.now()
      this.queue()
    }
    socket.onmessage = (e: MessageEvent<unknown>) => {
      if (this.socket === socket) this.receive(e.data)
    }
    // Queda e recusa chegam as duas por aqui; o evento de erro não traz nada a mais.
    socket.onclose = (e) => {
      if (this.socket !== socket) return
      this.socket = null
      this.reset()
      if (FINAL_CODES.has(e.code)) {
        this.ended = true
        return
      }
      if (this.openedAt > 0 && performance.now() - this.openedAt > STEADY_MS) this.attempts = 0
      this.retry()
    }
  }

  /** Espera crescente, com sorteio para as abas não voltarem todas juntas. */
  private retry(): void {
    const wait = RETRY_MS * 2 ** Math.min(this.attempts, 5) * (0.8 + Math.random() * 0.4)
    this.attempts += 1
    this.retryTimer = window.setTimeout(() => this.connect(), Math.min(RETRY_MAX_MS, wait))
  }

  /** Sem conexão ninguém está à vista, e a próxima começa sem posição enviada. */
  private reset(): void {
    window.clearTimeout(this.sendTimer)
    this.sendTimer = 0
    this.sent = null
    this.told = NOTHING
    this.me = null
    this.forgetAll()
  }

  private forgetAll(): void {
    this.spots.clear()
    this.grips.clear()
    this.setPeers([])
    this.gather()
  }

  // --- o que chega -----------------------------------------------------------------------

  private receive(data: unknown): void {
    if (typeof data !== 'string') return
    let message: unknown
    try {
      message = JSON.parse(data)
    } catch {
      return
    }
    if (!isRecord(message)) return
    const { hello, tick, rev } = message
    if (isRecord(hello)) {
      this.me = isId(hello.id) ? hello.id : null
      this.forgetAll()
      this.welcome(listOf(hello.peers))
      this.gather()
      this.told = NOTHING
      this.tell()
    }
    if (isRecord(tick)) {
      this.welcome(listOf(tick.join))
      for (const move of listOf(tick.move)) {
        if (!Array.isArray(move) || !this.spots.has(move[0])) continue
        const spot = readSpot(move[1], move[2])
        if (spot) this.place(move[0], spot)
      }
      for (const id of listOf(tick.hide)) {
        if (isId(id) && this.spots.has(id)) this.place(id, null)
      }
      const grips = listOf(tick.sel)
      for (const change of grips) {
        if (Array.isArray(change) && this.spots.has(change[0])) this.grips.set(change[0], readGrip(change[1], change[2]))
      }
      const left = new Set(listOf(tick.left))
      if (left.size > 0) {
        for (const id of left) {
          if (!isId(id)) continue
          this.spots.delete(id)
          this.grips.delete(id)
        }
        this.setPeers(this.peers.filter((peer) => !left.has(peer.id)))
      }
      if (grips.length > 0 || left.size > 0 || listOf(tick.join).length > 0) this.gather()
    }
    if (isId(rev)) this.sync.catchUp(rev)
  }

  /** Quem entrou, ou quem já estava e mudou de nome. */
  private welcome(values: unknown[]): void {
    let peers = this.peers
    for (const value of values) {
      const arrival = readPeer(value)
      if (!arrival || arrival.peer.id === this.me) continue
      const { peer, spot, grip } = arrival
      const known = peers.some((other) => other.id === peer.id)
      peers = known ? peers.map((other) => (other.id === peer.id ? peer : other)) : [...peers, peer]
      this.place(peer.id, spot)
      this.grips.set(peer.id, grip)
    }
    this.setPeers(peers)
  }

  private setPeers(peers: BoardPeer[]): void {
    if (peers === this.peers || (peers.length === 0 && this.peers.length === 0)) return
    this.peers = peers
    this.listeners.forEach((fn) => fn())
  }

  /** Refaz quem está em cada peça, guardando os objetos que não mudaram. */
  private gather(): void {
    const next = new Map<number, BoardHold>()
    for (const { id, name, color } of [...this.peers].sort((a, b) => a.id - b.id)) {
      const grip = this.grips.get(id)
      for (const item of grip?.items ?? []) {
        const hold = next.get(item) ?? { color, people: [] }
        hold.people.push({ id, name, write: grip?.write ?? false })
        next.set(item, hold)
      }
    }
    let changed = next.size !== this.holds.size
    for (const [item, hold] of next) {
      const old = this.holds.get(item)
      if (old && sameHold(old, hold)) next.set(item, old)
      else changed = true
    }
    if (!changed) return
    this.holds = next
    this.listeners.forEach((fn) => fn())
  }

  // --- ponteiros dos outros ----------------------------------------------------------------

  attach(id: number, el: HTMLElement): () => void {
    this.els.set(id, el)
    this.write(id)
    return () => {
      if (this.els.get(id) === el) this.els.delete(id)
    }
  }

  private place(id: number, spot: Point | null): void {
    this.spots.set(id, spot)
    this.write(id)
  }

  private write(id: number): void {
    const el = this.els.get(id)
    if (!el) return
    const spot = this.spots.get(id)
    if (!spot) {
      el.removeAttribute('data-on')
      return
    }
    // Quem volta aparece já no lugar, sem deslizar de onde sumiu.
    const back = !el.hasAttribute('data-on')
    if (back) el.style.transition = 'none'
    el.style.transform = `translate(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px)`
    if (!back) return
    el.getBoundingClientRect()
    el.style.transition = ''
    el.setAttribute('data-on', '')
  }

  // --- peças daqui -------------------------------------------------------------------------

  /** Peças (ids do servidor) em que se está mexendo; `write` com uma só, em escrita. */
  hold(items: number[], write: boolean): void {
    const sel = [...new Set(items)].slice(0, HOLD_MAX).sort((a, b) => a - b)
    this.mine = JSON.stringify(write && sel.length === 1 ? { sel, write } : { sel })
    this.tell()
  }

  /** Só depois do `hello`, e só o que mudou. */
  private tell(): void {
    if (this.me === null || this.mine === this.told || this.socket?.readyState !== WebSocket.OPEN) return
    this.told = this.mine
    this.socket.send(this.mine)
  }

  // --- ponteiro daqui ----------------------------------------------------------------------

  /** Ponteiro sobre o quadro, em `clientX` e `clientY`. */
  point(x: number, y: number): void {
    this.pointer = { x, y }
    this.queue()
  }

  hide(): void {
    this.pointer = null
    window.clearTimeout(this.sendTimer)
    this.sendTimer = 0
    if (!this.sent) return
    this.sent = null
    this.send({ hide: true })
  }

  private queue(): void {
    if (this.sendTimer || !this.pointer || this.socket?.readyState !== WebSocket.OPEN) return
    const wait = this.sentAt + SEND_MS - performance.now()
    if (wait > 0) this.sendTimer = window.setTimeout(this.sendPoint, wait)
    else this.sendPoint()
  }

  /** A conta da posição no quadro só é feita aqui, no ritmo do envio. */
  private sendPoint = (): void => {
    this.sendTimer = 0
    if (!this.pointer) return
    const world = this.motion.worldAt(this.pointer.x, this.pointer.y)
    const x = Math.round(world.x * 10) / 10
    const y = Math.round(world.y * 10) / 10
    if (this.sent?.x === x && this.sent.y === y) return
    this.sent = { x, y }
    this.sentAt = performance.now()
    this.send({ x, y })
  }

  private send(message: Point | { hide: true }): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }
}

/** Mantém a conexão enquanto o quadro está na tela. */
export function useBoardLive(campaignId: number, enabled: boolean, sync: BoardSync, motion: BoardMotion): BoardLive {
  const [live] = useState(() => new BoardLive(campaignId, sync, motion))
  useEffect(() => {
    if (!enabled) return
    live.start()
    return () => live.stop()
  }, [live, enabled])
  return live
}

/** Conta aos outros onde está o ponteiro. Depois dos gestos: a câmera já andou quando a conta é feita. */
export function useLivePointer(viewRef: RefObject<HTMLElement | null>, live: BoardLive): void {
  useEffect(() => {
    const view = viewRef.current
    if (!view) return
    const onMove = (e: PointerEvent) => {
      if (e.isPrimary) live.point(e.clientX, e.clientY)
    }
    const onLeave = (e: PointerEvent) => {
      if (e.isPrimary) live.hide()
    }
    // Dedo levantado não está mais em lugar nenhum; o mouse continua onde está.
    const onUp = (e: PointerEvent) => {
      if (e.isPrimary && e.pointerType === 'touch') live.hide()
    }
    view.addEventListener('pointermove', onMove)
    view.addEventListener('pointerleave', onLeave)
    view.addEventListener('pointerup', onUp)
    view.addEventListener('pointercancel', onUp)
    return () => {
      view.removeEventListener('pointermove', onMove)
      view.removeEventListener('pointerleave', onLeave)
      view.removeEventListener('pointerup', onUp)
      view.removeEventListener('pointercancel', onUp)
      live.hide()
    }
  }, [viewRef, live])
}
