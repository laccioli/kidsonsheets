/** Corda de Verlet entre dois alfinetes. Sem DOM e sem React: só números. */

/** Passo fixo da simulação (dois por quadro numa tela de 60 Hz). */
export const STEP_MS = 1000 / 120

const POINTS = 10
const LAST = POINTS - 1
const SEGMENTS = POINTS - 1
/** 1900 px/s², em px por passo ao quadrado. */
const GRAVITY = 1900 * (STEP_MS / 1000) ** 2
const DAMPING = 0.978
/** Passadas de restrição por passo: quatro por quadro a 60 Hz. */
const PASSES = 2
const MAX_SPEED = 90
const STILL_PX = 0.02
const STILL_FRAMES = 20

function restLength(distance: number): number {
  return distance * 1.06 + 12
}

function clampSpeed(v: number): number {
  return v > MAX_SPEED ? MAX_SPEED : v < -MAX_SPEED ? -MAX_SPEED : v
}

export class Rope {
  private x = new Float64Array(POINTS)
  private y = new Float64Array(POINTS)
  private px = new Float64Array(POINTS)
  private py = new Float64Array(POINTS)
  /** Posição no fim do quadro anterior, para saber quando a corda parou. */
  private fx = new Float64Array(POINTS)
  private fy = new Float64Array(POINTS)
  private length: number
  private still = 0
  private heldA = true
  private heldB = true
  /** Segmento cortado (-1: corda inteira). */
  private gap = -1
  asleep = false

  /** `settled`: já nasce pendurada; senão nasce esticada e cai. */
  constructor(ax: number, ay: number, bx: number, by: number, settled: boolean) {
    const distance = Math.hypot(bx - ax, by - ay)
    this.length = settled ? restLength(distance) : distance
    this.lay(ax, ay, bx, by, settled)
  }

  /** Leva as pontas para os alfinetes; devolve se alguma saiu do lugar. */
  follow(ax: number, ay: number, bx: number, by: number): boolean {
    const moved =
      Math.abs(this.x[0] - ax) +
        Math.abs(this.y[0] - ay) +
        Math.abs(this.x[LAST] - bx) +
        Math.abs(this.y[LAST] - by) >
      0.005
    if (!moved) return false
    this.pin(0, ax, ay)
    this.pin(LAST, bx, by)
    this.wake()
    return true
  }

  wake(): void {
    this.asleep = false
    this.still = 0
  }

  /** Assenta na hora, sem balanço. */
  hang(): void {
    const ax = this.x[0]
    const ay = this.y[0]
    const bx = this.x[LAST]
    const by = this.y[LAST]
    this.length = restLength(Math.hypot(bx - ax, by - ay))
    this.lay(ax, ay, bx, by, true)
    this.asleep = true
  }

  /** Solta a corda: cortada no meio, ou livre na ponta que perdeu o alfinete. */
  release(freeA: boolean, freeB: boolean): void {
    this.heldA = !freeA
    this.heldB = !freeB
    if (!freeA && !freeB) this.gap = SEGMENTS >> 1
    this.wake()
  }

  step(): void {
    const { x, y, px, py } = this
    const from = this.heldA ? 1 : 0
    const to = this.heldB ? LAST - 1 : LAST
    const loose = this.gap >= 0 || !this.heldA || !this.heldB

    if (!loose) {
      const target = restLength(Math.hypot(x[LAST] - x[0], y[LAST] - y[0]))
      this.length += (target - this.length) * 0.12
      if (Math.abs(target - this.length) < 0.01) this.length = target
    }

    for (let i = from; i <= to; i += 1) {
      const vx = clampSpeed((x[i] - px[i]) * DAMPING)
      const vy = clampSpeed((y[i] - py[i]) * DAMPING)
      px[i] = x[i]
      py[i] = y[i]
      x[i] += vx
      y[i] += vy + GRAVITY
    }

    const segment = this.length / SEGMENTS
    for (let pass = 0; pass < PASSES; pass += 1) {
      // Uma passada em cada sentido, para a barriga não pender para um lado.
      for (let n = 0; n < SEGMENTS; n += 1) {
        const i = pass % 2 === 0 ? n : SEGMENTS - 1 - n
        if (i === this.gap) continue
        this.constrain(i, segment)
      }
    }
  }

  /** Fecha o quadro: conta os quadros parados e adormece a corda. */
  endFrame(): void {
    let most = 0
    for (let i = 0; i < POINTS; i += 1) {
      most = Math.max(most, Math.abs(this.x[i] - this.fx[i]), Math.abs(this.y[i] - this.fy[i]))
      this.fx[i] = this.x[i]
      this.fy[i] = this.y[i]
    }
    this.still = most < STILL_PX ? this.still + 1 : 0
    if (this.still >= STILL_FRAMES) this.asleep = true
  }

  get midX(): number {
    return (this.x[4] + this.x[5]) / 2
  }

  get midY(): number {
    return (this.y[4] + this.y[5]) / 2
  }

  /** Atributo `d`: quadráticas pelos pontos médios. */
  path(): string {
    if (this.gap < 0) return this.curve(0, LAST)
    return this.curve(0, this.gap) + this.curve(this.gap + 1, LAST)
  }

  private curve(from: number, to: number): string {
    const { x, y } = this
    let d = `M${x[from].toFixed(1)} ${y[from].toFixed(1)}`
    for (let i = from + 1; i < to; i += 1) {
      const last = i === to - 1
      const ex = last ? x[to] : (x[i] + x[i + 1]) / 2
      const ey = last ? y[to] : (y[i] + y[i + 1]) / 2
      d += `Q${x[i].toFixed(1)} ${y[i].toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`
    }
    return d
  }

  private constrain(i: number, segment: number): void {
    const { x, y } = this
    const wa = i === 0 && this.heldA ? 0 : 1
    const wb = i + 1 === LAST && this.heldB ? 0 : 1
    if (wa + wb === 0) return
    const dx = x[i + 1] - x[i]
    const dy = y[i + 1] - y[i]
    const d = Math.hypot(dx, dy) || 0.0001
    const push = (d - segment) / d / (wa + wb)
    x[i] += dx * push * wa
    y[i] += dy * push * wa
    x[i + 1] -= dx * push * wb
    y[i + 1] -= dy * push * wb
  }

  private pin(i: number, x: number, y: number): void {
    this.x[i] = x
    this.y[i] = y
    this.px[i] = x
    this.py[i] = y
  }

  /** Distribui os pontos numa parábola (assentada) ou numa reta (esticada), sem velocidade. */
  private lay(ax: number, ay: number, bx: number, by: number, settled: boolean): void {
    const slack = Math.max(0, this.length - Math.hypot(bx - ax, by - ay))
    const sag = settled ? Math.sqrt(0.375 * Math.max(1, Math.abs(bx - ax)) * slack) : 0
    for (let i = 0; i < POINTS; i += 1) {
      const t = i / LAST
      const belly = 4 * t * (1 - t)
      // Meio px para o lado: numa linha vertical a folga precisa de um lado para cair.
      this.pin(i, ax + (bx - ax) * t + belly * 0.5, ay + (by - ay) * t + belly * sag)
      this.fx[i] = this.x[i]
      this.fy[i] = this.y[i]
    }
  }
}
