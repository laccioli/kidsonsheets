import { Maximize2, Minimize2 } from 'lucide-react'
import { BTN_SQUARE } from './sceneSupport'

interface GmExpandButtonProps {
  /** Nome do cartão, para o leitor de tela. */
  label: string
  expanded: boolean
  onToggle: () => void
  className?: string
}

/** Expande o cartão para a altura toda da coluna e volta ao tamanho normal. */
export function GmExpandButton({ label, expanded, onToggle, className = '' }: GmExpandButtonProps) {
  const Icon = expanded ? Minimize2 : Maximize2
  const action = expanded ? 'Recolher' : 'Expandir'
  return (
    <button
      type="button"
      data-testid="gm-expand"
      aria-expanded={expanded}
      aria-label={`${action} ${label}`}
      title={action}
      onClick={onToggle}
      className={`${BTN_SQUARE} bg-[#FFFDF7] hover:bg-[#F3EADB] text-[#17111F] ${className}`}
    >
      <Icon className="w-4 h-4" aria-hidden="true" />
    </button>
  )
}
