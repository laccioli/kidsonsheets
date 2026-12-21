import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { nameKey } from '../../lib/text'
import type { PresetArchetype } from '../../types/presets'
import { ATTRIBUTE_ORDER } from '../../types/sheet'
import { MenuDialog } from '../sheet/components/MenuDialog'
import { PolyhedralDie } from '../sheet/dice/PolyhedralDie'

interface GmNpcTropeMenuProps {
  archetypes: PresetArchetype[]
  /** O NPC já tem dados definidos, que o tropo vai substituir. */
  willReplace: boolean
  onPick: (archetype: PresetArchetype) => void
  onClose: () => void
}

/** Lista de tropos: escolher preenche o nome do tropo e os seis dados do NPC. */
export function GmNpcTropeMenu({ archetypes, willReplace, onPick, onClose }: GmNpcTropeMenuProps) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = nameKey(query)
    return q ? archetypes.filter((a) => nameKey(a.name).includes(q)) : archetypes
  }, [archetypes, query])

  return (
    <MenuDialog
      kicker="Ficha do NPC"
      title="Escolher tropo"
      testId="gm-npc-trope-dialog"
      onClose={onClose}
      widthClass="max-w-3xl"
    >
      <div className="p-4 space-y-3">
        {willReplace && (
          <p role="status" className="m-0 text-[13px] leading-snug text-[#8A4F08]">
            Os dados atuais serão substituídos.
          </p>
        )}
        <label className="relative block">
          <span className="sr-only">Buscar tropo</span>
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B3FA0]"
            aria-hidden="true"
          />
          <input
            type="search"
            data-autofocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar tropo..."
            className="w-full min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] pl-9 pr-3 text-[15px] max-[70rem]:text-[16px] focus:outline-none focus:border-[#6B3FA0]"
          />
        </label>

        {filtered.length === 0 ? (
          <p className="text-[15px] text-[#5E4E70] italic py-4 text-center">Nenhum tropo com esse nome.</p>
        ) : (
          <ul className="m-0 p-0 list-none grid grid-cols-1 min-[44rem]:grid-cols-2 gap-2">
            {filtered.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onPick(a)}
                  className="w-full text-left rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#F3EADB] p-2.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                >
                  <span className="block font-display text-lg uppercase tracking-wide leading-tight">{a.name}</span>
                  <span className="mt-1.5 flex gap-1">
                    {ATTRIBUTE_ORDER.map((id) => (
                      <PolyhedralDie key={id} die={a.dice[id]} className="w-7 h-7" />
                    ))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </MenuDialog>
  )
}
