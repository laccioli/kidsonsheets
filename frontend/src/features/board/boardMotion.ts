import { KIND_WIDTH } from './boardKinds'
import { Rope, STEP_MS } from './rope'
import type { BoardPiece, BoardThread } from './useBoardSync'

export const ZOOM_MIN = 0.3
export const ZOOM_MAX = 2
export const WIDTH_MIN = 120
export const WIDTH_MAX = 520
const LIMIT = 6_000
/** Altura do alfinete dentro da peça; é também o eixo do giro (`transform-origin` no CSS). */
const PIN_Y = 9
/** Distância entre os pontos do fundo com zoom 1. */
const DOT_PX = 26
const FRAME_MAX_MS = 32
const SWING_MAX = 9
const FALL_MS = 700
/** Abaixo deste zoom não dá para ler o que se escreve. */
const READ_ZOOM = 0.8
/** Folga em volta da linha do cursor. */
const CARET_GAP = 8
/** Marca do retângulo de seleção recém-aberto pelo dedo: maior que a ponta dele. */
const MARQUEE_MARK = 76
const MARQUEE_MIN = 10
const SVG_NS = 'http://www.w3.org/2000/svg'

export interface Point {
  x: number
  y: number
}

interface Camera extends Point {
  z: number
}

export interface Insets {
  top: number
  right: number
  bottom: number
  left: number
}

/** Peça de um arrasto e a distância dela até o ponteiro. */
export interface DragPart {
  uid: number
  dx: number
  dy: number
}

/** Várias peças na alça da moldura: como estavam no início e até onde o fator pode ir. */
export interface GroupHold {
  /** Canto de cima à esquerda da moldura: fica parado. */
  corner: Point
  parts: { uid: number; x: number; y: number; w: number }[]
  min: number
  max: number
}

interface Bounds {
  left: number
  top: number
  right: number
  bottom: number
}

interface RevealOptions {
  /** Aproxima se o quadro estiver afastado demais para ler. */
  closer?: boolean
  /** Linha do cursor na tela: é ela que fica à vista quando a peça não cabe inteira. */
  caret?: () => DOMRect | null
}

interface Body {
  uid: number
  el: HTMLElement | null
  x: number
  y: number
  w: number
  /** Onde a peça deve ficar; a diferença vira deslize. */
  tx: number
  ty: number
  tw: number
  /** Largura com que o tipo de peça nasce: a letra cresce na proporção `w / base`. */
  base: number
  rotation: number
  /** Balanço do papel no alfinete, em graus além da inclinação da peça. */
  swing: number
  swingSpeed: number
  /** Velocidade horizontal na tela, suavizada (px/ms). */
  pace: number
  lastX: number
  held: boolean
  shownW: number
}

interface RopeDom {
  /** Todos os traçados que desenham a mesma curva. */
  paths: SVGPathElement[]
  knots: SVGCircleElement[]
}

interface Strand {
  uid: number
  a: Body
  b: Body
  rope: Rope
  tilt: number
  lastMid: number
}

interface Falling {
  rope: Rope
  el: SVGGElement
  paths: SVGPathElement[]
  life: number
}

interface BoardLayers {
  view: HTMLElement
  world: HTMLElement
  ground: HTMLElement
  marquee: HTMLElement
}

/** Folga da moldura do grupo, em px da janela: passa por fora do contorno de cada peça. */
function groupPad(z: number): number {
  return 9 * z + 8
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function sameUids(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((uid, i) => uid === b[i])
}

/** Dois retângulos, um deles girado, se tocam? Procura um eixo em que fiquem separados. */
function touches(a: Point[], b: Point[], angle: number): boolean {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const axes = [
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: cos, y: sin },
    { x: -sin, y: cos },
  ]
  return axes.every((axis) => {
    const along = (p: Point) => p.x * axis.x + p.y * axis.y
    const onA = a.map(along)
    const onB = b.map(along)
    return Math.max(...onA) >= Math.min(...onB) && Math.max(...onB) >= Math.min(...onA)
  })
}

/**
 * Tudo o que se mexe no quadro: câmera, peças, balanço do papel e barbantes. Escreve direto nos
 * elementos, num único `requestAnimationFrame` que só fica ligado enquanto algo está em movimento.
 */
export class BoardMotion {
  private layers: BoardLayers | null = null
  private bodies = new Map<number, Body>()
  private lively = new Set<Body>()
  private strings = new Map<number, Strand>()
  private falling: Falling[] = []
  private pieceEls = new Map<number, HTMLElement>()
  private ropeDoms = new Map<number, RopeDom>()
  private tags = new Map<number, HTMLElement>()
  private looseLayer: SVGGElement | null = null
  private tetherPaths: SVGPathElement[] = []
  private tether: { from: number; rope: Rope; x: number; y: number } | null = null
  /** Peça destacada como destino do barbante solto. */
  private aimed: HTMLElement | null = null

  private camera: Camera = { x: 0, y: 0, z: 1 }
  private goal: Camera | null = null
  private cameraDirty = false
  private size = { w: 0, h: 0 }
  private opened = false
  private crispTimer = 0

  private float: { kind: 'piece' | 'thread'; uids: number[]; el: HTMLElement; w: number; h: number } | null = null
  /** Camada dos ponteiros das outras pessoas e o zoom que ela já conhece. */
  private cursors: { el: HTMLElement; z: number } | null = null
  /** Etiquetas de quem está mexendo em cada peça, e o zoom em que foram escritas. */
  private badges = new Map<number, HTMLElement>()
  private badgeZ = 0
  /** Moldura das peças selecionadas juntas. */
  private group: { uids: number[]; el: HTMLElement } | null = null
  /** Retângulo de seleção, em px da janela. */
  private marquee: { from: Point; to: Point; touch: boolean } | null = null
  /** Altura coberta pelo teclado do celular. */
  private keyboard = 0

  private raf = 0
  private last = 0
  private spare = 0
  private running = false
  private calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

  private get calm(): boolean {
    return this.calmQuery.matches
  }

  // --- ciclo de vida ---------------------------------------------------------------------

  start(layers: BoardLayers): () => void {
    this.layers = layers
    this.running = true
    const { view } = layers
    this.size = { w: view.clientWidth, h: view.clientHeight }
    if (!this.opened) this.camera = { x: this.size.w / 2, y: this.size.h / 2, z: 1 }
    this.writeCamera()
    this.writeCrisp()

    const observer = new ResizeObserver(() => {
      const w = view.clientWidth
      const h = view.clientHeight
      if (w === this.size.w && h === this.size.h) return
      // Girar o celular mantém o centro no lugar.
      this.camera.x += (w - this.size.w) / 2
      this.camera.y += (h - this.size.h) / 2
      this.goal = null
      this.size = { w, h }
      this.touchCamera()
    })
    observer.observe(view)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.wake()

    return () => {
      this.running = false
      observer.disconnect()
      document.removeEventListener('visibilitychange', this.onVisibility)
      window.clearTimeout(this.crispTimer)
      this.sleep()
    }
  }

  private onVisibility = (): void => {
    if (document.hidden) this.sleep()
    else this.wake()
  }

  private wake(): void {
    if (this.raf || !this.running || document.hidden) return
    this.raf = requestAnimationFrame(this.frame)
  }

  private sleep(): void {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.last = 0
    this.spare = 0
  }

  // --- elementos -------------------------------------------------------------------------

  attachPiece(uid: number, el: HTMLElement): () => void {
    this.pieceEls.set(uid, el)
    const body = this.bodies.get(uid)
    if (body) {
      body.el = el
      body.shownW = -1
      this.writeBody(body)
    }
    return () => {
      if (this.pieceEls.get(uid) !== el) return
      this.pieceEls.delete(uid)
      const current = this.bodies.get(uid)
      if (current) current.el = null
    }
  }

  attachRope(uid: number, dom: RopeDom): () => void {
    this.ropeDoms.set(uid, dom)
    this.writeString(this.strings.get(uid))
    return () => {
      if (this.ropeDoms.get(uid) === dom) this.ropeDoms.delete(uid)
    }
  }

  attachTag(uid: number, el: HTMLElement): () => void {
    this.tags.set(uid, el)
    this.writeString(this.strings.get(uid))
    return () => {
      if (this.tags.get(uid) === el) this.tags.delete(uid)
    }
  }

  attachLoose(layer: SVGGElement, tether: SVGPathElement[]): () => void {
    this.looseLayer = layer
    this.tetherPaths = tether
    return () => {
      this.falling.forEach((f) => f.el.remove())
      this.falling = []
      this.looseLayer = null
      this.tetherPaths = []
    }
  }

  element(uid: number): HTMLElement | null {
    return this.pieceEls.get(uid) ?? null
  }

  /** Barra que acompanha uma ou mais peças, ou um barbante. */
  attachFloat(kind: 'piece' | 'thread', uids: number[], el: HTMLElement): () => void {
    this.float = { kind, uids, el, w: el.offsetWidth, h: el.offsetHeight }
    this.writeFloat()
    return () => {
      if (this.float?.el === el) this.float = null
    }
  }

  /** Ponteiros dentro do mundo: andam com ele, e com o zoom à mão ficam sempre do mesmo tamanho. */
  attachCursors(el: HTMLElement): () => void {
    this.cursors = { el, z: 0 }
    this.writeCursors()
    return () => {
      if (this.cursors?.el === el) this.cursors = null
    }
  }

  /** Etiqueta presa na peça: fica reta e do mesmo tamanho, com qualquer inclinação e zoom. */
  attachBadge(uid: number, el: HTMLElement): () => void {
    this.badges.set(uid, el)
    this.badgeZ = 0
    this.writeBadges()
    return () => {
      if (this.badges.get(uid) === el) this.badges.delete(uid)
    }
  }

  /** Moldura em volta de várias peças; acompanha também o papel que muda de altura sozinho. */
  attachGroup(uids: number[], el: HTMLElement): () => void {
    this.group = { uids, el }
    this.writeGroup()
    const observer = new ResizeObserver(() => this.writeGroup())
    for (const uid of uids) {
      const piece = this.pieceEls.get(uid)
      if (piece) observer.observe(piece)
    }
    return () => {
      observer.disconnect()
      if (this.group?.el === el) this.group = null
    }
  }

  setKeyboard(height: number): void {
    this.keyboard = height
    this.writeFloat()
  }

  // --- quadro ----------------------------------------------------------------------------

  /** Recebe o estado do quadro: o que mudou de lugar desliza, o que sumiu solta os barbantes. */
  sync(pieces: BoardPiece[], threads: BoardThread[]): void {
    const alive = new Set<number>()
    for (const piece of pieces) {
      alive.add(piece.uid)
      const body = this.bodies.get(piece.uid)
      if (!body) {
        const created: Body = {
          uid: piece.uid,
          el: this.pieceEls.get(piece.uid) ?? null,
          x: piece.x,
          y: piece.y,
          w: piece.w,
          tx: piece.x,
          ty: piece.y,
          tw: piece.w,
          base: KIND_WIDTH[piece.kind],
          rotation: piece.rotation,
          swing: 0,
          swingSpeed: 0,
          pace: 0,
          lastX: piece.x,
          held: false,
          shownW: -1,
        }
        this.bodies.set(piece.uid, created)
        this.writeBody(created)
        continue
      }
      if (body.rotation !== piece.rotation) {
        // A inclinação nova chega balançando.
        body.swing = clamp(body.swing + body.rotation - piece.rotation, -24, 24)
        body.rotation = piece.rotation
        this.stir(body)
      }
      if (body.held) continue
      if (body.tx !== piece.x || body.ty !== piece.y || body.tw !== piece.w) {
        body.tx = piece.x
        body.ty = piece.y
        body.tw = piece.w
        this.stir(body)
      }
    }
    for (const body of [...this.bodies.values()]) {
      if (alive.has(body.uid)) continue
      this.bodies.delete(body.uid)
      this.lively.delete(body)
    }

    const tied = new Set<number>()
    for (const thread of threads) {
      const a = this.bodies.get(thread.a)
      const b = this.bodies.get(thread.b)
      if (!a || !b) continue
      tied.add(thread.uid)
      const known = this.strings.get(thread.uid)
      if (known && ((known.a === a && known.b === b) || (known.a === b && known.b === a))) continue
      const rope = new Rope(a.x + a.w / 2, a.y + PIN_Y, b.x + b.w / 2, b.y + PIN_Y, !this.opened || this.calm)
      const string: Strand = { uid: thread.uid, a, b, rope, tilt: 0, lastMid: rope.midX }
      this.strings.set(thread.uid, string)
      this.writeString(string)
    }
    for (const string of [...this.strings.values()]) {
      if (tied.has(string.uid)) continue
      this.strings.delete(string.uid)
      this.snap(string)
    }

    if (!this.opened) {
      this.opened = true
      this.fit(false)
    }
    this.wake()
  }

  /** Barbante cortado: cada metade cai do seu alfinete e some. Peça que saiu solta a ponta dela. */
  private snap(string: Strand): void {
    if (!this.opened || this.calm || !this.looseLayer) return
    const el = document.createElementNS(SVG_NS, 'g')
    const d = string.rope.path()
    // O mesmo traço do barbante inteiro: tinta por baixo, vermelho por cima.
    const paths = ['kob-board-string-shadow', 'kob-board-string-core'].map((name) => {
      const path = document.createElementNS(SVG_NS, 'path')
      path.setAttribute('class', name)
      path.setAttribute('d', d)
      el.appendChild(path)
      return path
    })
    this.looseLayer.appendChild(el)
    string.rope.release(!this.bodies.has(string.a.uid), !this.bodies.has(string.b.uid))
    this.falling.push({ rope: string.rope, el, paths, life: FALL_MS })
  }

  private stir(body: Body): void {
    this.lively.add(body)
    this.wake()
  }

  // --- arrastar e redimensionar ------------------------------------------------------------

  box(uid: number): { x: number; y: number; w: number; rotation: number } | null {
    const body = this.bodies.get(uid)
    return body ? { x: body.x, y: body.y, w: body.w, rotation: body.rotation } : null
  }

  grab(uid: number): void {
    const body = this.bodies.get(uid)
    if (!body) return
    body.held = true
    body.lastX = body.x
    this.stir(body)
  }

  /** Pega as peças de um arrasto que começou em `world`; as que já saíram do quadro ficam de fora. */
  grabAll(uids: number[], world: Point): DragPart[] {
    return uids.flatMap((uid) => {
      const body = this.bodies.get(uid)
      if (!body) return []
      this.grab(uid)
      return [{ uid, dx: world.x - body.x, dy: world.y - body.y }]
    })
  }

  /** Alguma destas peças está na mão de um gesto? */
  holding(uids: number[]): boolean {
    return uids.some((uid) => this.bodies.get(uid)?.held)
  }

  /**
   * Leva as peças juntas. Quando uma chega ao limite do quadro, todas param: a distância não muda.
   * Devolve o ponto até onde deu para ir.
   */
  dragTo(parts: DragPart[], world: Point): Point | null {
    const held = parts.filter((part) => this.bodies.get(part.uid)?.held)
    if (held.length === 0) return null
    const xs = held.map((part) => part.dx)
    const ys = held.map((part) => part.dy)
    const x = clamp(world.x, Math.max(...xs) - LIMIT, Math.min(...xs) + LIMIT)
    const y = clamp(world.y, Math.max(...ys) - LIMIT, Math.min(...ys) + LIMIT)
    for (const part of held) {
      const body = this.bodies.get(part.uid)
      if (!body) continue
      body.x = x - part.dx
      body.y = y - part.dy
    }
    this.wake()
    return { x, y }
  }

  resizeTo(uid: number, w: number): void {
    const body = this.bodies.get(uid)
    if (!body?.held) return
    body.w = clamp(w, WIDTH_MIN, WIDTH_MAX)
    this.wake()
  }

  /** Pega as peças pela alça da moldura. O fator para quando a primeira chegar a um limite. */
  grabGroup(uids: number[]): GroupHold | null {
    const box = this.bounds(uids)
    if (!box) return null
    const corner = { x: box.left, y: box.top }
    let min = 0
    let max = Infinity
    const parts = uids.flatMap((uid) => {
      const body = this.bodies.get(uid)
      if (!body) return []
      this.grab(uid)
      const { x, y, w } = body
      min = Math.max(min, WIDTH_MIN / w)
      max = Math.min(max, WIDTH_MAX / w)
      for (const [from, gap] of [
        [corner.x, x - corner.x],
        [corner.y, y - corner.y],
      ]) {
        if (gap === 0) continue
        const ends = [(-LIMIT - from) / gap, (LIMIT - from) / gap]
        min = Math.max(min, Math.min(...ends))
        max = Math.min(max, Math.max(...ends))
      }
      return [{ uid, x, y, w }]
    })
    return { corner, parts, min: Math.min(1, min), max: Math.max(1, max) }
  }

  /** Aumenta ou diminui todas pelo mesmo fator, e a distância entre elas junto. */
  scaleTo({ corner, parts, min, max }: GroupHold, factor: number): void {
    const s = clamp(factor, min, max)
    for (const { uid, x, y, w } of parts) {
      const body = this.bodies.get(uid)
      if (!body?.held) continue
      body.x = corner.x + (x - corner.x) * s
      body.y = corner.y + (y - corner.y) * s
      body.w = w * s
    }
    this.wake()
  }

  /** Solta a peça onde está e devolve a posição a gravar. */
  letGo(uid: number): { x: number; y: number; w: number } | null {
    const body = this.bodies.get(uid)
    if (!body) return null
    body.x = Math.round(body.x * 10) / 10
    body.y = Math.round(body.y * 10) / 10
    body.w = Math.round(body.w * 10) / 10
    body.tx = body.x
    body.ty = body.y
    body.tw = body.w
    body.held = false
    this.stir(body)
    return { x: body.x, y: body.y, w: body.w }
  }

  /** Desiste do gesto: a peça desliza de volta. */
  putBack(uid: number): void {
    const body = this.bodies.get(uid)
    if (!body) return
    body.held = false
    this.stir(body)
  }

  // --- retângulo de seleção ----------------------------------------------------------------

  /** Estica o retângulo entre dois pontos da janela; `null` recolhe. */
  setMarquee(from: Point | null, to: Point | null = from, touch = false): void {
    this.marquee = from && to ? { from, to, touch } : null
    if (this.marquee) this.wake()
    else this.layers?.marquee.removeAttribute('data-on')
  }

  /** Peças que o retângulo toca, contando a inclinação do papel. */
  piecesIn(from: Point, to: Point): number[] {
    const a = this.toWorld({ x: Math.min(from.x, to.x), y: Math.min(from.y, to.y) })
    const b = this.toWorld({ x: Math.max(from.x, to.x), y: Math.max(from.y, to.y) })
    const area = [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }]
    const found: number[] = []
    for (const body of this.bodies.values()) {
      if (touches(this.corners(body), area, (body.rotation * Math.PI) / 180)) found.push(body.uid)
    }
    return found
  }

  /** Os quatro cantos do papel, com a inclinação e sem o balanço. */
  private corners(body: Body): Point[] {
    const angle = (body.rotation * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const half = body.w / 2
    const h = body.el?.offsetHeight || body.w
    return [
      [-half, -PIN_Y],
      [half, -PIN_Y],
      [half, h - PIN_Y],
      [-half, h - PIN_Y],
    ].map(([x, y]) => ({
      x: body.x + half + x * cos - y * sin,
      y: body.y + PIN_Y + x * sin + y * cos,
    }))
  }

  /** Retângulo que envolve as peças, em px do quadro. */
  private bounds(uids: number[]): Bounds | null {
    const points = uids.flatMap((uid) => {
      const body = this.bodies.get(uid)
      return body ? this.corners(body) : []
    })
    if (points.length === 0) return null
    const xs = points.map((p) => p.x)
    const ys = points.map((p) => p.y)
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) }
  }

  // --- barbante de ligação -----------------------------------------------------------------

  /** Barbante solto do alfinete da origem até o cursor; `null` recolhe. */
  setTether(from: number | null): void {
    if (from === null) {
      this.aim(null)
      if (!this.tether) return
      this.tether = null
      this.tetherPaths.forEach((path) => path.setAttribute('d', ''))
      return
    }
    if (this.tether?.from === from) return
    const body = this.bodies.get(from)
    if (!body) return
    this.aim(null)
    const x = body.x + body.w / 2
    const y = body.y + PIN_Y
    this.tether = { from, x, y, rope: new Rope(x, y, x, y, true) }
  }

  /** Peça de onde sai o barbante solto. */
  get tetherFrom(): number | null {
    return this.tether?.from ?? null
  }

  moveTether(world: Point): void {
    if (!this.tether) return
    this.tether.x = world.x
    this.tether.y = world.y
    this.wake()
  }

  /** Destaca a peça que vai receber o barbante; só vale com ele solto e nunca para a origem. */
  aim(uid: number | null): void {
    const el = this.tether && uid !== null && uid !== this.tether.from ? this.element(uid) : null
    if (el === this.aimed) return
    this.aimed?.removeAttribute('data-link-target')
    el?.setAttribute('data-link-target', 'true')
    this.aimed = el
  }

  // --- câmera ----------------------------------------------------------------------------

  toWorld(p: Point): Point {
    return { x: (p.x - this.camera.x) / this.camera.z, y: (p.y - this.camera.y) / this.camera.z }
  }

  /** Ponto da tela (`clientX`, `clientY`) em px do quadro. */
  worldAt(clientX: number, clientY: number): Point {
    const rect = this.layers?.view.getBoundingClientRect()
    return this.toWorld({ x: clientX - (rect?.left ?? 0), y: clientY - (rect?.top ?? 0) })
  }

  /** Centro da janela, em px do quadro. */
  center(): Point {
    return this.toWorld({ x: this.size.w / 2, y: this.size.h / 2 })
  }

  panBy(dx: number, dy: number): void {
    this.goal = null
    this.camera.x += dx
    this.camera.y += dy
    this.touchCamera()
  }

  /** Zoom que mantém parado o ponto `from`, levado até `to` (pinça que também anda). */
  zoomAt(from: Point, factor: number, to: Point = from): void {
    this.goal = null
    const { x, y, z } = this.camera
    const next = clamp(z * factor, ZOOM_MIN, ZOOM_MAX)
    this.camera = {
      x: to.x - ((from.x - x) / z) * next,
      y: to.y - ((from.y - y) / z) * next,
      z: next,
    }
    this.touchCamera()
  }

  /** Botões de zoom: pelo centro da janela, deslizando. */
  zoomStep(factor: number): void {
    const from = this.goal ?? this.camera
    const z = clamp(from.z * factor, ZOOM_MIN, ZOOM_MAX)
    const cx = this.size.w / 2
    const cy = this.size.h / 2
    this.glideTo({ x: cx - ((cx - from.x) / from.z) * z, y: cy - ((cy - from.y) / from.z) * z, z })
  }

  stopGlide(): void {
    this.goal = null
  }

  /** Enquadra todas as peças; com o quadro vazio, zoom 1 no centro. */
  fit(glide = true): void {
    const { w, h } = this.size
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    for (const body of this.bodies.values()) {
      left = Math.min(left, body.tx)
      top = Math.min(top, body.ty)
      right = Math.max(right, body.tx + body.tw)
      bottom = Math.max(bottom, body.ty + (body.el?.offsetHeight || body.tw))
    }
    if (left === Infinity) {
      this.glideTo({ x: w / 2, y: h / 2, z: 1 }, glide)
      return
    }
    // Folga para as barras de cima e de baixo e para o papel inclinado.
    const area = { left: 32, top: 84, right: w - 32, bottom: h - 116 }
    const z = clamp(
      Math.min((area.right - area.left) / (right - left), (area.bottom - area.top) / (bottom - top)),
      ZOOM_MIN,
      1,
    )
    this.glideTo(
      {
        x: (area.left + area.right) / 2 - ((left + right) / 2) * z,
        y: (area.top + area.bottom) / 2 - ((top + bottom) / 2) * z,
        z,
      },
      glide,
    )
  }

  /** Anda o mínimo para a peça caber na parte livre da janela. */
  reveal(uid: number, insets: Insets, { closer = false, caret }: RevealOptions = {}): void {
    const body = this.bodies.get(uid)
    // Peça na mão (arrasto, alça): quem manda é o gesto.
    if (!body || body.held) return
    const minX = insets.left
    const minY = insets.top
    const maxX = this.size.w - insets.right
    const maxY = this.size.h - insets.bottom
    const tall = body.el?.offsetHeight || body.tw

    const now = this.goal ?? this.camera
    const z = closer && now.z < READ_ZOOM ? clamp((maxX - minX) / body.tw, now.z, 1) : now.z
    // Aproximar mantém o centro da peça no lugar.
    const from = {
      x: now.x + (body.tx + body.tw / 2) * (now.z - z),
      y: now.y + (body.ty + tall / 2) * (now.z - z),
      z,
    }
    const left = from.x + body.tx * z
    const top = from.y + body.ty * z
    const right = left + body.tw * z
    const bottom = top + tall * z
    // Peça maior que o espaço: vale o canto de cima, ou a linha do cursor.
    const dx = left < minX || right - left > maxX - minX ? minX - left : right > maxX ? maxX - right : 0
    let dy = top < minY || bottom - top > maxY - minY ? minY - top : bottom > maxY ? maxY - bottom : 0
    if (caret && bottom - top > maxY - minY) {
      const line = this.lineAt(body, caret, from)
      if (line) dy = line.top < minY ? minY - line.top : line.bottom > maxY ? maxY - line.bottom : 0
    }
    if (Math.abs(dx) + Math.abs(dy) < 1 && z === now.z) return
    this.glideTo({ x: from.x + dx, y: from.y + dy, z })
  }

  /** Onde a linha do cursor vai aparecer com a câmera em `to`, medida a partir do alfinete. */
  private lineAt(body: Body, caret: () => DOMRect | null, to: Camera): { top: number; bottom: number } | null {
    if (!this.layers) return null
    // O retângulo vem da tela: ela precisa estar em dia com a câmera.
    if (this.cameraDirty) this.writeCamera()
    const rect = caret()
    if (!rect) return null
    const { camera } = this
    const pinNow = this.layers.view.getBoundingClientRect().top + camera.y + (body.y + PIN_Y) * camera.z
    const pinThen = to.y + (body.ty + PIN_Y) * to.z
    const scale = to.z / camera.z
    return {
      top: pinThen + (rect.top - pinNow) * scale - CARET_GAP,
      bottom: pinThen + (rect.bottom - pinNow) * scale + CARET_GAP,
    }
  }

  private glideTo(goal: Camera, glide = true): void {
    if (glide && !this.calm) {
      this.goal = goal
      this.wake()
      return
    }
    this.goal = null
    this.camera = goal
    this.writeCamera()
    this.writeCrisp()
    this.writeSelection()
  }

  private touchCamera(): void {
    this.cameraDirty = true
    this.wake()
  }

  // --- laço ------------------------------------------------------------------------------

  private frame = (now: number): void => {
    this.raf = 0
    const dt = this.last ? clamp(now - this.last, 1, FRAME_MAX_MS) : 1000 / 60
    this.last = now
    this.spare += dt
    const steps = Math.floor(this.spare / STEP_MS)
    this.spare -= steps * STEP_MS

    if (this.goal) this.glideCamera(dt)
    for (const body of this.lively) this.moveBody(body, dt, steps)

    let busy = this.lively.size > 0 || this.goal !== null
    for (const string of this.strings.values()) {
      if (this.moveString(string, steps)) busy = true
    }
    if (this.moveTetherRope(steps)) busy = true
    if (this.moveFalling(dt, steps)) busy = true

    if (this.cameraDirty) this.writeCamera()
    this.writeSelection()
    this.writeMarquee()

    if (busy) {
      this.wake()
    } else {
      this.last = 0
      this.spare = 0
    }
  }

  private glideCamera(dt: number): void {
    const goal = this.goal
    if (!goal) return
    const k = 1 - Math.exp(-dt / 95)
    const { x, y, z } = this.camera
    const near = Math.abs(goal.x - x) + Math.abs(goal.y - y) < 0.5 && Math.abs(goal.z - z) < 0.001
    if (near) {
      this.camera = goal
      this.goal = null
    } else {
      this.camera = { x: x + (goal.x - x) * k, y: y + (goal.y - y) * k, z: z + (goal.z - z) * k }
    }
    this.cameraDirty = true
  }

  private moveBody(body: Body, dt: number, steps: number): void {
    const calm = this.calm
    let settled = false
    if (!body.held) {
      const k = calm ? 1 : 1 - Math.exp(-dt / 90)
      body.x += (body.tx - body.x) * k
      body.y += (body.ty - body.y) * k
      body.w += (body.tw - body.w) * k
      const left = Math.abs(body.tx - body.x) + Math.abs(body.ty - body.y) + Math.abs(body.tw - body.w)
      if (left < 0.4) {
        body.x = body.tx
        body.y = body.ty
        body.w = body.tw
        settled = true
      }
    }

    if (calm) {
      body.swing = 0
      body.swingSpeed = 0
      body.pace = 0
    } else {
      const speed = ((body.x - body.lastX) / dt) * this.camera.z
      body.pace += (speed - body.pace) * 0.35
      // Indo para a direita, a barra do papel fica para trás (giro horário no alfinete).
      const lean = clamp(body.pace * 8, -SWING_MAX, SWING_MAX)
      // Na mão o papel acompanha; solto, balança duas ou três vezes.
      const stiffness = body.held ? 130 : 105
      const friction = body.held ? 11 : 3.6
      const s = STEP_MS / 1000
      for (let i = 0; i < steps; i += 1) {
        body.swingSpeed += (-stiffness * (body.swing - lean) - friction * body.swingSpeed) * s
        body.swing += body.swingSpeed * s
      }
    }
    body.lastX = body.x

    const quiet =
      Math.abs(body.swing) < 0.04 && Math.abs(body.swingSpeed) < 0.5 && Math.abs(body.pace) < 0.004
    if (settled && quiet) {
      body.swing = 0
      body.swingSpeed = 0
      body.pace = 0
      this.lively.delete(body)
    }
    this.writeBody(body)
  }

  private moveString(string: Strand, steps: number): boolean {
    const { a, b, rope } = string
    const moved = rope.follow(a.x + a.w / 2, a.y + PIN_Y, b.x + b.w / 2, b.y + PIN_Y)
    if (this.calm) {
      if (moved || !rope.asleep) {
        rope.hang()
        string.tilt = 0
        this.writeString(string)
      }
      return false
    }
    if (rope.asleep) return false
    if (steps > 0) {
      for (let i = 0; i < steps; i += 1) rope.step()
      rope.endFrame()
      const mid = rope.midX
      const lean = clamp(((mid - string.lastMid) / (steps * STEP_MS)) * 42, -28, 28)
      string.lastMid = mid
      string.tilt = rope.asleep ? 0 : string.tilt + (lean - string.tilt) * 0.2
    }
    this.writeString(string)
    return !rope.asleep
  }

  private moveTetherRope(steps: number): boolean {
    const tether = this.tether
    if (!tether) return false
    const body = this.bodies.get(tether.from)
    if (!body) {
      this.setTether(null)
      return false
    }
    const moved = tether.rope.follow(body.x + body.w / 2, body.y + PIN_Y, tether.x, tether.y)
    if (this.calm) {
      if (moved) tether.rope.hang()
    } else if (tether.rope.asleep) {
      return false
    } else if (steps > 0) {
      for (let i = 0; i < steps; i += 1) tether.rope.step()
      tether.rope.endFrame()
    }
    const d = tether.rope.path()
    this.tetherPaths.forEach((path) => path.setAttribute('d', d))
    return !tether.rope.asleep
  }

  private moveFalling(dt: number, steps: number): boolean {
    if (this.falling.length === 0) return false
    this.falling = this.falling.filter((f) => {
      f.life -= dt
      if (f.life <= 0) {
        f.el.remove()
        return false
      }
      for (let i = 0; i < steps; i += 1) f.rope.step()
      const d = f.rope.path()
      f.paths.forEach((path) => path.setAttribute('d', d))
      f.el.style.opacity = String(Math.min(1, f.life / 350))
      return true
    })
    return this.falling.length > 0
  }

  // --- escrita nos elementos ---------------------------------------------------------------

  private writeBody(body: Body): void {
    const { el } = body
    if (!el) return
    el.style.transform = `translate(${body.x.toFixed(2)}px, ${body.y.toFixed(2)}px) rotate(${(body.rotation + body.swing).toFixed(3)}deg)`
    this.writeBadge(body)
    if (body.shownW !== body.w) {
      body.shownW = body.w
      el.style.width = `${body.w.toFixed(1)}px`
      // A letra e as margens do papel saem daqui: crescem junto, também no meio do arrasto.
      el.style.setProperty('--kob-board-k', (body.w / body.base).toFixed(4))
    }
  }

  private writeString(string: Strand | undefined): void {
    if (!string) return
    const { a, b, rope } = string
    const dom = this.ropeDoms.get(string.uid)
    if (dom) {
      const d = rope.path()
      for (const path of dom.paths) path.setAttribute('d', d)
      dom.knots.forEach((knot, i) => {
        const body = i === 0 ? a : b
        knot.setAttribute('cx', (body.x + body.w / 2).toFixed(1))
        knot.setAttribute('cy', (body.y + PIN_Y).toFixed(1))
      })
    }
    const tag = this.tags.get(string.uid)
    if (tag) {
      tag.style.transform = `translate(${rope.midX.toFixed(1)}px, ${rope.midY.toFixed(1)}px) rotate(${string.tilt.toFixed(2)}deg)`
    }
  }

  private writeCamera(): void {
    this.cameraDirty = false
    if (!this.layers) return
    const { world, ground } = this.layers
    const { x, y, z } = this.camera
    world.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${z.toFixed(4)})`
    this.writeCursors()
    this.writeBadges()
    ground.style.backgroundPosition = `${x.toFixed(2)}px ${y.toFixed(2)}px`
    ground.style.backgroundSize = `${(DOT_PX * z).toFixed(2)}px ${(DOT_PX * z).toFixed(2)}px`
    // Só durante o gesto: com a camada própria o quadro anda liso; sem ela o texto volta a ficar nítido.
    world.style.willChange = 'transform'
    window.clearTimeout(this.crispTimer)
    this.crispTimer = window.setTimeout(this.writeCrisp, 180)
  }

  private writeBadges(): void {
    if (this.badges.size === 0 || this.badgeZ === this.camera.z) return
    this.badgeZ = this.camera.z
    for (const uid of this.badges.keys()) {
      const body = this.bodies.get(uid)
      if (body) this.writeBadge(body)
    }
  }

  /** Desfaz o giro, o balanço e o zoom da peça. */
  private writeBadge(body: Body): void {
    const badge = this.badges.get(body.uid)
    if (!badge) return
    const angle = body.rotation + body.swing
    badge.style.transform = `rotate(${(-angle).toFixed(3)}deg) scale(${(1 / this.camera.z).toFixed(4)})`
  }

  /** Só nesta camada: no mundo inteiro, a variável ao vivo refaria o estilo de todas as peças. */
  private writeCursors(): void {
    const { cursors, camera } = this
    if (!cursors || cursors.z === camera.z) return
    cursors.z = camera.z
    cursors.el.style.setProperty('--kob-board-zoom', camera.z.toFixed(4))
  }

  /** Zoom parado: devolve a nitidez e corrige os tamanhos que não acompanham o zoom. */
  private writeCrisp = (): void => {
    if (!this.layers) return
    const { world } = this.layers
    world.style.willChange = 'auto'
    world.style.setProperty('--kob-board-z', this.camera.z.toFixed(3))
  }

  private writeMarquee(): void {
    const el = this.layers?.marquee
    if (!this.marquee || !el) return
    const { from, to, touch } = this.marquee
    let x = Math.min(from.x, to.x)
    let y = Math.min(from.y, to.y)
    let w = Math.abs(to.x - from.x)
    let h = Math.abs(to.y - from.y)
    // O dedo cobre um retângulo que acabou de abrir: até ele andar, aparece uma marca em volta.
    const mark = touch && Math.max(w, h) < MARQUEE_MIN
    if (mark) {
      x = from.x - MARQUEE_MARK / 2
      y = from.y - MARQUEE_MARK / 2
      w = MARQUEE_MARK
      h = MARQUEE_MARK
    }
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    el.style.width = `${w.toFixed(1)}px`
    el.style.height = `${h.toFixed(1)}px`
    el.toggleAttribute('data-mark', mark)
    el.toggleAttribute('data-on', true)
  }

  /** Barra e moldura no mesmo quadro: mede as peças uma vez só, antes de escrever nas duas. */
  private writeSelection(): void {
    const { float, group } = this
    const box = group ? this.bounds(group.uids) : null
    this.writeFloat(float && group && sameUids(float.uids, group.uids) ? box : undefined)
    this.writeGroup(box)
  }

  /** `known`: limites das peças, se já foram medidos neste quadro. */
  private writeGroup(known?: Bounds | null): void {
    if (!this.group) return
    const { uids, el } = this.group
    const box = known === undefined ? this.bounds(uids) : known
    el.toggleAttribute('data-on', box !== null)
    if (!box) return
    const { x, y, z } = this.camera
    const pad = groupPad(z)
    el.style.transform = `translate(${(x + box.left * z - pad).toFixed(1)}px, ${(y + box.top * z - pad).toFixed(1)}px)`
    el.style.width = `${((box.right - box.left) * z + pad * 2).toFixed(1)}px`
    el.style.height = `${((box.bottom - box.top) * z + pad * 2).toFixed(1)}px`
  }

  /** `known`: limites das peças, se já foram medidos neste quadro. */
  private writeFloat(known?: Bounds | null): void {
    const { float } = this
    if (!float) return
    let x: number
    let y: number
    const { camera } = this
    if (float.kind === 'piece') {
      const [uid, ...others] = float.uids
      const body = this.bodies.get(uid)
      // Com várias, a barra fica por cima da moldura.
      const box =
        others.length > 0
          ? known === undefined
            ? this.bounds(float.uids)
            : known
          : body && { left: body.x, right: body.x + body.w, top: body.y }
      if (!box) return
      x = camera.x + ((box.left + box.right) / 2) * camera.z
      y = camera.y + box.top * camera.z - 16
      if (others.length > 0) y -= groupPad(camera.z)
    } else {
      const string = this.strings.get(float.uids[0])
      if (!string) return
      x = camera.x + string.rope.midX * camera.z
      y = camera.y + string.rope.midY * camera.z - 14
    }
    const half = float.w / 2 + 8
    // Janela mais estreita que a barra: centraliza.
    x = half * 2 > this.size.w ? this.size.w / 2 : clamp(x, half, this.size.w - half)
    // Entre a barra de cima e a de adicionar; com o teclado aberto, acima dele.
    const floor = this.size.h - (this.keyboard > 0 ? this.keyboard + 12 : 92)
    y = clamp(y, 64 + float.h, Math.max(64 + float.h, floor))
    float.el.style.setProperty('--kob-board-x', `${x.toFixed(1)}px`)
    float.el.style.setProperty('--kob-board-y', `${y.toFixed(1)}px`)
  }
}
