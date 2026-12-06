import { useId, useState, type FormEvent } from 'react'
import { Minus, Plus } from 'lucide-react'
import {
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  type AttributeId,
  type Injury,
} from '../../../types/sheet'
import { MenuDialog } from './MenuDialog'

interface InjuryDialogProps {
  /** Desvantagem existente ao editar; `null` ao adicionar um novo. */
  initial: Injury | null
  onSave: (draft: Omit<Injury, 'id'>) => void
  onClose: () => void
}

/** Opções comuns (texto próprio) com o atributo sugerido. */
const INJURY_PRESETS: { name: string; stat: AttributeId }[] = [
  { name: 'Joelho ralado', stat: 'flight' },
  { name: 'Tornozelo torcido', stat: 'flight' },
  { name: 'Braço machucado', stat: 'brawn' },
  { name: 'Mão cortada', stat: 'fight' },
  { name: 'Olho roxo', stat: 'charm' },
  { name: 'Dor de cabeça', stat: 'brains' },
  { name: 'Exausto', stat: 'brawn' },
  { name: 'Apavorado', stat: 'grit' },
  { name: 'Resfriado', stat: 'brains' },
  { name: 'Óculos quebrados', stat: 'brains' },
]

export function InjuryDialog({ initial, onSave, onClose }: InjuryDialogProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [stat, setStat] = useState<AttributeId | null>(initial?.stat ?? null)
  const [penalty, setPenalty] = useState(() =>
    initial ? Math.max(1, Math.min(5, Math.round(initial.penalty || 1))) : 1,
  )
  const [picking, setPicking] = useState(initial === null)
  const groupLabelId = useId()
  const formId = useId()

  const canSave = name.trim().length > 0

  const submit = () => {
    const trimmed = name.trim().slice(0, 60)
    if (!trimmed) return
    onSave({
      name: trimmed,
      stat,
      penalty: stat ? Math.max(1, Math.min(5, penalty)) : 1,
    })
  }

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    submit()
  }

  return (
    <MenuDialog
      kicker={initial ? 'Editar desvantagem' : 'Nova desvantagem'}
      title="Desvantagem"
      testId="injury-dialog"
      widthClass="max-w-lg"
      onClose={onClose}
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            data-testid="injury-cancel"
            onClick={onClose}
            className="min-h-[42px] px-4 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#FFFDF7] text-[15px] font-bold text-[#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            Cancelar
          </button>
          {!picking && (
          <button
            type="submit"
            form={formId}
            data-testid="injury-save"
            disabled={!canSave}
            className="min-h-[42px] px-5 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-45 font-display text-lg uppercase tracking-wider text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            Salvar
          </button>
          )}
        </div>
      }
    >
      {picking ? (
        <div className="p-4 space-y-3">
          <p className="text-sm font-semibold text-[#4A3B5C]">Escolha uma opção comum ou crie a sua.</p>
          <ul data-testid="injury-presets" className="m-0 p-0 list-none flex flex-wrap gap-1.5">
            {INJURY_PRESETS.map((p) => (
              <li key={p.name}>
                <button
                  type="button"
                  data-testid="injury-preset"
                  data-stat={p.stat}
                  onClick={() => {
                    setName(p.name)
                    setStat(p.stat)
                    setPicking(false)
                  }}
                  className="min-h-[40px] px-3 py-1 rounded-lg border-2 border-[#17111F]/40 bg-[#FAF5EC] hover:border-[#17111F] hover:bg-[#FFFDF7] text-sm font-bold text-[#322640] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                >
                  {p.name}
                </button>
              </li>
            ))}
            {/* "Criar a minha" fecha a mesma fileira das opções prontas, com o + do botão de adicionar. */}
            <li>
              <button
                type="button"
                data-testid="injury-custom"
                onClick={() => setPicking(false)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-base uppercase tracking-wider text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
                Criar a minha
              </button>
            </li>
          </ul>
        </div>
      ) : (
      <form id={formId} onSubmit={handleFormSubmit} className="p-4 space-y-4">
        <div>
          <label
            htmlFor="injury-name-input"
            className="block text-xs font-bold uppercase tracking-wider text-[#4A3B5C] mb-1"
          >
            Nome da desvantagem
          </label>
          <input
            id="injury-name-input"
            data-testid="injury-name"
            data-autofocus=""
            type="text"
            required
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 60))}
            placeholder="Ex: Tornozelo torcido, óculos quebrados..."
            className="w-full min-h-[42px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-1.5 text-[15px] font-semibold text-[#17111F] placeholder:text-[#7D6E8F] placeholder:font-normal focus:outline-none focus:border-[#6B3FA0] focus:ring-3 focus:ring-[#F2C230]/55"
          />
        </div>

        <div role="group" aria-labelledby={groupLabelId}>
          <span
            id={groupLabelId}
            className="block text-xs font-bold uppercase tracking-wider text-[#4A3B5C] mb-1.5"
          >
            Penalidade em atributo
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              data-testid="injury-stat-none"
              aria-pressed={stat === null}
              onClick={() => setStat(null)}
              className={`min-h-[36px] px-3 py-1 rounded-lg border-2 text-sm font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
                stat === null
                  ? 'border-[#17111F] bg-[#26153F] text-[#FFFDF7] shadow-[2px_2px_0_#17111F]'
                  : 'border-[#17111F]/40 bg-[#FAF5EC] text-[#322640] hover:border-[#17111F] hover:bg-[#FFFDF7]'
              }`}
            >
              Nenhuma
            </button>
            {ATTRIBUTE_ORDER.map((attrId) => {
              const active = stat === attrId
              return (
                <button
                  key={attrId}
                  type="button"
                  data-testid={`injury-stat-${attrId}`}
                  aria-pressed={active}
                  onClick={() => setStat(attrId)}
                  className={`min-h-[36px] px-3 py-1 rounded-lg border-2 text-sm font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
                    active
                      ? 'border-[#B8282E] bg-[#FDECEB] text-[#7A181D] shadow-[2px_2px_0_#7A181D]'
                      : 'border-[#17111F]/40 bg-[#FAF5EC] text-[#322640] hover:border-[#17111F] hover:bg-[#FFFDF7]'
                  }`}
                >
                  {ATTRIBUTE_LABELS[attrId]}
                </button>
              )
            })}
          </div>
        </div>

        {stat !== null && (
          <div className="rounded-lg border-2 border-[#B8282E]/50 bg-[#FDECEB]/75 px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-xs font-bold uppercase tracking-wider text-[#7A181D]">
                Valor da penalidade
              </span>
              <span className="block text-sm font-semibold text-[#B8282E]">
                −{penalty} em {ATTRIBUTE_LABELS[stat]}
              </span>
            </div>

            <div className="inline-flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                data-testid="injury-penalty-minus"
                aria-label="Diminuir penalidade"
                disabled={penalty <= 1}
                onClick={() => setPenalty((p) => Math.max(1, p - 1))}
                className="h-[34px] w-[34px] max-lg:h-11 max-lg:w-11 rounded-md border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] disabled:opacity-35 inline-flex items-center justify-center text-[#17111F] cursor-pointer"
              >
                <Minus className="w-4 h-4" aria-hidden="true" />
              </button>
              <span
                data-testid="injury-penalty"
                data-value={String(penalty)}
                className="min-w-[36px] text-center font-display text-xl text-[#B8282E] px-2 py-0.5 rounded-md border-2 border-[#B8282E] bg-[#FFFDF7]"
              >
                {penalty}
              </span>
              <button
                type="button"
                data-testid="injury-penalty-plus"
                aria-label="Aumentar penalidade"
                disabled={penalty >= 5}
                onClick={() => setPenalty((p) => Math.min(5, p + 1))}
                className="h-[34px] w-[34px] max-lg:h-11 max-lg:w-11 rounded-md border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] disabled:opacity-35 inline-flex items-center justify-center text-[#17111F] cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </form>
      )}
    </MenuDialog>
  )
}
