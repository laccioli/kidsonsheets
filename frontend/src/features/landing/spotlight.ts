import type { PointerEvent as ReactPointerEvent } from 'react'

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/**
 * Atualiza as variáveis CSS `--mx` e `--my` do painel para posicionar a luz suave que segue o ponteiro.
 * Só roda com mouse fino e sem movimento reduzido.
 */
export function handleSpotlightMove(e: ReactPointerEvent<HTMLElement>): void {
  if (e.pointerType !== 'mouse' || prefersReducedMotion()) return
  const el = e.currentTarget
  const rect = el.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return
  el.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`)
  el.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`)
}
