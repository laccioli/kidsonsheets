import { useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { nameKey } from '../../lib/text'

interface GmNpcCategoryPickerProps {
  categories: string[]
  value: string
  onChange: (category: string) => void
  /** Dá nome único ao rótulo quando há mais de um seletor na tela. */
  idPrefix: string
}

const CHIP =
  'min-h-[28px] max-[70rem]:min-h-[44px] max-w-full truncate inline-flex items-center whitespace-nowrap px-2.5 max-[70rem]:px-3 rounded-full border-2 text-xs font-bold cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B]'
const ON = 'bg-[#F2C230] border-[#17111F] text-[#17111F]'
const OFF = 'bg-[#FFFDF7] border-[#17111F]/40 text-[#4A3B5C] hover:border-[#17111F]'

/** Seletor de categoria: pílulas prontas e o `+` que dá lugar a um campo para escrever outra. */
export function GmNpcCategoryPicker({ categories, value, onChange, idPrefix }: GmNpcCategoryPickerProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const cancelRef = useRef(false)
  const current = value.trim()
  const isCustom = current !== '' && !categories.some((c) => nameKey(c) === nameKey(current))

  const commit = () => {
    if (cancelRef.current) return
    const v = draft.trim().slice(0, 40)
    setEditing(false)
    if (!v) return
    const existing = categories.find((c) => nameKey(c) === nameKey(v))
    onChange(existing ?? v)
  }

  return (
    <div
      data-testid="gm-npc-category"
      className="flex flex-wrap items-center gap-1.5"
      role="group"
      aria-labelledby={`${idPrefix}-label`}
    >
      <span
        id={`${idPrefix}-label`}
        className="max-[44rem]:basis-full text-xs font-bold uppercase tracking-wide text-[#5E4E70] mr-1"
      >
        Categoria
      </span>
      {categories.map((c) => {
        const on = nameKey(c) === nameKey(current)
        return (
          <button
            key={c}
            type="button"
            aria-pressed={on}
            onClick={() => {
              if (!on) onChange(c)
            }}
            className={`${CHIP} ${on ? ON : OFF}`}
          >
            {c}
          </button>
        )
      })}
      {isCustom && !editing && (
        <button
          type="button"
          data-testid="gm-npc-category-custom-chip"
          aria-pressed="true"
          className={`${CHIP} max-w-full truncate ${ON}`}
        >
          {current}
        </button>
      )}
      {editing ? (
        <input
          type="text"
          data-testid="gm-npc-category-input"
          maxLength={40}
          autoFocus
          aria-label="Outra categoria"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              commit()
            } else if (e.key === 'Escape') {
              e.preventDefault()
              e.stopPropagation()
              cancelRef.current = true
              setEditing(false)
            }
          }}
          placeholder="Comerciantes, vizinhos..."
          className="kob-ink-field min-w-0 w-40 max-[70rem]:flex-1 max-[70rem]:w-auto max-[70rem]:min-h-[44px] px-1.5 py-0.5 text-sm max-[70rem]:text-[16px] text-[#322640]"
        />
      ) : (
        <button
          type="button"
          data-testid="gm-npc-category-custom"
          aria-label="Escrever outra categoria"
          title="Escrever outra categoria"
          onClick={() => {
            cancelRef.current = false
            setDraft(isCustom ? current : '')
            setEditing(true)
          }}
          className={`min-h-[28px] min-w-[28px] max-[70rem]:min-h-[44px] max-[70rem]:min-w-[44px] inline-flex items-center justify-center rounded-full border-2 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${OFF}`}
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={2.5} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
