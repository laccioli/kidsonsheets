import type { ReactNode } from 'react'

interface GmSceneTitleProps {
  id: string
  /** Ícone solto ao lado do título. */
  icon: ReactNode
  /** Classe de cor do ícone. */
  seal: string
  children: ReactNode
  /** Classes a mais no título (cor do texto, espaçamento). */
  className?: string
}

/** Título de cartão da guia Cenas: ícone solto e nome em fonte de display, como na ficha. */
export function GmSceneTitle({ id, icon, seal, children, className = '' }: GmSceneTitleProps) {
  return (
    <h2 id={id} className={`m-0 flex items-center gap-2 font-display text-xl uppercase tracking-wide leading-none ${className}`}>
      <span aria-hidden="true" className={`shrink-0 inline-flex [&>svg]:h-5 [&>svg]:w-5 ${seal}`}>
        {icon}
      </span>
      <span className="min-w-0">{children}</span>
    </h2>
  )
}
