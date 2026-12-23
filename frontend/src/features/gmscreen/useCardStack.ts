import { useLayoutEffect, useRef } from 'react'
import { useSessionChoice } from '../../lib/sessionChoice'

const MOVE = { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }

/**
 * Coluna de cartões em que um pode ser expandido. Em tela larga ele cresce do próprio lugar até
 * cobrir os vizinhos, que ficam atrás, como numa pilha; ao recolher, encolhe de volta.
 */
export function useCardStack<T extends string>(key: string, cards: readonly T[]) {
  const [open, setOpen] = useSessionChoice<T | 'none'>(key, ['none', ...cards], 'none')
  const pileRef = useRef<HTMLDivElement | null>(null)
  const from = useRef<{ card: T; top: number; height: number } | null>(null)

  const lift = useRef<T | null>(null)

  const find = (card: T) => pileRef.current?.querySelector<HTMLElement>(`[data-pile="${card}"] > section`) ?? null

  const toggle = (card: T) => {
    const el = find(card)
    from.current = el ? { card, top: el.getBoundingClientRect().top, height: el.offsetHeight } : null
    setOpen(open === card ? 'none' : card)
  }

  /** Troca o cartão da frente sem recolher: o novo sobe de trás da pilha. */
  const pick = (card: T) => {
    if (open === card) return
    from.current = null
    lift.current = card
    setOpen(card)
  }

  // Mede o tamanho novo e anima a partir do antigo.
  useLayoutEffect(() => {
    const start = from.current
    const lifted = lift.current
    from.current = null
    lift.current = null
    if (!window.matchMedia('(min-width: 70rem) and (prefers-reduced-motion: no-preference)').matches) return
    if (lifted) {
      // O que estava na frente vai para trás na hora, sem encolher à vista.
      pileRef.current
        ?.querySelectorAll('.kob-pile-back')
        .forEach((el) => el.getAnimations().forEach((a) => a.finish()))
      pileRef.current
        ?.querySelector<HTMLElement>(`[data-pile="${lifted}"] > section`)
        ?.animate([{ transform: 'translateY(1rem) scale(0.98)' }, { transform: 'none' }], { ...MOVE, duration: 260 })
      return
    }
    if (!start) return
    const el = pileRef.current?.querySelector<HTMLElement>(`[data-pile="${start.card}"] > section`)
    if (!el) return
    el.getAnimations().forEach((a) => a.cancel())
    const rect = el.getBoundingClientRect()
    // O escudo usa zoom: o deslocamento volta para a medida interna do cartão.
    const zoom = rect.height / el.offsetHeight || 1
    el.animate(
      [
        { height: `${start.height}px`, transform: `translateY(${(start.top - rect.top) / zoom}px)`, zIndex: 2 },
        { height: `${el.offsetHeight}px`, transform: 'translateY(0)', zIndex: 2 },
      ],
      MOVE,
    )
  }, [open])

  /** Propriedades do invólucro de cada cartão. */
  const wrap = (base: string, card: T) => ({
    'data-pile': card,
    className: `${base} ${open === 'none' ? '' : open === card ? 'kob-pile-front' : 'kob-pile-back'}`,
  })

  return { open, toggle, pick, wrap, pileRef, pileClass: open === 'none' ? 'kob-pile' : 'kob-pile kob-pile-open' }
}
