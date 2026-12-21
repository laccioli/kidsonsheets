import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { nameKey } from '../../lib/text'
import { ATTRIBUTE_LABELS } from '../../types/sheet'
import { MenuDialog } from '../sheet/components/MenuDialog'
import { BONDED_ACTIONS, type BondedAction } from './quickRules'

interface GmBondedActionsMenuProps {
  onClose: () => void
}

/** Menu de consulta das ações conjuntas (só leitura). */
export function GmBondedActionsMenu({ onClose }: GmBondedActionsMenuProps) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const q = nameKey(query)
    if (!q) return BONDED_ACTIONS
    return BONDED_ACTIONS.filter((a) => nameKey(`${a.name} ${a.text}`).includes(q))
  }, [query])
  // Duas colunas encaixadas: cada cartão tem a altura do próprio texto e o próximo vai para a coluna mais
  // curta, estimada pelo tamanho do texto. `i` guarda a ordem original, usada no celular (uma lista só).
  const columns = useMemo(() => {
    const cols: { action: BondedAction; i: number }[][] = [[], []]
    const height = [0, 0]
    filtered.forEach((action, i) => {
      const c = height[1] < height[0] ? 1 : 0
      cols[c].push({ action, i })
      height[c] += 2.4 + Math.ceil(action.text.length / 56)
    })
    return cols
  }, [filtered])

  return (
    <MenuDialog
      kicker="Regras rápidas"
      title="Ações conjuntas"
      testId="gm-bonded-menu"
      onClose={onClose}
      widthClass="max-w-4xl"
    >
      <div className="p-4 space-y-3">
        <p className="text-[13px] leading-snug text-[#5E4E70]">
          FA = Ficha de Adversidade (os tokens)
        </p>
        <label className="relative block">
          <span className="sr-only">Buscar ação conjunta</span>
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B3FA0]"
            aria-hidden="true"
          />
          <input
            type="search"
            data-autofocus
            data-testid="gm-bonded-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nome ou texto..."
            className="w-full min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] pl-9 pr-3 text-[15px] max-[70rem]:text-[16px] focus:outline-none focus:border-[#6B3FA0]"
          />
        </label>

        {filtered.length === 0 ? (
          <p className="text-[15px] text-[#5E4E70] italic py-4 text-center">
            Nenhuma ação conjunta com esse nome.
          </p>
        ) : (
          <div className="flex flex-col gap-2 min-[44rem]:grid min-[44rem]:grid-cols-2 min-[44rem]:items-start">
            {columns.map((col, c) => (
              <ul key={c} className="contents min-[44rem]:m-0 min-[44rem]:p-0 min-[44rem]:list-none min-[44rem]:flex min-[44rem]:flex-col min-[44rem]:gap-2">
                {col.map(({ action, i }) => (
              <li
                key={action.id}
                data-testid="gm-bonded-item"
                data-id={action.id}
                style={{ order: i }}
                className="list-none rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h3 className="m-0 font-display text-lg uppercase tracking-wide text-[#17111F] leading-tight">
                    {action.name}
                  </h3>
                  {action.attribute && (
                    <span className="rounded-full border border-[#17111F] bg-[#F2C230] px-2 py-0.5 text-xs font-bold leading-none whitespace-nowrap">
                      {ATTRIBUTE_LABELS[action.attribute]} +3
                    </span>
                  )}
                </div>
                <p className="mt-1 mb-0 text-sm leading-snug text-[#17111F]">{action.text}</p>
              </li>
                ))}
              </ul>
            ))}
          </div>
        )}
      </div>
    </MenuDialog>
  )
}
