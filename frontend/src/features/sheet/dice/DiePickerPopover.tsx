import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import {
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  type AttributeId,
  type Attributes,
  type DieType,
} from '../../../types/sheet'
import { PolyhedralDie } from './PolyhedralDie'

const ALL_DICE: DieType[] = ['d20', 'd12', 'd10', 'd8', 'd6', 'd4']

interface DiePickerPopoverProps {
  attributeId: AttributeId
  hint?: string
  attributes: Attributes
  onSelect: (die: DieType | null) => void
  onClose: () => void
}

export function DiePickerPopover({
  attributeId,
  hint,
  attributes,
  onSelect,
  onClose,
}: DiePickerPopoverProps) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const currentDie = attributes[attributeId].die

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    const onMouseDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onMouseDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onMouseDown)
    }
  }, [onClose])

  const usedByMap = new Map<DieType, string[]>()
  for (const otherId of ATTRIBUTE_ORDER) {
    if (otherId === attributeId) continue
    const d = attributes[otherId].die
    if (d) {
      const list = usedByMap.get(d) ?? []
      list.push(ATTRIBUTE_LABELS[otherId])
      usedByMap.set(d, list)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-[#120920]/70 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4 print:hidden kob-overlay-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Escolher dado para ${ATTRIBUTE_LABELS[attributeId]}`}
    >
      <div
        ref={panelRef}
        className="w-full max-w-lg max-h-[94dvh] overflow-y-auto rounded-xl max-sm:rounded-b-none max-sm:border-b-0 bg-paper text-ink border-[3px] border-line shadow-[6px_6px_0_#17111F] kob-pop-in"
      >
        <div className="sticky top-0 z-10 px-4 py-3 bg-[#26153F] text-[#F3EADB] border-b-[3px] border-line flex items-center justify-between gap-3">
          <div>
            <span className="font-brush text-sm text-[#F2C230] block leading-none">
              Escolher dado
            </span>
            <h3 className="font-display text-2xl uppercase tracking-wide text-[#FFFDF7]">
              {ATTRIBUTE_LABELS[attributeId]}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seletor de dados"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border-2 border-[#6B3FA0] bg-[#1B0F2E] hover:bg-[#3A2060] text-[#F3EADB] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 pb-5">
          {hint && (
            <p data-testid="die-picker-hint" className="mb-3 text-[15px] leading-snug text-ink-soft">
              <strong>{ATTRIBUTE_LABELS[attributeId]}:</strong> {hint}
            </p>
          )}
          <div className="grid grid-cols-3 gap-2.5">
            {ALL_DICE.map((d, di) => {
              const selected = currentDie === d
              const usedElsewhere = usedByMap.get(d)
              return (
                <button
                  key={d}
                  type="button"
                  data-testid={`die-option-${d}`}
                  aria-pressed={selected}
                  onClick={() => {
                    onSelect(d)
                    onClose()
                  }}
                  style={{ animationDelay: `${di * 45}ms` }}
                  className={`kob-slide-up relative rounded-lg p-2.5 flex flex-col items-center gap-1 border-2 transition-transform hover:-translate-y-0.5 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                    selected
                      ? 'bg-card border-[#E5348B] shadow-[3px_3px_0_#E5348B]'
                      : usedElsewhere
                        ? 'bg-well/85 border-rule-deep hover:border-line'
                        : 'bg-sheet border-line shadow-[2px_2px_0_#17111F]'
                  }`}
                >
                  <PolyhedralDie die={d} className="w-16 h-16" />
                  <span className="font-display text-lg uppercase tracking-wider text-ink leading-none">
                    {d}
                  </span>
                  {usedElsewhere ? (
                    <span className="text-xs font-semibold text-amber-ink bg-honey border border-[#C98A2C] rounded px-1.5 py-0.5 leading-tight">
                      Em {usedElsewhere.join(', ')}
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-teal">Disponível</span>
                  )}
                </button>
              )
            })}
          </div>

          <div className="mt-3 pt-3 border-t-2 border-dashed border-rule flex flex-col sm:flex-row sm:items-center justify-between gap-3 kob-safe-bottom">
            <span className="text-xs text-muted">
              Dados já usados continuam escolhíveis (geram aviso âmbar discreto).
            </span>
            <button
              type="button"
              data-testid="die-option-none"
              aria-pressed={currentDie === null}
              onClick={() => {
                onSelect(null)
                onClose()
              }}
              className="min-h-[48px] px-4 py-2 rounded-lg border-2 border-line bg-well hover:bg-well-deep text-[15px] font-bold text-ink shrink-0 cursor-pointer"
            >
              Sem dado
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
