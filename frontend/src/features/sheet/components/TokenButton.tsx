import { ArcadeCoin } from '../icons/ArcadeCoin'

export interface TokenFx {
  /** Sobe a cada mudança: reinicia a animação mesmo com cliques seguidos. */
  n: number
  /** Atraso (0 a 40 ms) para as moedas que mudam juntas não girarem no mesmo quadro. */
  delay: number
}

interface TokenButtonProps {
  index: number
  lit: boolean
  fx?: TokenFx
  onToggle: () => void
}

/**
 * Moeda de fliperama. Parada o resto do tempo; ao mudar de estado dá um giro curto no eixo Y
 * e um brilho diagonal passa pela face. Só CSS (index.css); sem movimento com prefers-reduced-motion.
 */
export function TokenButton({ index, lit, fx, onToggle }: TokenButtonProps) {
  return (
    <button
      type="button"
      data-testid={`token-${index}`}
      aria-pressed={lit}
      aria-label={`Token ${index + 1} (${lit ? 'aceso' : 'apagado'})`}
      onClick={onToggle}
      className="relative flex-1 min-w-[50px] max-w-[76px] aspect-square rounded-full p-0 bg-transparent border-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#F2C230]"
    >
      <span
        key={`coin-${fx?.n ?? 0}`}
        className={`block w-full h-full ${fx ? 'kob-coin-flip' : ''} ${lit ? '' : 'opacity-80'}`}
        style={fx ? { animationDelay: `${fx.delay}ms` } : undefined}
      >
        <ArcadeCoin lit={lit} />
      </span>
      {fx && (
        <span
          key={`shine-${fx.n}`}
          className="kob-coin-shine kob-coin-shine-run"
          style={{ ['--d' as string]: `${fx.delay}ms` }}
          aria-hidden="true"
        />
      )}
    </button>
  )
}
