import { HeadlightTokenGraphic } from '../icons/KobIcons'

export interface TokenFx {
  /** Sobe a cada mudança: reinicia a entrada curta mesmo com cliques seguidos. */
  n: number
}

interface TokenButtonProps {
  index: number
  lit: boolean
  fx?: TokenFx
  onToggle: () => void
}

/**
 * Token (farol). Aceso tem brilho fixo (halo de pontos do desenho + sombra estática);
 * ao mudar de estado só faz uma entrada curta (opacidade e escala, 160 ms). Sem animação contínua.
 */
export function TokenButton({ index, lit, fx, onToggle }: TokenButtonProps) {
  return (
    <button
      type="button"
      data-testid={`token-${index}`}
      aria-pressed={lit}
      aria-label={`Token ${index + 1} (${lit ? 'aceso' : 'apagado'})`}
      onClick={onToggle}
      className="relative w-full min-w-0 max-w-[72px] aspect-square min-h-[48px] rounded-full p-0 bg-transparent border-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B]"
    >
      <span
        key={`token-${fx?.n ?? 0}`}
        className={`block w-full h-full ${fx ? 'kob-token-in' : ''}`}
        style={lit ? { filter: 'drop-shadow(0 0 5px rgba(217, 224, 74, 0.7))' } : undefined}
      >
        <HeadlightTokenGraphic lit={lit} index={index} />
      </span>
    </button>
  )
}
