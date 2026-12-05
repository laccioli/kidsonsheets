import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'

interface ColorWheelProps {
  onApply: (hex: string) => void
  onReset?: () => void
  onClose: () => void
  /** Dentro do popover da barra: sem moldura, sem posicionamento, sem foco nem fechamento próprios. */
  embedded?: boolean
  /** O botão que abriu a roda: clicar nele não conta como "clique fora". */
  anchorRef?: RefObject<HTMLElement | null>
  /** Para quem é a cor ("do texto" ou "do marca-texto"): vai no nome acessível do diálogo. */
  label?: string
  /** Texto do botão que remove a cor aplicada. */
  resetLabel?: string
}

const SIZE = 168
const HUE_STOPS = Array.from({ length: 13 }, (_, i) => `hsl(${i * 30} 85% 50%)`).join(', ')

function hslToHex(h: number, s: number, l: number): string {
  const sat = s / 100
  const light = l / 100
  const k = (n: number) => (n + h / 30) % 12
  const a = sat * Math.min(light, 1 - light)
  const f = (n: number) => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const toHex = (v: number) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`.toUpperCase()
}

/** Aceita #RGB ou #RRGGBB, com ou sem #, em maiúsculas ou minúsculas. Devolve #RRGGBB em maiúsculas, ou null. */
export function parseHexColor(input: string): string | null {
  const raw = input.trim().replace(/^#/, '')
  if (!/^([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw)) return null
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw
  return `#${full.toUpperCase()}`
}

function hexToHsl(hex: string): { h: number; l: number } {
  const r = parseInt(hex.slice(1, 3), 16) / 255
  const g = parseInt(hex.slice(3, 5), 16) / 255
  const b = parseInt(hex.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h = Math.round(h * 60)
    if (h < 0) h += 360
  }
  return { h: h % 360, l: Math.round(((max + min) / 2) * 100) }
}

/**
 * Seletor de cor em roda, feito à mão (sem biblioteca, por causa da CSP):
 * matiz no anel, claro/escuro num controle ao lado e campo para digitar o código hex.
 */
export function ColorWheel({
  onApply,
  onReset,
  onClose,
  embedded = false,
  anchorRef,
  label = 'do texto',
  resetLabel = 'Cor padrão',
}: ColorWheelProps) {
  const [hue, setHueState] = useState(300)
  const [light, setLightState] = useState(40)
  // Cor digitada no campo hex: vale exatamente como foi escrita até mexer na roda ou no controle de claro/escuro.
  const [exact, setExact] = useState<string | null>(null)
  const [hexText, setHexText] = useState(() => hslToHex(300, 85, 40))
  const [hexError, setHexError] = useState(false)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const ringRef = useRef<HTMLDivElement | null>(null)
  const draggingRef = useRef(false)
  const lightRef = useRef(light)
  lightRef.current = light

  const hex = exact ?? hslToHex(hue, 85, light)

  const moveHue = (value: number) => {
    setHueState(value)
    setExact(null)
    setHexError(false)
    setHexText(hslToHex(value, 85, lightRef.current))
  }
  const moveLight = (value: number) => {
    setLightState(value)
    setExact(null)
    setHexError(false)
    setHexText(hslToHex(hue, 85, value))
  }

  const onHexChange = (text: string) => {
    setHexText(text)
    const parsed = parseHexColor(text)
    if (parsed) {
      const hsl = hexToHsl(parsed)
      setExact(parsed)
      setHueState(hsl.h)
      setLightState(Math.max(12, Math.min(88, hsl.l)))
      setHexError(false)
    }
  }

  const commit = () => {
    const parsed = parseHexColor(hexText)
    if (!parsed) {
      setHexError(true)
      return
    }
    onApply(parsed)
    onClose()
  }

  useEffect(() => {
    if (embedded) return
    ringRef.current?.focus()
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (anchorRef?.current?.contains(target)) return
      if (panelRef.current && !panelRef.current.contains(target)) onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('mousedown', onMouseDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('mousedown', onMouseDown)
    }
  }, [onClose, anchorRef, embedded])

  const setFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const dx = e.clientX - (rect.left + rect.width / 2)
    const dy = e.clientY - (rect.top + rect.height / 2)
    // 0° = topo, sentido horário
    const deg = (Math.atan2(dx, -dy) * 180) / Math.PI
    moveHue(Math.round((deg + 360) % 360))
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault()
      moveHue((hue + 5) % 360)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault()
      moveHue((hue + 355) % 360)
    }
  }

  const rad = ((hue - 90) * Math.PI) / 180
  const knobR = SIZE / 2 - 14
  const knobX = SIZE / 2 + knobR * Math.cos(rad)
  const knobY = SIZE / 2 + knobR * Math.sin(rad)

  return (
    <div
      ref={panelRef}
      role={embedded ? 'group' : 'dialog'}
      data-testid="notebook-color-panel"
      aria-label={`Roda de cores ${label}`}
      onMouseDown={(e) => {
        if (!(e.target instanceof Element) || !e.target.closest('input')) {
          e.preventDefault()
        }
      }}
      className={embedded ? 'space-y-2.5 pt-2.5' : "max-lg:fixed max-lg:inset-x-0 max-lg:mx-auto max-lg:bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:absolute lg:right-0 lg:top-0 z-[45] w-[232px] max-w-[calc(100vw-1.5rem)] kob-pop-in rounded-xl bg-[#F3EADB] border-[3px] border-[#17111F] shadow-[5px_5px_0_#17111F] p-3 space-y-2.5"}
    >
      <div
        ref={ringRef}
        data-testid="notebook-color-wheel-area"
        role="slider"
        tabIndex={0}
        aria-label="Matiz da cor"
        aria-valuemin={0}
        aria-valuemax={359}
        aria-valuenow={hue}
        aria-valuetext={hex}
        onKeyDown={onKey}
        onMouseDown={(e) => e.preventDefault()}
        onPointerDown={(e) => {
          draggingRef.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          setFromPointer(e)
        }}
        onPointerMove={(e) => draggingRef.current && setFromPointer(e)}
        onPointerUp={() => {
          draggingRef.current = false
        }}
        className="relative mx-auto rounded-full cursor-crosshair touch-none focus-visible:outline-3 focus-visible:outline-[#E5348B] focus-visible:outline-offset-2"
        style={{
          width: SIZE,
          height: SIZE,
          background: `conic-gradient(from 0deg, ${HUE_STOPS})`,
          WebkitMaskImage: 'radial-gradient(circle, transparent 41%, #000 42%)',
          maskImage: 'radial-gradient(circle, transparent 41%, #000 42%)',
        }}
      >
        <span
          aria-hidden="true"
          data-testid="notebook-color-knob"
          className="absolute w-[22px] h-[22px] rounded-full border-[3px] border-[#FFFDF7] shadow-[0_0_0_2px_#17111F]"
          style={{ left: knobX - 11, top: knobY - 11, backgroundColor: hslToHex(hue, 85, 50) }}
        />
      </div>

      {/* Prévia, código hex e claro/escuro */}
      <div className="flex items-center gap-2.5">
        <span
          data-testid="notebook-color-preview"
          className="w-9 h-9 rounded-full border-[3px] border-[#17111F] shrink-0"
          style={{ backgroundColor: hex }}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <label htmlFor="color-wheel-hex" className="sr-only">
            Código hex da cor
          </label>
          <input
            id="color-wheel-hex"
            data-testid="notebook-color-hex-input"
            type="text"
            autoComplete="off"
            spellCheck={false}
            maxLength={7}
            value={hexText}
            placeholder="#FF8800"
            aria-invalid={hexError}
            aria-describedby={hexError ? 'color-wheel-hex-error' : undefined}
            onChange={(e) => onHexChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commit()
              }
            }}
            className={`w-full h-9 rounded-md border-2 bg-[#FFFDF7] px-2 font-mono text-[15px] font-bold uppercase tabular-nums text-[#17111F] focus-visible:outline-2 focus-visible:outline-[#6B3FA0] ${
              hexError ? 'border-[#B8282E]' : 'border-[#17111F]'
            }`}
          />
        </div>
        <span data-testid="notebook-color-hex" className="sr-only">
          {hex}
        </span>
      </div>
      {hexError && (
        <p
          id="color-wheel-hex-error"
          role="alert"
          data-testid="notebook-color-hex-error"
          className="text-xs font-semibold text-[#B8282E]"
        >
          Código inválido. Use #RGB ou #RRGGBB.
        </p>
      )}
      <div>
        <label htmlFor="color-wheel-light" className="block text-xs font-bold uppercase tracking-wider text-[#5E4E70] mb-1">
          Escuro a claro
        </label>
        <input
          id="color-wheel-light"
          data-testid="notebook-color-light"
          type="range"
          min={12}
          max={88}
          value={light}
          onChange={(e) => moveLight(Number(e.target.value))}
          className="w-full h-3 rounded-full appearance-none cursor-pointer border-2 border-[#17111F] accent-[#6B3FA0]"
          style={{
            background: `linear-gradient(90deg, hsl(${hue} 85% 12%), hsl(${hue} 85% 50%), hsl(${hue} 85% 88%))`,
            minHeight: 0,
          }}
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        {!embedded && onReset ? (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            onReset()
            onClose()
          }}
          className="min-h-[36px] px-2.5 rounded-md border border-[#8E7D9E] bg-[#FFFDF7] text-xs font-bold text-[#4A3B5C] cursor-pointer"
        >
          {resetLabel}
        </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          data-testid="notebook-color-apply"
          onMouseDown={(e) => e.preventDefault()}
          onClick={commit}
          className="min-h-[36px] px-3.5 rounded-md border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-base uppercase tracking-wide text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer"
        >
          Aplicar
        </button>
      </div>
    </div>
  )
}
