import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'

interface BikeDescriptionProps {
  value: string
  onValueChange: (v: string) => void
  expanded: boolean
  focused: boolean
  onFocusedChange: (focused: boolean) => void
  fieldRef: RefObject<HTMLTextAreaElement | null>
}

const FIELD_CLASS = 'kob-ink-field w-full px-1.5 py-0.5 text-[15px] leading-snug text-ink'

/**
 * Descrição da bicicleta: recolhida em até 2 linhas quando fechada; aberta pelo botão de seta no
 * cabeçalho do cartão ou ao focar o campo para escrever. A altura cheia vem de um espelho invisível.
 */
export function BikeDescription({
  value,
  onValueChange,
  expanded,
  focused,
  onFocusedChange,
  fieldRef,
}: BikeDescriptionProps) {
  const mirrorRef = useRef<HTMLTextAreaElement>(null)
  const [full, setFull] = useState(0)
  const [twoLines, setTwoLines] = useState(0)

  const measure = useCallback(() => {
    const el = mirrorRef.current
    if (!el) return
    const cs = getComputedStyle(el)
    const lh = Number.parseFloat(cs.lineHeight) || 20
    const extra =
      Number.parseFloat(cs.paddingTop) +
      Number.parseFloat(cs.paddingBottom) +
      Number.parseFloat(cs.borderTopWidth) +
      Number.parseFloat(cs.borderBottomWidth)
    el.style.height = 'auto'
    setFull(el.scrollHeight + (el.offsetHeight - el.clientHeight))
    setTwoLines(Math.round(lh * 2 + extra))
  }, [])

  useLayoutEffect(() => {
    measure()
    // Fonte ainda a caminho: mede de novo quando ela chegar.
    if (!document.fonts || document.fonts.status === 'loaded') return
    let alive = true
    void document.fonts.ready.then(() => {
      if (alive) measure()
    })
    return () => {
      alive = false
    }
  }, [value, measure])

  useLayoutEffect(() => {
    const el = mirrorRef.current
    if (!el) return
    let lastWidth = el.clientWidth
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== lastWidth) {
        lastWidth = el.clientWidth
        measure()
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [measure])

  const overflowing = full > twoLines + 1
  const open = expanded || focused
  const height = full === 0 ? undefined : overflowing && !open ? twoLines : full

  return (
    <div className="relative min-w-0">
      <label htmlFor="bike-description-input" className="sr-only">
        Descrição
      </label>
      <textarea
        id="bike-description-input"
        ref={fieldRef}
        data-testid="bike-description"
        data-collapsed={overflowing && !open ? 'true' : 'false'}
        maxLength={1000}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        onFocus={() => onFocusedChange(true)}
        onBlur={() => onFocusedChange(false)}
        placeholder="Descrição: adesivos, marcas de uso, de quem era..."
        style={height ? { height } : undefined}
        className={`kob-collapse-h block resize-none overflow-hidden ${FIELD_CLASS}`}
      />
      <textarea
        ref={mirrorRef}
        aria-hidden="true"
        tabIndex={-1}
        readOnly
        rows={1}
        value={value}
        className={`pointer-events-none invisible absolute left-0 top-0 block resize-none overflow-hidden ${FIELD_CLASS}`}
      />
    </div>
  )
}
