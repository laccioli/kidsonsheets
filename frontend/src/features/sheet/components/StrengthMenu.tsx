import { useMemo, useState } from 'react'
import { Check, PencilLine, Search } from 'lucide-react'
import { nameKey } from '../../../lib/text'
import type { PresetStrength } from '../../../types/presets'
import { MenuDialog } from './MenuDialog'

interface StrengthMenuProps {
  strengths: PresetStrength[]
  /** Nomes dos pontos fortes que a ficha já tem (para marcar). */
  ownedNames: string[]
  onPick: (strength: PresetStrength | null) => void
  onClose: () => void
}

export function StrengthMenu({ strengths, ownedNames, onPick, onClose }: StrengthMenuProps) {
  const [query, setQuery] = useState('')
  const owned = useMemo(() => new Set(ownedNames.map(nameKey)), [ownedNames])
  const filtered = useMemo(() => {
    const q = nameKey(query)
    if (!q) return strengths
    return strengths.filter((s) => nameKey(`${s.name} ${s.name_en} ${s.description}`).includes(q))
  }, [strengths, query])
  // Duas colunas encaixadas (cada cartão com a altura do próprio texto, espaçamento igual, sem vão): o próximo
  // cartão vai para a coluna mais curta, estimada pelo tamanho do texto. `i` guarda a ordem original, usada
  // no celular, onde as duas listas viram uma só.
  const columns = useMemo(() => {
    const cols: { s: PresetStrength; i: number }[][] = [[], []]
    const height = [0, 0]
    filtered.forEach((s, i) => {
      const c = height[1] < height[0] ? 1 : 0
      cols[c].push({ s, i })
      height[c] += 2.4 + Math.ceil(s.description.length / 52)
    })
    return cols
  }, [filtered])

  return (
    <MenuDialog kicker="Habilidades do personagem" title="Adicionar ponto forte" testId="strength-menu" onClose={onClose} widthClass="max-w-4xl">
      <div className="p-4 space-y-3">
        <p data-testid="fa-legend" className="text-[13px] leading-snug text-[#5E4E70]">
          FA = Ficha de Adversidade (os tokens) · MJ = Mestre de Jogo · PNJ = personagem do mestre
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <label className="relative flex-1">
            <span className="sr-only">Buscar ponto forte</span>
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B3FA0]" aria-hidden="true" />
            <input
              type="search"
              data-autofocus
              data-testid="strength-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nome ou descrição..."
              className="w-full min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] pl-9 pr-3 text-[15px] focus:outline-none focus:border-[#6B3FA0]"
            />
          </label>
          <button
            type="button"
            data-testid="strength-option-blank"
            onClick={() => onPick(null)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-lg uppercase tracking-wide text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer"
          >
            <PencilLine className="w-4 h-4" aria-hidden="true" />
            <span>Criar a minha</span>
          </button>
        </div>

        {filtered.length === 0 ? (
          <p className="text-[15px] text-[#5E4E70] italic py-4 text-center">Nenhum ponto forte com essa busca.</p>
        ) : (
          <div data-testid="strength-options" className="flex flex-col gap-2 md:grid md:grid-cols-2 md:items-start">
          {columns.map((col, c) => (
          <ul key={c} className="contents md:flex md:flex-col md:gap-2">
            {col.map(({ s, i }) => {
              const has = owned.has(nameKey(s.name))
              return (
                <li key={s.id} style={{ order: i }}>
                  <button
                    type="button"
                    data-testid={`strength-option-${s.id}`}
                    onClick={() => onPick(s)}
                    className={`w-full text-left rounded-lg border-2 px-3 py-2 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                      has
                        ? 'bg-[#EAE0CE]/80 border-[#9E8C72] hover:border-[#17111F]'
                        : 'bg-[#FAF5EC] border-[#17111F] shadow-[2px_2px_0_#17111F] hover:bg-[#FFFDF7]'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="font-display text-xl tracking-wide text-[#17111F] leading-tight">
                        {s.name}
                      </span>
                      {has && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#166960] bg-[#E2F5F3] border border-[#3FB5A8] rounded-full px-2 py-0.5 shrink-0">
                          <Check className="w-3 h-3" aria-hidden="true" />
                          Na ficha
                        </span>
                      )}
                    </span>
                    <span className="block mt-0.5 text-[15px] leading-snug text-[#322640]">{s.description}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          ))}
          </div>
        )}
      </div>
    </MenuDialog>
  )
}
