import { useEffect, useRef, type ReactNode } from 'react'

export interface ConfirmAction {
  label: string
  onClick: () => void
  tone: 'neutral' | 'danger' | 'primary'
  icon?: ReactNode
  disabled?: boolean
  testId?: string
}

interface ConfirmDialogProps {
  titleId: string
  title: string
  testId?: string
  /** Cor da borda e do título (conflito de versão usa vermelho). */
  alert?: boolean
  children: ReactNode
  actions: ConfirmAction[]
}

/**
 * Diálogo curto de confirmação, com a mesma régua em todo o app: largura min(92vw, 28rem),
 * respiro igual dos dois lados (nunca menos de 12px da janela), texto que quebra em vez de estourar,
 * botões lado a lado quando cabem e empilhados quando não (flex-wrap).
 */
export function ConfirmDialog({ titleId, title, testId, alert, children, actions }: ConfirmDialogProps) {
  const cardRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    cardRef.current?.querySelector<HTMLElement>('button:not([disabled])')?.focus()
    return () => previous?.focus?.()
  }, [])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 box-border overflow-y-auto bg-[#120920]/80 p-3 sm:p-4 print:hidden kob-overlay-in"
    >
      <div className="flex min-h-full items-center justify-center">
        <div
          ref={cardRef}
          data-testid={testId}
          className={`box-border w-[min(92vw,28rem)] max-w-full rounded-xl kob-paper-sheet p-5 kob-q-in ${
            alert ? 'border-[#B8282E]' : ''
          }`}
        >
          <h2
            id={titleId}
            className={`font-display text-2xl uppercase leading-tight break-words ${alert ? 'text-[#B8282E]' : 'text-[#17111F]'}`}
          >
            {title}
          </h2>
          <div className="mt-2 text-[15px] leading-snug text-[#4A3B5C] break-words">{children}</div>
          <div className="mt-5 flex flex-wrap justify-end gap-2.5">
            {actions.map((a) => (
              <button
                key={a.label}
                type="button"
                data-testid={a.testId}
                disabled={a.disabled}
                onClick={a.onClick}
                className={`min-h-[44px] grow basis-[9.5rem] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border-2 border-[#17111F] text-center text-[15px] font-bold leading-tight text-[#17111F] cursor-pointer disabled:opacity-60 ${
                  a.tone === 'danger'
                    ? 'bg-[#EF5B5B] hover:bg-[#D94343]'
                    : a.tone === 'primary'
                      ? 'bg-[#F2C230] hover:bg-[#E5B320]'
                      : 'bg-[#FFFDF7] hover:bg-[#EAE0CE]'
                }`}
              >
                {a.icon}
                <span className="min-w-0 break-words">{a.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
