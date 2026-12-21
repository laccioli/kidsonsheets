import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { formatLongDate } from './sceneSupport'

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
]
const WEEK_HEAD = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

interface Ymd {
  y: number
  m: number
  d: number
}

function parseIso(iso: string | null): Ymd | null {
  const match = iso ? /^(\d{1,4})-(\d{2})-(\d{2})$/.exec(iso) : null
  if (!match) return null
  return { y: +match[1], m: +match[2] - 1, d: +match[3] }
}

function toIso({ y, m, d }: Ymd): string {
  return `${String(y).padStart(4, '0')}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Dia da semana (0 = domingo) de uma data do calendário, sem depender do fuso. */
function weekdayOf(y: number, m: number, d: number): number {
  const dt = new Date(0)
  dt.setUTCFullYear(y, m, d)
  return dt.getUTCDay()
}

function daysIn(y: number, m: number): number {
  const dt = new Date(0)
  dt.setUTCFullYear(y, m + 1, 0)
  return dt.getUTCDate()
}

/** AAAA-MM-DD vira DD-MM-AAAA; texto fora do padrão volta como veio. */
function formatDate(iso: string | null): string {
  return iso ? formatLongDate(iso) : ''
}

interface GmDatePickerProps {
  /** AAAA-MM-DD ou nada. */
  value: string | null
  /** `weekday` é o nome do dia da semana da data escolhida. */
  onPick: (iso: string, weekday: string) => void
  onClear: () => void
}

const ARROW =
  'h-8 w-8 max-[70rem]:h-11 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#F3EADB] text-[#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]'
const TRIGGER =
  'min-h-[36px] max-[70rem]:min-h-[44px] inline-flex items-center gap-1.5 px-2.5 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#F3EADB] text-sm font-bold text-[#17111F] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]'

/** Botão de data com calendário próprio, aberto logo abaixo dele (opcional). */
export function GmDatePicker({ value, onPick, onClear }: GmDatePickerProps) {
  const [open, setOpen] = useState(false)
  const [today] = useState<Ymd>(() => {
    const n = new Date()
    return { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() }
  })
  const picked = parseIso(value)
  const [view, setView] = useState<{ y: number; m: number }>(() => ({
    y: (picked ?? today).y,
    m: (picked ?? today).m,
  }))
  const [yearText, setYearText] = useState(String(view.y))
  const wrapRef = useRef<HTMLDivElement | null>(null)

  const show = (y: number, m: number) => {
    setView({ y, m })
    setYearText(String(y))
  }

  const openCalendar = () => {
    const base = picked ?? today
    show(base.y, base.m)
    setOpen(true)
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const step = (delta: number) => {
    const total = view.y * 12 + view.m + delta
    const y = Math.floor(total / 12)
    if (y < 1 || y > 9999) return
    show(y, total - y * 12)
  }

  const commitYear = () => {
    const n = Number.parseInt(yearText, 10)
    if (Number.isFinite(n) && n >= 1 && n <= 9999) show(n, view.m)
    else setYearText(String(view.y))
  }

  const lead = weekdayOf(view.y, view.m, 1)
  const total = daysIn(view.y, view.m)
  const cells: (number | null)[] = [
    ...Array.from({ length: lead }, () => null),
    ...Array.from({ length: total }, (_, i) => i + 1),
  ]

  return (
    <div ref={wrapRef} className="relative max-[44rem]:w-full">
      {value ? (
        <div className="flex flex-col gap-0.5">
          <span className="text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]">Data</span>
          <button
            type="button"
            data-testid="gm-clock-date"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => (open ? setOpen(false) : openCalendar())}
            className={TRIGGER}
          >
            <CalendarDays className="w-4 h-4 shrink-0 text-[#6B3FA0]" aria-hidden="true" />
            {formatDate(value)}
          </button>
        </div>
      ) : (
        <button
          type="button"
          data-testid="gm-clock-date-add"
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => (open ? setOpen(false) : openCalendar())}
          className={TRIGGER}
        >
          <CalendarDays className="w-4 h-4 shrink-0 text-[#6B3FA0]" aria-hidden="true" />
          Adicionar data
        </button>
      )}

      {open && (
        <div
          data-testid="gm-datepicker"
          role="dialog"
          aria-label="Escolher data"
          className="absolute left-0 top-full z-30 mt-1.5 w-[20rem] max-[44rem]:w-full max-w-full rounded-xl border-2 border-[#17111F] bg-[#FFFDF7] p-3 shadow-[2px_2px_0_#17111F]"
        >
          <div className="flex items-center gap-1.5">
            <button type="button" aria-label="Mês anterior" onClick={() => step(-1)} className={ARROW}>
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <p className="m-0 flex-1 min-w-0 text-center font-display text-lg uppercase tracking-wide leading-none truncate">
              {MONTHS[view.m]}
            </p>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              aria-label="Ano"
              value={yearText}
              onChange={(e) => setYearText(e.target.value.replace(/\D/g, '').slice(0, 4))}
              onBlur={commitYear}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commitYear()
                }
              }}
              className="w-[4.25rem] min-h-[32px] max-[70rem]:min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] text-center text-[15px] max-[70rem]:text-[16px] font-bold focus:outline-none focus:border-[#6B3FA0]"
            />
            <button type="button" aria-label="Próximo mês" onClick={() => step(1)} className={ARROW}>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="mt-2 grid grid-cols-7 gap-1" role="grid" aria-label={`${MONTHS[view.m]} de ${view.y}`}>
            {WEEK_HEAD.map((w, i) => (
              <span key={i} aria-hidden="true" className="text-center text-[11px] font-bold text-[#5E4E70]">
                {w}
              </span>
            ))}
            {cells.map((day, i) => {
              if (day === null) return <span key={`b${i}`} aria-hidden="true" />
              const isPicked = picked !== null && picked.y === view.y && picked.m === view.m && picked.d === day
              const isToday = today.y === view.y && today.m === view.m && today.d === day
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={isPicked}
                  aria-label={`${day} de ${MONTHS[view.m]} de ${view.y}`}
                  onClick={() => {
                    onPick(toIso({ y: view.y, m: view.m, d: day }), WEEKDAYS[weekdayOf(view.y, view.m, day)])
                    setOpen(false)
                  }}
                  className={`h-9 max-[70rem]:h-11 rounded-lg text-sm font-bold text-[#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
                    isPicked
                      ? 'bg-[#F2C230] border-2 border-[#17111F]'
                      : `border-2 border-transparent hover:bg-[#F3EADB] ${
                          isToday ? 'ring-1 ring-[#6B3FA0] ring-inset' : ''
                        }`
                  }`}
                >
                  {day}
                </button>
              )
            })}
          </div>

          {value && (
            <div className="mt-2 flex justify-end">
              <button
                type="button"
                data-testid="gm-clock-date-clear"
                onClick={() => {
                  onClear()
                  setOpen(false)
                }}
                className="min-h-[36px] max-[70rem]:min-h-[44px] px-3 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#F3EADB] text-sm font-bold text-[#8E2A2A] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
              >
                Tirar data
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
