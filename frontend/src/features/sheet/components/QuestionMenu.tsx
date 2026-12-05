import { useMemo, useState } from 'react'
import { Check, PencilLine, Search } from 'lucide-react'
import { nameKey } from '../../../lib/text'
import type { PresetArchetype, PresetQuestion } from '../../../types/presets'
import { MenuDialog } from './MenuDialog'

interface QuestionMenuProps {
  questions: PresetQuestion[]
  archetypes: PresetArchetype[]
  /** Nome do tropo da ficha: as perguntas dele vêm primeiro. */
  archetypeName: string
  ownedTexts: string[]
  onPick: (question: PresetQuestion | null) => void
  onClose: () => void
}

export function QuestionMenu({ questions, archetypes, archetypeName, ownedTexts, onPick, onClose }: QuestionMenuProps) {
  const [query, setQuery] = useState('')
  const owned = new Set(ownedTexts.map(nameKey))
  const nameOf = (id: string) => archetypes.find((a) => a.id === id)?.name ?? ''
  const own = archetypes.find((a) => nameKey(a.name) === nameKey(archetypeName))

  const rows = useMemo(() => {
    const q = nameKey(query)
    const withName = questions.map((p) => ({ p, tropo: archetypes.find((a) => a.id === p.archetype_id)?.name ?? '' }))
    const matches = q ? withName.filter((r) => nameKey(`${r.p.text} ${r.tropo}`).includes(q)) : withName
    // Estável: as do tropo da ficha primeiro, o resto na ordem do livro.
    return [...matches.filter((r) => own && r.p.archetype_id === own.id), ...matches.filter((r) => !own || r.p.archetype_id !== own.id)]
  }, [questions, archetypes, query, own])

  return (
    <MenuDialog
      kicker="Perguntas do livro"
      title="Nova pergunta"
      testId="question-menu"
      onClose={onClose}
      widthClass="max-w-2xl"
    >
      <div className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <label className="relative flex-1">
            <span className="sr-only">Buscar pergunta</span>
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B3FA0]" aria-hidden="true" />
            <input
              type="search"
              data-autofocus
              data-testid="question-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por texto ou tropo..."
              className="w-full min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] pl-9 pr-3 text-[15px] focus:outline-none focus:border-[#6B3FA0]"
            />
          </label>
          <button
            type="button"
            data-testid="question-option-custom"
            onClick={() => onPick(null)}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-lg uppercase tracking-wide text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer"
          >
            <PencilLine className="w-4 h-4" aria-hidden="true" />
            <span>Escrever a minha</span>
          </button>
        </div>

        {rows.length === 0 ? (
          <p className="text-[15px] text-[#5E4E70] italic py-4 text-center">
            {questions.length === 0 ? 'Nenhuma pergunta pronta disponível.' : 'Nenhuma pergunta com essa busca.'}
          </p>
        ) : (
          <ul className="space-y-2">
            {rows.map(({ p: q, tropo }) => {
              const has = owned.has(nameKey(q.text))
              const mine = !!own && q.archetype_id === own.id
              return (
                <li key={q.id}>
                  <button
                    type="button"
                    data-testid={`question-option-${q.id}`}
                    data-tropo={nameOf(q.archetype_id)}
                    data-mine={mine ? 'true' : 'false'}
                    onClick={() => onPick(q)}
                    className={`w-full text-left rounded-lg border-2 px-3 py-2 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                      has
                        ? 'bg-[#EAE0CE]/80 border-[#9E8C72] hover:border-[#17111F]'
                        : 'bg-[#FAF5EC] border-[#17111F] shadow-[2px_2px_0_#17111F] hover:bg-[#FFFDF7]'
                    }`}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={`font-brush text-base leading-none ${mine ? 'text-[#B51766]' : 'text-[#6B3FA0]'}`}
                      >
                        {tropo}
                        {mine && ' (seu tropo)'}
                      </span>
                      {has && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#166960] bg-[#E2F5F3] border border-[#3FB5A8] rounded-full px-2 py-0.5 shrink-0">
                          <Check className="w-3 h-3" aria-hidden="true" />
                          Na ficha
                        </span>
                      )}
                    </span>
                    <span className="block mt-0.5 text-[15px] font-semibold leading-snug text-[#17111F]">
                      {q.text}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </MenuDialog>
  )
}
