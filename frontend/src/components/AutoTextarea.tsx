import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react'

interface AutoTextareaProps
  extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange' | 'rows'> {
  value: string
  onValueChange: (value: string) => void
  /** Linhas mínimas quando vazio. */
  minRows?: number
  /** Campo de uma frase só: Enter não quebra linha, mas o texto longo quebra sozinho. */
  singleLine?: boolean
}

function fitHeight(el: HTMLTextAreaElement) {
  el.style.height = 'auto'
  const borders = el.offsetHeight - el.clientHeight
  el.style.height = `${el.scrollHeight + borders}px`
}

/**
 * Área de texto que cresce com o conteúdo, para nada ficar cortado na ficha.
 * Mede a altura real (scrollHeight) e refaz a conta quando a largura muda.
 */
export function AutoTextarea({
  value,
  onValueChange,
  minRows = 1,
  singleLine = false,
  className = '',
  onKeyDown,
  ...rest
}: AutoTextareaProps) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    fitHeight(el)
    // A fonte do site pode chegar depois do primeiro desenho e mudar as quebras de linha sem mudar a largura.
    // Vale também ao digitar: um caractere novo pode pedir outro arquivo de fonte.
    if (!document.fonts || document.fonts.status === 'loaded') return
    let alive = true
    void document.fonts.ready.then(() => {
      if (alive) fitHeight(el)
    })
    return () => {
      alive = false
    }
  }, [value])

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let lastWidth = el.clientWidth
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== lastWidth) {
        lastWidth = el.clientWidth
        fitHeight(el)
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <textarea
      {...rest}
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) =>
        onValueChange(singleLine ? e.target.value.replace(/[\r\n]+/g, ' ') : e.target.value)
      }
      onKeyDown={(e) => {
        if (singleLine && e.key === 'Enter') e.preventDefault()
        onKeyDown?.(e)
      }}
      className={`block resize-none overflow-hidden ${className}`}
    />
  )
}
