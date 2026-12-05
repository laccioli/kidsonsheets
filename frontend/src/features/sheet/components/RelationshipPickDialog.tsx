import { UserRound } from 'lucide-react'
import type { PublicSheetCard } from '../../../types/campaign'
import { MenuDialog } from './MenuDialog'

interface RelationshipPickDialogProps {
  /** Personagens da mesa, sem a própria ficha. */
  options: PublicSheetCard[]
  currentTargetId: string | null
  onPick: (sheet: PublicSheetCard) => void
  onClose: () => void
}

export function RelationshipPickDialog({
  options,
  currentTargetId,
  onPick,
  onClose,
}: RelationshipPickDialogProps) {
  return (
    <MenuDialog
      kicker="Quem está na mesa"
      title="Escolher personagem"
      testId="relationship-pick-dialog"
      widthClass="max-w-lg"
      onClose={onClose}
    >
      <ul className="m-0 list-none space-y-2 p-4">
        {options.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              data-testid="relationship-pick-option"
              data-sheet-id={s.id}
              onClick={() => onPick(s)}
              className={`min-h-[56px] w-full flex items-center gap-3 rounded-lg border-2 border-[#17111F] px-3 py-2 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#6B3FA0] ${
                s.id === currentTargetId ? 'bg-[#EAE0CE]' : 'bg-[#FFFDF7] hover:bg-[#EAE0CE]'
              }`}
            >
              <span className="h-11 w-11 shrink-0 overflow-hidden rounded-md border-2 border-[#17111F] bg-[#EAE0CE] flex items-center justify-center text-[#6B3FA0]">
                {s.portrait_url ? (
                  <img src={s.portrait_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <UserRound className="h-5 w-5" aria-hidden="true" />
                )}
              </span>
              <span className="min-w-0 flex flex-col">
                <span className="font-display text-lg uppercase tracking-wide text-[#17111F] leading-tight break-words">
                  {s.name.trim() || 'Personagem sem nome'}
                </span>
                <span className="text-xs font-semibold text-[#5E4E70] break-words">
                  {s.archetype.trim() || 'Tropo livre'}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </MenuDialog>
  )
}
