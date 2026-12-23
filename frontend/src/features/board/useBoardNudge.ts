import { useEffect, useState } from 'react'
import type { BoardMotion, DragPart, Point } from './boardMotion'
import type { BoardSync } from './useBoardSync'

/** Pausa depois da última seta para gravar. */
const PAUSE_MS = 500

/** Peças empurradas pelas setas: andam na hora, com os barbantes, e gravam uma vez no fim. */
class BoardNudge {
  private readonly motion: BoardMotion
  private readonly sync: BoardSync
  private live: { group: string; parts: DragPart[]; at: Point } | null = null
  private timer = 0

  constructor(motion: BoardMotion, sync: BoardSync) {
    this.motion = motion
    this.sync = sync
  }

  by(uids: number[], dx: number, dy: number): void {
    const group = uids.join(',')
    if (this.live?.group !== group) {
      this.settle()
      // Peça na mão do mouse: quem manda é o arrasto.
      if (this.motion.holding(uids)) return
      const at = { x: 0, y: 0 }
      const parts = this.motion.grabAll(uids, at)
      parts.forEach(({ uid }) => this.sync.hold(uid))
      this.live = { group, parts, at }
    }
    const { live } = this
    if (!live) return
    // No limite do quadro o ponto para junto: a seta de volta responde na hora.
    live.at = this.motion.dragTo(live.parts, { x: live.at.x + dx, y: live.at.y + dy }) ?? live.at
    window.clearTimeout(this.timer)
    this.timer = window.setTimeout(this.settle, PAUSE_MS)
  }

  /** Solta e grava o que as setas moveram, sem trazer para a frente. */
  settle = (): void => {
    const { live } = this
    if (!live) return
    this.live = null
    window.clearTimeout(this.timer)
    for (const { uid } of live.parts) {
      const place = this.motion.letGo(uid)
      if (place) this.sync.updateItem(uid, { x: place.x, y: place.y })
      this.sync.release(uid)
    }
  }
}

export function useBoardNudge(motion: BoardMotion, sync: BoardSync): BoardNudge {
  const [nudge] = useState(() => new BoardNudge(motion, sync))
  // Qualquer outro gesto, ou a saída da página, grava antes o que estava em andamento.
  useEffect(() => {
    window.addEventListener('pointerdown', nudge.settle, true)
    window.addEventListener('blur', nudge.settle)
    window.addEventListener('pagehide', nudge.settle)
    return () => {
      window.removeEventListener('pointerdown', nudge.settle, true)
      window.removeEventListener('blur', nudge.settle)
      window.removeEventListener('pagehide', nudge.settle)
      nudge.settle()
    }
  }, [nudge])
  return nudge
}
