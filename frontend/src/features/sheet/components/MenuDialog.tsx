import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface MenuDialogProps {
  /** Linha manuscrita acima do título. */
  kicker: string
  title: string
  testId: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** Classe de largura máxima do painel. */
  widthClass?: string
}

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Painel de menu no mesmo visual do seletor de dado e do consentimento:
 * fecha com Esc e com clique fora, leva o foco para dentro ao abrir e o devolve ao fechar.
 */
export function MenuDialog({
  kicker,
  title,
  testId,
  onClose,
  children,
  footer,
  widthClass = 'max-w-3xl',
}: MenuDialogProps) {
  const panelRef = useRef<HTMLDivElement | null>(null)
  const titleId = useId()
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    if (panel) {
      const target =
        panel.querySelector<HTMLElement>('[data-autofocus]') ??
        panel.querySelector<HTMLElement>(FOCUSABLE)
      target?.focus()
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onCloseRef.current()
        return
      }
      if (e.key === 'Tab' && panelRef.current) {
        const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE))
        if (items.length === 0) return
        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement
        if (e.shiftKey && active === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && active === last) {
          e.preventDefault()
          first.focus()
        } else if (!panelRef.current.contains(active)) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    const onMouseDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onCloseRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onMouseDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onMouseDown)
      previous?.focus?.()
    }
  }, [])

  return (
    <div
      className="fixed inset-0 z-50 bg-[#120920]/70 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4 print:hidden kob-overlay-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div
        ref={panelRef}
        data-testid={testId}
        className={`w-full ${widthClass} max-h-[94dvh] sm:max-h-[92vh] flex flex-col rounded-xl max-sm:rounded-b-none max-sm:border-b-0 bg-[#F3EADB] text-[#17111F] border-[3px] border-[#17111F] shadow-[6px_6px_0_#17111F] overflow-hidden kob-pop-in`}
      >
        <div className="shrink-0 px-4 py-3 bg-[#26153F] text-[#F3EADB] border-b-[3px] border-[#17111F] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="font-brush text-base text-[#F2C230] block leading-none">{kicker}</span>
            <h3
              id={titleId}
              className="font-display text-2xl uppercase tracking-wide text-[#FFFDF7] truncate"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border-2 border-[#6B3FA0] bg-[#1B0F2E] hover:bg-[#3A2060] text-[#F3EADB] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <div className={`flex-1 min-h-0 overflow-y-auto ${footer ? '' : 'kob-safe-bottom'}`}>{children}</div>
        {footer && (
          <div className="shrink-0 px-4 pt-3 bg-[#EAE0CE] border-t-2 border-[#17111F] kob-dialog-footer">{footer}</div>
        )}
      </div>
    </div>
  )
}
