export interface PileTab<T extends string> {
  card: T
  label: string
  /** Cores do marcador (fundo e texto). */
  color: string
}

interface GmPileTabsProps<T extends string> {
  tabs: readonly PileTab<T>[]
  open: T | 'none'
  onPick: (card: T) => void
}

/** Marca-páginas no topo da pilha: trocam o cartão da frente sem recolher. */
export function GmPileTabs<T extends string>({ tabs, open, onPick }: GmPileTabsProps<T>) {
  return (
    <nav aria-label="Trocar o cartão expandido" className="kob-pile-tabs">
      {tabs.map((tab) => (
        <button
          key={tab.card}
          type="button"
          data-testid="gm-pile-tab"
          aria-pressed={open === tab.card}
          onClick={() => onPick(tab.card)}
          className={`kob-pile-tab font-display uppercase tracking-wide ${tab.color}`}
        >
          {tab.label}
        </button>
      ))}
    </nav>
  )
}
