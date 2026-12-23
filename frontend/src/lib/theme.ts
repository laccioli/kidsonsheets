import { useLayoutEffect, useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

export type Theme = 'light' | 'dark'

const KEY = 'kob:theme'
const listeners = new Set<() => void>()

function read(): Theme {
  try {
    return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light'
  }
}

let current: Theme = read()
/** Quantas telas montadas pedem para ficar sempre claras. */
let lightOnly = 0

function apply(): void {
  document.documentElement.classList.toggle('dark', current === 'dark' && lightOnly === 0)
}

/** Aplica a escolha guardada antes da primeira pintura e acompanha a troca feita em outra aba. */
export function initTheme(): void {
  apply()
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) change(read())
  })
}

function change(next: Theme): void {
  current = next
  apply()
  listeners.forEach((fn) => fn())
}

/** Troca o tema abrindo em círculo a partir de um ponto da tela, quando o navegador permite. */
export function toggleTheme(origin?: { x: number; y: number }): void {
  const next: Theme = current === 'dark' ? 'light' : 'dark'
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Sem armazenamento: a escolha vale até recarregar.
  }
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!origin || calm || !document.startViewTransition) {
    change(next)
    return
  }
  const root = document.documentElement
  const { x, y } = origin
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  root.classList.add('kob-theme-reveal')
  const transition = document.startViewTransition(() => flushSync(() => change(next)))
  transition.ready
    .then(() =>
      root.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 480, easing: 'ease-out', pseudoElement: '::view-transition-new(root)' },
      ),
    )
    .catch(() => undefined)
  transition.finished.finally(() => root.classList.remove('kob-theme-reveal'))
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

/** Tela que ignora o modo escuro (a apresentação); a escolha guardada não muda. */
export function useLightOnly(): void {
  useLayoutEffect(() => {
    lightOnly += 1
    apply()
    return () => {
      lightOnly -= 1
      apply()
    }
  }, [])
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, () => current)
}
