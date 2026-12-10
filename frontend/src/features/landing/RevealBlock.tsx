import { useEffect, useRef, useState, type ReactNode } from 'react'

interface RevealBlockProps {
  children: ReactNode
  className?: string
  delayMs?: number
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
}

/**
 * Invólucro de entrada única ao rolar a tela (IntersectionObserver).
 * Mantém `className` fixa e controla o estado só por `data-revealed` para não reiniciar animação.
 */
export function RevealBlock({ children, className = '', delayMs = 0 }: RevealBlockProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [revealed, setRevealed] = useState<boolean>(() => prefersReducedMotion())

  useEffect(() => {
    if (revealed) return
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setRevealed(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setRevealed(true)
          observer.disconnect()
        }
      },
      { threshold: 0.14, rootMargin: '0px 0px -24px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [revealed])

  return (
    <div
      ref={ref}
      data-revealed={revealed ? 'true' : 'false'}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={`kob-reveal ${className}`}
    >
      {children}
    </div>
  )
}
