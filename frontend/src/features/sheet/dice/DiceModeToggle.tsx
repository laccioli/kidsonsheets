import { Dices, Pencil } from 'lucide-react'

export type DiceMode = 'edit' | 'roll'

interface DiceModeToggleProps {
  mode: DiceMode
  onChange: (mode: DiceMode) => void
  linkedToCampaign?: boolean
}

/** Linha acima dos seis dados para alternar entre trocar o dado e rolar na ficha. */
export function DiceModeToggle({
  mode,
  onChange,
  linkedToCampaign = false,
}: DiceModeToggleProps) {
  const isEdit = mode === 'edit'
  const isRoll = mode === 'roll'
  const hintText = isEdit
    ? 'Clique num dado para trocar.'
    : linkedToCampaign
      ? 'Clique num dado para rolar. O mestre vê as rolagens.'
      : 'Clique num dado para rolar.'

  return (
    <div className="mb-1.5 tall:mb-1 flex items-center justify-between gap-2 min-w-0">
      <p className="min-w-0 text-xs font-bold text-[#E4D6F8] leading-snug">
        {hintText}
      </p>

      <div
        role="group"
        aria-label="Modo dos dados"
        data-testid="dice-mode-toggle"
        className="shrink-0 inline-flex items-center rounded-full border-2 border-[#17111F] bg-[#FFFDF7] p-0.5 shadow-[2px_2px_0_#11081F]"
      >
        <button
          type="button"
          data-testid="dice-mode-edit"
          aria-pressed={isEdit}
          onClick={() => onChange('edit')}
          className={`lg:h-[30px] px-2.5 sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold leading-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
            isEdit
              ? 'bg-[#F2C230] text-[#17111F] shadow-[inset_0_0_0_1.5px_#17111F]'
              : 'text-[#4A3B5C] hover:text-[#17111F] hover:bg-[#EAE0CE]'
          }`}
        >
          <Pencil className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Edição</span>
        </button>

        <button
          type="button"
          data-testid="dice-mode-roll"
          aria-pressed={isRoll}
          onClick={() => onChange('roll')}
          className={`lg:h-[30px] px-2.5 sm:px-3 rounded-full inline-flex items-center justify-center gap-1.5 text-xs font-bold leading-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
            isRoll
              ? 'bg-[#F2C230] text-[#17111F] shadow-[inset_0_0_0_1.5px_#17111F]'
              : 'text-[#4A3B5C] hover:text-[#17111F] hover:bg-[#EAE0CE]'
          }`}
        >
          <Dices className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Rolagem</span>
        </button>
      </div>
    </div>
  )
}
