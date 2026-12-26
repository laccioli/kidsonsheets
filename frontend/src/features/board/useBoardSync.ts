import { useEffect, useState, useSyncExternalStore } from 'react'
import { api, ApiError } from '../../lib/api'
import type {
  BoardItem,
  BoardItemCreate,
  BoardItemPatch,
  BoardLink,
  BoardPhotoCreate,
  BoardSnapshot,
} from '../../types/board'

const POLL_MS = 2_500
const POLL_MAX_MS = 15_000
const TYPING_MS = 800
const NOTICE_MS = 5_000
const SAVE_FAILED = 'Não deu para salvar. O quadro foi recarregado.'

/** Erros em que a mensagem do servidor explica melhor que o aviso geral. */
const SERVER_NOTICES = new Set([
  'board_item_limit',
  'board_link_limit',
  'board_photo_limit',
  'portrait_too_large',
  'unsupported_image',
])

/**
 * Peça como a tela a vê. `uid` não muda nunca: é o id do servidor nas peças que vieram de lá e um
 * número negativo nas criadas aqui, mesmo depois de o id de verdade chegar.
 */
export interface BoardPiece extends BoardItem {
  uid: number
  /** Com autor à mostra. Liga na hora; o nome (`author`) só entra quando o servidor responde. */
  signed: boolean
  /** Apareceu depois da primeira carga: entra com a queda e o alfinete. */
  fresh: boolean
  /** Versão do servidor que está na tela; `null` com mudança local por cima. */
  source: BoardItem | null
}

export interface BoardThread {
  uid: number
  /** `uid` das duas peças. */
  a: number
  b: number
  label: string
  source: BoardLink | null
}

export interface BoardState {
  status: 'loading' | 'ready' | 'missing' | 'failed'
  error: string
  pieces: BoardPiece[]
  threads: BoardThread[]
  canEdit: boolean
  notice: string | null
}

type TextPatch = Pick<BoardItemPatch, 'title' | 'body'>

interface Draft<T> {
  patch: T
  timer: number
}

const INITIAL: BoardState = {
  status: 'loading',
  error: '',
  pieces: [],
  threads: [],
  canEdit: false,
  notice: null,
}

/** Estado do quadro, busca periódica e gravações otimistas. */
export class BoardSync {
  private readonly campaignId: number
  private state: BoardState = INITIAL
  private listeners = new Set<() => void>()
  private onAuthError: (err: unknown) => boolean = () => false

  private pieces = new Map<number, BoardPiece>()
  private threads = new Map<number, BoardThread>()
  /** Última versão conhecida do servidor, por id de verdade. */
  private items = new Map<number, BoardItem>()
  private links = new Map<number, BoardLink>()
  /** Ids de verdade das peças e linhas criadas aqui, nos dois sentidos. */
  private itemIds = new Map<number, number>()
  private itemUids = new Map<number, number>()
  private linkIds = new Map<number, number>()
  private linkUids = new Map<number, number>()
  /** Apagados aqui: uma leitura atrasada não os traz de volta (id nunca é reaproveitado). */
  private goneItems = new Set<number>()
  private goneLinks = new Set<number>()

  /** Gravações em sequência, uma de cada vez, por peça (`i:`) e por linha (`l:`). */
  private lanes = new Map<string, { tail: Promise<void>; count: number }>()
  private patches = new Map<number, BoardItemPatch>()
  private drafts = new Map<number, Draft<TextPatch>>()
  private labelDrafts = new Map<number, Draft<string>>()
  /** Peças sendo arrastadas ou editadas aqui: a versão do servidor espera. */
  private holds = new Map<number, number>()
  /** Texto que cada peça em escrita tinha ao começar. */
  private openings = new Map<number, string>()
  private creating = 0
  private sequence = 0

  private rev = 0
  private running = false
  private pulling = false
  private again = false
  /** Leituras completas pedidas e atendidas. */
  private fullWanted = 1
  private fullDone = 0
  private failures = 0
  private pollTimer = 0
  private noticeTimer = 0

  constructor(campaignId: number) {
    this.campaignId = campaignId
  }

  getState = (): BoardState => this.state

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  start(onAuthError: (err: unknown) => boolean): void {
    this.onAuthError = onAuthError
    if (this.running) return
    this.running = true
    document.addEventListener('visibilitychange', this.onVisibility)
    window.addEventListener('pagehide', this.flushAll)
    this.poke()
  }

  stop(): void {
    this.running = false
    this.flushAll()
    document.removeEventListener('visibilitychange', this.onVisibility)
    window.removeEventListener('pagehide', this.flushAll)
    window.clearTimeout(this.pollTimer)
    window.clearTimeout(this.noticeTimer)
  }

  /** Aviso de revisão nova no servidor: consulta já, em vez de esperar a próxima vez. */
  catchUp(rev: number): void {
    if (rev > this.rev) this.poke()
  }

  // --- peças ---------------------------------------------------------------------------

  addItem(draft: BoardItemCreate): number {
    const uid = this.nextUid()
    const now = new Date().toISOString()
    this.pieces.set(uid, {
      uid,
      fresh: true,
      source: null,
      id: uid,
      kind: draft.kind,
      x: draft.x,
      y: draft.y,
      w: draft.w,
      rotation: draft.rotation,
      z: this.topZ() + 1,
      color: draft.color ?? '',
      title: draft.title ?? '',
      body: draft.body ?? '',
      author: '',
      signed: draft.signed ?? false,
      font: draft.font ?? '',
      bold: draft.bold ?? false,
      italic: draft.italic ?? false,
      underline: draft.underline ?? false,
      image_url: null,
      frame: '',
      crop: null,
      rev: 0,
      created_at: now,
      updated_at: now,
    })
    this.creating += 1
    this.push(`i:${uid}`, async () => {
      try {
        const out = await api.board.addItem(this.campaignId, draft)
        this.adoptItem(uid, out.item)
        this.adoptRev(out.rev)
      } catch (err) {
        this.dropPiece(uid)
        throw err
      } finally {
        this.creating -= 1
      }
    })
    this.emit()
    return uid
  }

  /** Envia a foto; a peça só aparece quando o servidor a devolve. Devolve o `uid`, ou `null` se falhou. */
  async addPhoto(file: Blob, place: BoardPhotoCreate): Promise<number | null> {
    try {
      const out = await api.board.addPhoto(this.campaignId, file, place)
      if (!this.items.has(out.item.id)) this.items.set(out.item.id, out.item)
      this.adoptRev(out.rev)
      this.settleAll()
      return out.item.id
    } catch (err) {
      this.fail(err)
      return null
    }
  }

  updateItem(uid: number, patch: BoardItemPatch): void {
    if (!this.applyLocal(uid, patch)) return
    this.queuePatch(uid, patch)
    this.emit()
  }

  /** Texto sendo digitado: aparece na hora e grava depois de uma pausa. */
  typeItem(uid: number, patch: TextPatch): void {
    if (!this.applyLocal(uid, patch)) return
    const draft = this.drafts.get(uid)
    if (draft) window.clearTimeout(draft.timer)
    this.drafts.set(uid, {
      patch: { ...draft?.patch, ...patch },
      timer: window.setTimeout(() => this.flushItem(uid), TYPING_MS),
    })
    this.emit()
  }

  removeItem(uid: number): void {
    const piece = this.pieces.get(uid)
    if (!piece) return
    const draft = this.drafts.get(uid)
    if (draft) window.clearTimeout(draft.timer)
    this.drafts.delete(uid)
    this.patches.delete(uid)

    const known = this.itemId(uid)
    if (known !== null) {
      this.goneItems.add(known)
      this.items.delete(known)
    }
    // As linhas que tocam a peça vão junto (o servidor faz o mesmo).
    const cut: number[] = []
    for (const thread of this.threads.values()) {
      if (thread.a !== uid && thread.b !== uid) continue
      const linkId = this.linkId(thread.uid)
      if (linkId !== null) {
        cut.push(linkId)
        this.goneLinks.add(linkId)
        this.links.delete(linkId)
      }
    }
    this.dropPiece(uid)

    this.push(`i:${uid}`, async () => {
      const id = this.itemId(uid)
      if (id === null) return
      try {
        const out = await api.board.removeItem(this.campaignId, id)
        this.adoptRev(out.rev)
      } catch (err) {
        if (err instanceof ApiError && err.code === 'board_item_not_found') return
        this.goneItems.delete(id)
        cut.forEach((linkId) => this.goneLinks.delete(linkId))
        throw err
      }
    })
    this.emit()
  }

  /** Sobe a peça na tela; a gravação vem com a posição, ao soltar. */
  raise(uid: number): void {
    const piece = this.pieces.get(uid)
    if (!piece) return
    const top = this.topZ()
    if (piece.z >= top && [...this.pieces.values()].filter((p) => p.z === top).length === 1) return
    this.pieces.set(uid, { ...piece, z: top + 1, source: null })
    this.emit()
  }

  hold(uid: number): void {
    this.holds.set(uid, (this.holds.get(uid) ?? 0) + 1)
  }

  release(uid: number): void {
    this.flushItem(uid)
    const left = (this.holds.get(uid) ?? 0) - 1
    if (left > 0) this.holds.set(uid, left)
    else this.holds.delete(uid)
    if (this.settlePiece(uid)) this.emit()
  }

  /** Escrita aberta na peça: o que chega dos outros espera até `endWriting`. */
  beginWriting(uid: number): void {
    this.openings.set(uid, this.pieces.get(uid)?.title ?? '')
    this.hold(uid)
  }

  /** Fecha a escrita e grava o que falta. Etiqueta deixada em branco volta ao texto que tinha. */
  endWriting(uid: number): void {
    const opening = this.openings.get(uid)
    this.openings.delete(uid)
    const piece = this.pieces.get(uid)
    if (piece?.kind === 'text' && !piece.title.trim() && opening?.trim()) {
      this.updateItem(uid, { title: opening })
    }
    this.release(uid)
  }

  // --- linhas --------------------------------------------------------------------------

  /** Liga duas peças; par já ligado devolve a linha que existe. */
  addLink(a: number, b: number): number | null {
    if (a === b || !this.pieces.has(a) || !this.pieces.has(b)) return null
    for (const thread of this.threads.values()) {
      if ((thread.a === a && thread.b === b) || (thread.a === b && thread.b === a)) return thread.uid
    }
    const uid = this.nextUid()
    this.threads.set(uid, { uid, a, b, label: '', source: null })
    this.creating += 1
    this.push(`l:${uid}`, async () => {
      try {
        // Peça recém-criada: espera a gravação dela entregar o id de verdade.
        await Promise.all([this.lanes.get(`i:${a}`)?.tail, this.lanes.get(`i:${b}`)?.tail])
        const aId = this.itemId(a)
        const bId = this.itemId(b)
        if (aId === null || bId === null || !this.pieces.has(a) || !this.pieces.has(b)) {
          this.threads.delete(uid)
          this.emit()
          return
        }
        const out = await api.board.addLink(this.campaignId, { a_id: aId, b_id: bId })
        this.adoptLink(uid, out.link)
        if (out.link.rev === out.rev) this.adoptRev(out.rev)
      } catch (err) {
        const alive = this.threads.delete(uid)
        this.emit()
        // A linha já tinha saído da tela (peça apagada no meio do caminho): nada a avisar.
        if (!alive && err instanceof ApiError && err.status === 404) return
        throw err
      } finally {
        this.creating -= 1
      }
    })
    this.emit()
    return uid
  }

  typeLink(uid: number, label: string): void {
    const thread = this.threads.get(uid)
    if (!thread) return
    this.threads.set(uid, { ...thread, label, source: null })
    const draft = this.labelDrafts.get(uid)
    if (draft) window.clearTimeout(draft.timer)
    this.labelDrafts.set(uid, {
      patch: label,
      timer: window.setTimeout(() => this.flushLink(uid), TYPING_MS),
    })
    this.emit()
  }

  flushLink = (uid: number): void => {
    const draft = this.labelDrafts.get(uid)
    if (!draft) return
    window.clearTimeout(draft.timer)
    this.labelDrafts.delete(uid)
    this.push(`l:${uid}`, async () => {
      const id = this.linkId(uid)
      if (id === null || !this.threads.has(uid)) return
      try {
        const out = await api.board.updateLink(this.campaignId, id, draft.patch.trim())
        this.keepLink(out.link)
        if (out.link.rev === out.rev) this.adoptRev(out.rev)
      } catch (err) {
        if (!this.threads.has(uid) && err instanceof ApiError && err.status === 404) return
        throw err
      }
    })
  }

  removeLink(uid: number): void {
    if (!this.threads.has(uid)) return
    const draft = this.labelDrafts.get(uid)
    if (draft) window.clearTimeout(draft.timer)
    this.labelDrafts.delete(uid)
    const known = this.linkId(uid)
    if (known !== null) {
      this.goneLinks.add(known)
      this.links.delete(known)
    }
    this.threads.delete(uid)
    this.push(`l:${uid}`, async () => {
      const id = this.linkId(uid)
      if (id === null) return
      try {
        const out = await api.board.removeLink(this.campaignId, id)
        this.adoptRev(out.rev)
      } catch (err) {
        if (err instanceof ApiError && err.code === 'board_link_not_found') return
        this.goneLinks.delete(id)
        throw err
      }
    })
    this.emit()
  }

  notify(text: string): void {
    window.clearTimeout(this.noticeTimer)
    this.noticeTimer = window.setTimeout(() => this.set({ notice: null }), NOTICE_MS)
    this.set({ notice: text })
  }

  // --- estado --------------------------------------------------------------------------

  private set(patch: Partial<BoardState>): void {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((fn) => fn())
  }

  private emit(): void {
    this.set({
      pieces: [...this.pieces.values()],
      threads: [...this.threads.values()].filter((t) => this.pieces.has(t.a) && this.pieces.has(t.b)),
    })
  }

  private nextUid(): number {
    this.sequence -= 1
    return this.sequence
  }

  private topZ(): number {
    let top = 0
    for (const piece of this.pieces.values()) top = Math.max(top, piece.z)
    return top
  }

  private itemId(uid: number): number | null {
    return uid > 0 ? uid : (this.itemIds.get(uid) ?? null)
  }

  private linkId(uid: number): number | null {
    return uid > 0 ? uid : (this.linkIds.get(uid) ?? null)
  }

  private itemUid(id: number): number {
    return this.itemUids.get(id) ?? id
  }

  private linkUid(id: number): number {
    return this.linkUids.get(id) ?? id
  }

  private applyLocal(uid: number, patch: BoardItemPatch): boolean {
    const piece = this.pieces.get(uid)
    if (!piece) return false
    const { front, signed, ...fields } = patch
    const next: BoardPiece = { ...piece, ...fields, source: null }
    if (signed !== undefined) {
      next.signed = signed
      if (!signed) next.author = ''
    }
    if (front) next.z = Math.max(piece.z, this.topZ())
    this.pieces.set(uid, next)
    return true
  }

  private dropPiece(uid: number): void {
    this.pieces.delete(uid)
    for (const thread of [...this.threads.values()]) {
      if (thread.a === uid || thread.b === uid) this.threads.delete(thread.uid)
    }
    this.emit()
  }

  /** Peça sem nada pendente aqui passa a valer como está no servidor. */
  private settlePiece(uid: number): boolean {
    const id = this.itemId(uid)
    const item = id === null ? undefined : this.items.get(id)
    if (!item) return false
    if (this.lanes.has(`i:${uid}`) || this.holds.has(uid) || this.drafts.has(uid)) return false
    const piece = this.pieces.get(uid)
    if (piece?.source === item) return false
    this.pieces.set(uid, {
      ...item,
      uid,
      signed: Boolean(item.author),
      fresh: piece ? piece.fresh : this.state.status === 'ready',
      source: item,
    })
    return true
  }

  private settleThread(uid: number): boolean {
    const id = this.linkId(uid)
    const link = id === null ? undefined : this.links.get(id)
    if (!link) return false
    if (this.lanes.has(`l:${uid}`) || this.labelDrafts.has(uid)) return false
    const thread = this.threads.get(uid)
    if (thread?.source === link) return false
    this.threads.set(uid, {
      uid,
      a: this.itemUid(link.a_id),
      b: this.itemUid(link.b_id),
      label: link.label,
      source: link,
    })
    return true
  }

  private settleAll(): void {
    for (const id of this.items.keys()) this.settlePiece(this.itemUid(id))
    for (const id of this.links.keys()) this.settleThread(this.linkUid(id))
    this.emit()
  }

  // --- gravação ------------------------------------------------------------------------

  private push(lane: string, job: () => Promise<void>): void {
    const current = this.lanes.get(lane)
    const entry = { tail: Promise.resolve(), count: (current?.count ?? 0) + 1 }
    entry.tail = (current?.tail ?? Promise.resolve())
      .then(job)
      .catch((err: unknown) => this.fail(err))
      .then(() => {
        const now = this.lanes.get(lane)
        if (!now) return
        now.count -= 1
        if (now.count > 0) return
        this.lanes.delete(lane)
        const uid = Number(lane.slice(2))
        if (lane.startsWith('i:') ? this.settlePiece(uid) : this.settleThread(uid)) this.emit()
      })
    this.lanes.set(lane, entry)
  }

  /** Junta mudanças seguidas da mesma peça enquanto a gravação anterior não sai. */
  private queuePatch(uid: number, patch: BoardItemPatch): void {
    const waiting = this.patches.get(uid)
    this.patches.set(uid, { ...waiting, ...patch })
    if (waiting) return
    this.push(`i:${uid}`, async () => {
      const body = this.patches.get(uid)
      this.patches.delete(uid)
      const id = this.itemId(uid)
      if (!body || id === null || !this.pieces.has(uid)) return
      try {
        const out = await api.board.updateItem(this.campaignId, id, body)
        this.keepItem(out.item)
        // O nome entra já, mesmo com a peça em escrita, que segura o resto da versão do servidor.
        const piece = this.pieces.get(uid)
        if (body.signed && piece?.signed && piece.author !== out.item.author) {
          this.pieces.set(uid, { ...piece, author: out.item.author })
          this.emit()
        }
        // Sem mudança de fato, o servidor devolve a revisão atual, que pode ser de outra pessoa.
        if (out.item.rev === out.rev) this.adoptRev(out.rev)
      } catch (err) {
        if (!this.pieces.has(uid) && err instanceof ApiError && err.status === 404) return
        throw err
      }
    })
  }

  private flushItem(uid: number): void {
    const draft = this.drafts.get(uid)
    if (!draft) return
    window.clearTimeout(draft.timer)
    this.drafts.delete(uid)
    const piece = this.pieces.get(uid)
    if (!piece) return
    const patch: TextPatch = { ...draft.patch }
    // A etiqueta não pode ficar sem texto: em branco não grava, e ao fechar volta o que estava salvo.
    if (piece.kind === 'text' && patch.title !== undefined && !patch.title.trim()) delete patch.title
    if (patch.title === undefined && patch.body === undefined) return
    this.queuePatch(uid, patch)
  }

  private flushAll = (): void => {
    for (const uid of [...this.drafts.keys()]) this.flushItem(uid)
    for (const uid of [...this.labelDrafts.keys()]) this.flushLink(uid)
  }

  private adoptItem(uid: number, item: BoardItem): void {
    this.itemIds.set(uid, item.id)
    this.itemUids.set(item.id, uid)
    const piece = this.pieces.get(uid)
    if (!piece) {
      // Apagada antes de o id chegar: a exclusão vem logo atrás.
      this.goneItems.add(item.id)
      return
    }
    this.pieces.delete(item.id)
    this.keepItem(item)
    this.pieces.set(uid, {
      ...piece,
      id: item.id,
      z: Math.max(piece.z, item.z),
      rev: item.rev,
      author: piece.signed ? item.author : '',
    })
    this.emit()
  }

  private adoptLink(uid: number, link: BoardLink): void {
    const thread = this.threads.get(uid)
    if (!thread) {
      this.linkIds.set(uid, link.id)
      this.goneLinks.add(link.id)
      return
    }
    this.linkIds.set(uid, link.id)
    this.linkUids.set(link.id, uid)
    this.threads.delete(link.id)
    this.keepLink(link)
    this.emit()
  }

  private keepItem(item: BoardItem): void {
    const known = this.items.get(item.id)
    if (this.goneItems.has(item.id) || (known && known.rev >= item.rev)) return
    this.items.set(item.id, item)
  }

  private keepLink(link: BoardLink): void {
    const known = this.links.get(link.id)
    if (this.goneLinks.has(link.id) || (known && known.rev >= link.rev)) return
    this.links.set(link.id, link)
  }

  private adoptRev(rev: number): void {
    if (rev === this.rev + 1) this.rev = rev
  }

  private fail(err: unknown): void {
    if (!this.running || this.onAuthError(err)) return
    if (err instanceof ApiError && err.code === 'campaign_not_found') {
      this.set({ status: 'missing' })
      return
    }
    this.notify(err instanceof ApiError && SERVER_NOTICES.has(err.code) ? err.message : SAVE_FAILED)
    this.fullWanted += 1
    this.poke()
  }

  // --- leitura -------------------------------------------------------------------------

  private onVisibility = (): void => {
    if (document.visibilityState === 'visible') this.poke()
    else this.flushAll()
  }

  private poke(): void {
    if (this.pulling) this.again = true
    else this.schedule(0)
  }

  private schedule(ms: number): void {
    window.clearTimeout(this.pollTimer)
    if (!this.running || this.state.status === 'missing') return
    this.pollTimer = window.setTimeout(() => void this.pull(), ms)
  }

  private async pull(): Promise<void> {
    if (!this.running || this.pulling) return
    // Aba escondida não busca; a volta dela chama de novo.
    if (document.visibilityState !== 'visible' && this.state.status === 'ready') return
    this.pulling = true
    this.again = false
    const wanted = this.fullWanted
    const since = this.fullDone < wanted ? 0 : this.rev
    let delay = POLL_MS
    try {
      const snapshot = await api.board.get(this.campaignId, since)
      this.failures = 0
      // Criação no meio do caminho: a leitura pode trazer a peça antes de ela ter id aqui.
      if (this.creating > 0) {
        delay = 500
      } else {
        this.merge(snapshot, since)
        if (since === 0) this.fullDone = wanted
      }
    } catch (err) {
      if (this.running && this.onAuthError(err)) return
      if (err instanceof ApiError && err.status === 404) {
        this.set({ status: 'missing' })
        return
      }
      this.failures += 1
      delay = Math.min(POLL_MAX_MS, POLL_MS * 2 ** this.failures)
      if (this.state.status === 'loading') {
        this.set({
          status: 'failed',
          error: err instanceof ApiError ? err.message : 'Não foi possível carregar o quadro.',
        })
      }
    } finally {
      this.pulling = false
      this.schedule(this.again ? 0 : delay)
    }
  }

  private merge(snapshot: BoardSnapshot, since: number): void {
    const { rev } = snapshot
    // O servidor voltou no tempo (banco restaurado): vale o que ele mandar.
    const rewound = since > rev
    if (snapshot.changed) {
      if (rewound) {
        this.items.clear()
        this.links.clear()
      }
      snapshot.items.forEach((item) => this.keepItem(item))
      snapshot.links.forEach((link) => this.keepLink(link))

      const liveItems = new Set(snapshot.item_ids)
      const liveLinks = new Set(snapshot.link_ids)
      // Mais nova que a leitura: foi criada aqui enquanto a resposta vinha.
      for (const [id, item] of this.items) {
        if (!liveItems.has(id) && item.rev <= rev) this.items.delete(id)
      }
      for (const [id, link] of this.links) {
        if (!liveLinks.has(id) && link.rev <= rev) this.links.delete(id)
      }
      for (const uid of [...this.pieces.keys()]) {
        const id = this.itemId(uid)
        if (id !== null && !this.items.has(id)) this.pieces.delete(uid)
      }
      for (const uid of [...this.threads.keys()]) {
        const id = this.linkId(uid)
        if (id !== null && !this.links.has(id)) this.threads.delete(uid)
      }
      this.settleAll()
    }
    if (rewound || rev > this.rev) this.rev = rev
    if (snapshot.changed || this.state.status !== 'ready') {
      this.set({
        status: 'ready',
        error: '',
        canEdit: snapshot.changed ? snapshot.can_edit : this.state.canEdit,
      })
    }
  }
}

/** Liga o quadro à tela: começa a buscar ao montar e para ao sair. */
export function useBoardSync(campaignId: number, onAuthError: (err: unknown) => boolean) {
  const [sync] = useState(() => new BoardSync(campaignId))
  useEffect(() => {
    sync.start(onAuthError)
    return () => sync.stop()
  }, [sync, onAuthError])
  const state = useSyncExternalStore(sync.subscribe, sync.getState)
  return { sync, state }
}
