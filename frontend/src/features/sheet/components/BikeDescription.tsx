import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'

interface BikeDescriptionProps {
  value: string
  onValueChange: (v: string) => void
}

const FIELD_CLASS = 'kob-ink-field w-full px-1.5 py-0.5 text-[15px] leading-snug text-[#17111F]'

/**
 * Descrição da bicicleta: recolhida em 2 linhas quando o texto passa disso, com botão de seta para
 * ver tudo. Focar para escrever expande sozinho; ao sair volta ao estado escolhido no botão.
 * A altura cheia vem de um campo espelho invisível (não mexe na altura do campo real).
 */
export function BikeDescription({ value, onValueChange }: BikeDescriptionProps) {
  const mirrorRef = useRef<HTMLTextAreaElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const [full, setFull] = useState(0)
  const [twoLines, setTwoLines] = useState(0)
  const [chosenOpen, setChosenOpen] = useState(false)
  const [focused, setFocused] = useState(false)

  useLayoutEffect(() => {
    const el = mirrorRef.current
    if (!el) return
    const measure = () => {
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
    }
    measure()
    let alive = true
    void document.fonts?.ready.then(() => {
      if (alive) measure()
    })
    let lastWidth = el.clientWidth
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== lastWidth) {
        lastWidth = el.clientWidth
        measure()
      }
    })
    observer.observe(el)
    return () => {
      alive = false
      observer.disconnect()
    }
  }, [value])

  const overflowing = full > twoLines + 1
  const open = chosenOpen || focused
  const height = full === 0 ? undefined : overflowing && !open ? twoLines : full

  return (
    <div className="relative flex items-start gap-1">
      <div className="relative flex-1 min-w-0">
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
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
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
      {overflowing && (
        <button
          type="button"
          data-testid="bike-description-toggle"
          aria-expanded={open}
          aria-controls="bike-description-input"
          aria-label={open ? 'Recolher descrição' : 'Mostrar descrição inteira'}
          title={open ? 'Recolher descrição' : 'Mostrar descrição inteira'}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (focused) {
              // Com o campo em foco o texto já aparece inteiro: a seta recolhe e tira o foco.
              fieldRef.current?.blur()
              setChosenOpen(false)
            } else {
              setChosenOpen((v) => !v)
            }
          }}
          className="h-[28px] w-[28px] max-lg:h-11 max-lg:w-11 shrink-0 inline-flex items-center justify-center rounded-md border border-[#17111F]/60 bg-[#EAE0CE] hover:bg-[#F2C230] text-[#17111F] cursor-pointer p-0"
        >
          <ChevronDown
            className={`w-4 h-4 kob-chevron ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </button>
      )}
    </div>
  )
}
