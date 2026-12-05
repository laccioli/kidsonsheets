import { Bandage, Plus, Trash2 } from 'lucide-react'
import { ATTRIBUTE_LABELS, MAX_INJURIES, type Injury } from '../../../types/sheet'

interface InjuriesCardProps {
  injuries: Injury[]
  onAdd: () => void
  onEdit: (injury: Injury) => void
  onRemove: (id: string) => void
}

export function InjuriesCard({ injuries, onAdd, onEdit, onRemove }: InjuriesCardProps) {
  const atLimit = injuries.length >= MAX_INJURIES

  return (
    <section
      data-testid="injuries-section"
      aria-label="Desvantagens"
      className="kob-paper-sheet rounded-xl px-3 py-2.5 flex flex-col min-h-0 min-w-0 max-lg:max-h-[210px] lg:max-h-[136px] xl:max-h-[130px]"
    >
      <div className="flex items-center justify-between gap-2 mb-1.5 shrink-0 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Bandage className="w-5 h-5 shrink-0 text-[#B8282E]" aria-hidden="true" />
          <h2 className="font-display text-xl uppercase tracking-wide text-[#17111F] leading-none truncate">
            DESVANTAGENS
          </h2>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            data-testid="injuries-count"
            aria-label={`${injuries.length} de ${MAX_INJURIES} desvantagens`}
            className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#EAE0CE] border border-[#17111F]/50 text-[#17111F]"
          >
            {injuries.length}/{MAX_INJURIES}
          </span>

          <button
            type="button"
            data-testid="injury-add"
            disabled={atLimit}
            aria-haspopup="dialog"
            aria-label="Adicionar desvantagem"
            title={atLimit ? 'Limite de 12 desvantagens atingido' : 'Adicionar desvantagem'}
            onClick={onAdd}
            className="h-[30px] w-[30px] max-lg:h-11 max-lg:w-11 shrink-0 inline-flex items-center justify-center rounded-md border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-45 text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer p-0 focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto kob-scroll-compact pr-1">
        {injuries.length === 0 ? (
          <p className="text-[14px] text-[#5E4E70] italic py-1.5 leading-snug">
            Nenhuma desvantagem por enquanto.
          </p>
        ) : (
          <ul className="space-y-1">
            {injuries.map((injury) => (
              <li
                key={injury.id}
                data-testid="injury-item"
                className="flex items-center gap-1.5 rounded-md border border-[#17111F]/20 bg-[#FAF5EC] px-2 py-0.5 min-w-0"
              >
                <button
                  type="button"
                  onClick={() => onEdit(injury)}
                  title={`Editar desvantagem: ${injury.name}`}
                  className="flex-1 min-w-0 min-h-[26px] text-left text-[14px] font-bold text-[#17111F] hover:text-[#6B3FA0] truncate cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] rounded"
                >
                  {injury.name}
                </button>

                {injury.stat !== null && (
                  <span className="shrink-0 rounded border border-[#B8282E]/60 bg-[#FDECEB] px-1.5 py-0.5 text-[12px] font-bold leading-none text-[#B8282E]">
                    −{injury.penalty} {ATTRIBUTE_LABELS[injury.stat]}
                  </span>
                )}

                <button
                  type="button"
                  data-testid="injury-remove"
                  aria-label={`Remover desvantagem ${injury.name}`}
                  title="Remover desvantagem"
                  onClick={() => onRemove(injury.id)}
                  className="h-[26px] w-[26px] max-lg:h-11 max-lg:w-11 shrink-0 inline-flex items-center justify-center rounded text-[#B8282E] hover:bg-[#FDECEB] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B8282E]"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
