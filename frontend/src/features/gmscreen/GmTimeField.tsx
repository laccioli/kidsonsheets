import type { KeyboardEvent } from 'react'
import { completeTime, maskTime } from './sceneSupport'

interface GmTimeFieldProps {
  value: string
  onChange: (value: string) => void
  /** Ao sair do campo ou no Enter, já com o valor completado. */
  onComplete?: (value: string) => void
  className: string
  testId?: string
  ariaLabel?: string
  inputRef?: (el: HTMLInputElement | null) => void
  onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void
}

/** Campo de hora do dia: só 00:00, com dois-pontos automáticos e valor completado ao sair. */
export function GmTimeField({ value, onChange, onComplete, className, testId, ariaLabel, inputRef, onKeyDown }: GmTimeFieldProps) {
  const finish = () => {
    const done = completeTime(value)
    if (done !== value) onChange(done)
    onComplete?.(done)
  }
  return (
    <input
      ref={inputRef}
      type="text"
      inputMode="numeric"
      data-testid={testId}
      aria-label={ariaLabel}
      maxLength={5}
      value={value}
      placeholder="00:00"
      onChange={(e) => onChange(maskTime(e.target.value, value))}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === 'Enter') finish()
        onKeyDown?.(e)
      }}
      className={className}
    />
  )
}
