import { useState, type FormEvent } from 'react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import type { PresetItem } from '../../../types/presets'
import type { BackpackItem } from '../../../types/sheet'
import { useBump } from '../../../lib/motion'
import { QuickItemIcon, TabBackpackIcon } from '../icons/KobIcons'

interface BackpackTabProps {
  items: BackpackItem[]
  quickItems: PresetItem[]
  onQuickAdd: (name: string) => void
  onAddCustom: (item: BackpackItem) => void
  onUpdate: (id: string, patch: Partial<Omit<BackpackItem, 'id'>>) => void
  onRemove: (id: string) => void
}

export function BackpackTab({
  items,
  quickItems,
  onQuickAdd,
  onAddCustom,
  onUpdate,
  onRemove,
}: BackpackTabProps) {
  const [newName, setNewName] = useState('')

  const handleAdd = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed) return
    onAddCustom({
      id: crypto.randomUUID(),
      name: trimmed.slice(0, 60),
      quantity: 1,
      notes: '',
    })
    setNewName('')
  }

  return (
    <div className="space-y-4">
      {/* 8 itens rápidos com ícones ilustrados */}
      <div>
        <div className="flex items-baseline justify-between gap-2 mb-2">
          <h3 className="font-display text-lg uppercase tracking-wide text-[#17111F]">
            Bolso Rápido Anos 80
          </h3>
          <span className="text-xs font-medium text-[#5E4E70]">
            1 clique adiciona · repetir soma
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {quickItems.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`backpack-quick-${preset.id}`}
              onClick={() => onQuickAdd(preset.name)}
              className="min-h-[44px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230]/40 text-left text-xs font-bold text-[#17111F] shadow-[2px_2px_0_#17111F] active:translate-x-[1px] active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
            >
              <QuickItemIcon itemId={preset.id} className="w-6 h-6 shrink-0" />
              <span className="leading-tight line-clamp-2">{preset.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Novo item livre */}
      <form onSubmit={handleAdd} className="flex items-center gap-2 pt-2 border-t-2 border-dashed border-[#C7B9A1]">
        <input
          type="text"
          maxLength={60}
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Outro item..."
          aria-label="Nome do novo item"
          className="flex-1 min-h-[42px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-1.5 text-[15px] text-[#17111F] placeholder:text-[#6E5D80] focus:outline-none focus:border-[#6B3FA0]"
        />
        <button
          type="submit"
          disabled={!newName.trim()}
          className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#3FB5A8] hover:bg-[#2F9E91] disabled:opacity-50 font-display text-base uppercase tracking-wide text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Guardar</span>
        </button>
      </form>

      {/* Lista de cartões na mochila */}
      <div className="space-y-2">
        <h3 className="font-display text-lg uppercase tracking-wide text-[#17111F]">
          Dentro da Mochila ({items.length}/60)
        </h3>

        {items.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-[#B8A990] bg-[#FAF5EC]/70 p-6 text-center">
            <TabBackpackIcon className="w-10 h-10 mx-auto mb-2" />
            <p className="text-[15px] font-medium text-[#5E4E70]">
              Sua mochila está vazia. Pegue uma lanterna ou walkie-talkie antes de sair!
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div
                key={item.id}
                data-testid="backpack-item"
                className="kob-slide-in rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] px-3 py-2 shadow-[2px_2px_0_#17111F]"
              >
                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-2 gap-y-1 sm:flex">
                  {/* Controle compacto de quantidade */}
                  <div className="inline-flex items-center rounded-md border-2 border-[#17111F] bg-[#F2C230] shrink-0 max-sm:col-start-1 max-sm:row-start-1 justify-self-start">
                    <button
                      type="button"
                      aria-label={`Diminuir quantidade de ${item.name}`}
                      onClick={() =>
                        onUpdate(item.id, { quantity: Math.max(1, item.quantity - 1) })
                      }
                      className="w-7 h-7 inline-flex items-center justify-center text-[#17111F] hover:bg-[#E5B320] cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <QuantityInput
                      name={item.name}
                      quantity={item.quantity}
                      onChange={(quantity) => onUpdate(item.id, { quantity })}
                    />
                    <button
                      type="button"
                      aria-label={`Aumentar quantidade de ${item.name}`}
                      onClick={() =>
                        onUpdate(item.id, { quantity: Math.min(99, item.quantity + 1) })
                      }
                      className="w-7 h-7 inline-flex items-center justify-center text-[#17111F] hover:bg-[#E5B320] cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <input
                    type="text"
                    maxLength={60}
                    aria-label="Nome do item"
                    value={item.name}
                    onChange={(e) =>
                      onUpdate(item.id, { name: e.target.value.slice(0, 60) || 'Item' })
                    }
                    className="kob-ink-field flex-1 min-w-0 px-1.5 py-0.5 text-[16px] font-bold text-[#17111F] max-sm:col-span-3 max-sm:row-start-2"
                  />

                  <button
                    type="button"
                    aria-label={`Remover ${item.name}`}
                    onClick={() => onRemove(item.id)}
                    className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded text-[#B8282E] hover:bg-[#FDECEB] cursor-pointer max-sm:col-start-3 max-sm:row-start-1"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                <input
                  type="text"
                  maxLength={200}
                  aria-label={`Notas sobre ${item.name}`}
                  value={item.notes}
                  onChange={(e) => onUpdate(item.id, { notes: e.target.value })}
                  placeholder="Anotação (pilhas, onde achou...)"
                  className="kob-ink-field w-full mt-1 px-1.5 py-0.5 text-[15px] text-[#4A3B5C]"
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

/** Quantidade do item: dá um pulso quando o número muda (somar item repetido, + ou -). */
function QuantityInput({
  name,
  quantity,
  onChange,
}: {
  name: string
  quantity: number
  onChange: (quantity: number) => void
}) {
  const bump = useBump(quantity)
  return (
    <span key={bump} className={`inline-flex ${bump > 0 ? 'kob-bump' : ''}`}>
      <input
        type="number"
        min={1}
        max={99}
        aria-label={`Quantidade de ${name}`}
        value={quantity}
        onChange={(e) => {
          const n = Number.parseInt(e.target.value, 10)
          onChange(Number.isNaN(n) ? 1 : Math.max(1, Math.min(99, n)))
        }}
        className="w-9 bg-transparent text-center font-display text-base text-[#17111F] focus:outline-none"
      />
    </span>
  )
}
