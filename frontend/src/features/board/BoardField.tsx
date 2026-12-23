import { useLayoutEffect, useRef } from 'react'

interface BoardFieldProps {
  name: 'title' | 'body'
  label: string
  placeholder: string
  value: string
  maxLength: number
  /** Recebe o cursor ao aparecer: no fim do texto ou com ele todo selecionado. */
  focus: 'end' | 'all' | null
  onType: (value: string) => void
  /** Campo de uma linha: o que o `Enter` faz. Sem isto, ele quebra a linha. */
  onEnter?: (field: HTMLTextAreaElement) => void
  /** Rótulo da tecla no teclado do celular. */
  enterHint?: 'done' | 'next'
  onLeave: () => void
}

/**
 * Texto da peça em escrita. O espelho invisível tem a mesma letra e dá a altura ao papel; o campo
 * fica por cima dele, sem caixa.
 */
export function BoardField({
  name,
  label,
  placeholder,
  value,
  maxLength,
  focus,
  onType,
  onEnter,
  enterHint,
  onLeave,
}: BoardFieldProps) {
  const ref = useRef<HTMLTextAreaElement | null>(null)
  useLayoutEffect(() => {
    const field = ref.current
    if (!field || !focus) return
    field.focus({ preventScroll: true })
    field.setSelectionRange(focus === 'all' ? 0 : field.value.length, field.value.length)
  }, [focus])

  return (
    <span className="kob-board-field">
      {/* O espaço no fim dá altura à última linha quando ela está vazia. */}
      <span aria-hidden="true">{`${value || placeholder} `}</span>
      <textarea
        ref={ref}
        data-field={name}
        data-testid={`board-field-${name}`}
        aria-label={label}
        placeholder={placeholder}
        rows={1}
        maxLength={maxLength}
        autoComplete="off"
        enterKeyHint={enterHint}
        value={value}
        onChange={(e) => {
          const text = e.target.value
          if (!onEnter) {
            onType(text)
            return
          }
          // Teclado de celular que não avisa o `Enter` no `keydown`.
          if ((e.nativeEvent as InputEvent).inputType === 'insertLineBreak') onEnter(e.target)
          else onType(text.replace(/\s*[\r\n]+\s*/g, ' '))
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || !onEnter || e.nativeEvent.isComposing) return
          e.preventDefault()
          // Tecla segurada: o `Enter` que abriu a escrita não pode fechá-la.
          if (!e.repeat) onEnter(e.currentTarget)
        }}
        onBlur={(e) => {
          // Troca de janela: o campo continua sendo o elemento em foco.
          if (document.activeElement === e.currentTarget) return
          const next = e.relatedTarget
          const piece = e.currentTarget.closest('[data-piece]')
          if (next instanceof Element && next.matches('[data-field]') && piece?.contains(next)) return
          onLeave()
        }}
      />
    </span>
  )
}
