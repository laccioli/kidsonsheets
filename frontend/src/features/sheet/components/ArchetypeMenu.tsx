import { useMemo, useState } from 'react'
import { AlertTriangle, Check, Search } from 'lucide-react'
import { nameKey } from '../../../lib/text'
import type { PresetArchetype, Presets } from '../../../types/presets'
import { AGE_GROUP_LABELS, ATTRIBUTE_ORDER, type AgeGroupId } from '../../../types/sheet'
import { PolyhedralDie } from '../dice/PolyhedralDie'
import type { ArchetypeSelection } from '../sheetReducer'
import { MenuDialog } from './MenuDialog'

interface ArchetypeMenuProps {
  presets: Presets | null
  /** Id do tropo que já combina com o texto digitado (pré-seleção). */
  initialId: string | null
  /** Faixa de idade da ficha: escolhe a bike sugerida e avisa se o tropo não combina. */
  ageGroup: AgeGroupId | null
  /** A ficha já tem dados definidos, que o tropo vai substituir. */
  willReplace: boolean
  onApply: (archetype: PresetArchetype, selection: ArchetypeSelection) => void
  onClose: () => void
}

const ALL_GROUPS: AgeGroupId[] = ['child', 'teen', 'adult']

export function ageText(groups: AgeGroupId[]): string {
  if (groups.length >= 3) return 'Qualquer uma'
  return ALL_GROUPS.filter((g) => groups.includes(g))
    .map((g) => AGE_GROUP_LABELS[g])
    .join(' / ')
}

function defaultBike(archetype: PresetArchetype, ageGroup: AgeGroupId | null): number | null {
  if (!ageGroup) return null
  const idx = archetype.bikes.findIndex((b) => b.age_groups.includes(ageGroup))
  return idx >= 0 ? idx : null
}

function Mark({ on }: { on: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 ${
        on ? 'border-[#17111F] bg-[#F2C230] text-[#17111F]' : 'border-[#17111F]/40 bg-[#FFFDF7] text-transparent'
      }`}
    >
      <Check className="h-3 w-3" strokeWidth={3.5} />
    </span>
  )
}

export function ArchetypeMenu({ presets, initialId, ageGroup, willReplace, onApply, onClose }: ArchetypeMenuProps) {
  const archetypes = presets?.archetypes ?? []
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(initialId)
  const [strengthIds, setStrengthIds] = useState<string[]>([])
  const [flawNs, setFlawNs] = useState<number[]>([])
  const [bikeIdx, setBikeIdx] = useState<number | null>(() => {
    const a = archetypes.find((x) => x.id === initialId)
    return a ? defaultBike(a, ageGroup) : null
  })
  const selected = archetypes.find((a) => a.id === selectedId) ?? null

  const filtered = useMemo(() => {
    const q = nameKey(query)
    return q ? archetypes.filter((a) => nameKey(a.name).includes(q)) : archetypes
  }, [archetypes, query])

  const choose = (a: PresetArchetype) => {
    setSelectedId(a.id)
    setStrengthIds([])
    setFlawNs([])
    setBikeIdx(defaultBike(a, ageGroup))
  }
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  const apply = () => {
    if (!selected) return
    onApply(selected, {
      strengthIds: selected.strength_ids.filter((s) => strengthIds.includes(s)),
      flaws: selected.flaws.filter((_, i) => flawNs.includes(i + 1)),
      bikeIndex: bikeIdx,
    })
  }

  const colorOf = (id: string) => presets?.bike_colors.find((c) => c.id === id)
  const upgradeOf = (id: string) => presets?.bike_upgrades.find((u) => u.id === id)
  const mismatch = selected && ageGroup && !selected.age_groups.includes(ageGroup)

  return (
    <MenuDialog
      kicker="Tropos do livro"
      title="Escolher tropo"
      testId="archetype-menu"
      onClose={onClose}
      widthClass="max-w-4xl"
      footer={
        <div className="flex flex-row items-center justify-between gap-2.5">
          <p className="text-[14px] sm:text-[15px] text-[#4A3B5C] leading-snug flex items-start gap-1.5 min-w-0">
            {willReplace && selected ? (
              <>
                <AlertTriangle className="w-4 h-4 mt-1 shrink-0 text-[#9E5B04]" aria-hidden="true" />
                <span data-testid="archetype-replace-warning">
                  Os seis dados atuais serão trocados pelos do tropo. Marque o que mais entra na ficha.
                </span>
              </>
            ) : (
              <span>Entram o nome, os dados, as perguntas e só o que você marcar.</span>
            )}
          </p>
          <button
            type="button"
            data-testid="archetype-apply"
            disabled={!selected}
            onClick={apply}
            className="min-h-[44px] px-5 sm:px-6 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-40 disabled:cursor-not-allowed font-display text-lg uppercase tracking-wider text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer shrink-0"
          >
            Aplicar
          </button>
        </div>
      }
    >
      {archetypes.length === 0 ? (
        <p className="p-5 text-[15px] text-[#4A3B5C]">Os tropos não puderam ser carregados.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)] md:h-[min(62vh,560px)]">
          <div className="md:border-r-2 border-b-2 md:border-b-0 border-[#17111F]/25 bg-[#EAE0CE]/60 flex flex-col min-h-0">
            <label className="relative block p-2.5 pb-1.5 shrink-0">
              <span className="sr-only">Buscar tropo</span>
              <Search className="w-4 h-4 absolute left-5 top-1/2 -translate-y-1/2 text-[#6B3FA0]" aria-hidden="true" />
              <input
                type="search"
                data-autofocus
                data-testid="archetype-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar tropo..."
                className="w-full min-h-[40px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] pl-8 pr-2 text-[15px] focus:outline-none focus:border-[#6B3FA0]"
              />
            </label>
            <ul
              aria-label="Lista de tropos"
              className="px-2.5 pb-2.5 grid grid-cols-2 md:grid-cols-1 gap-1.5 content-start overflow-y-auto max-h-[26dvh] md:max-h-none md:flex-1 md:min-h-0"
            >
              {filtered.length === 0 && (
                <li className="col-span-2 text-[15px] text-[#5E4E70] italic py-2 text-center">Nenhum tropo com essa busca.</li>
              )}
              {filtered.map((a) => {
                const active = a.id === selectedId
                return (
                  <li key={a.id}>
                    <button
                      type="button"
                      data-testid={`archetype-option-${a.id}`}
                      aria-pressed={active}
                      onClick={() => choose(a)}
                      className={`w-full min-h-[44px] md:min-h-[40px] text-left px-3 py-1.5 rounded-lg border-2 text-[15px] font-bold leading-tight cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                        active
                          ? 'bg-[#FFFDF7] border-[#E5348B] shadow-[3px_3px_0_#E5348B]'
                          : 'bg-[#FAF5EC] border-[#17111F]/60 hover:border-[#17111F] hover:bg-[#FFFDF7]'
                      }`}
                    >
                      {a.name}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>

          <div data-testid="archetype-preview" className="p-4 space-y-4 md:overflow-y-auto min-w-0">
            {!selected ? (
              <p className="text-[15px] text-[#5E4E70] italic py-6 text-center">
                Escolha um tropo na lista para ver a prévia.
              </p>
            ) : (
              <>
                <div>
                  <h4 className="font-display text-3xl uppercase tracking-wide leading-none text-[#17111F]">
                    {selected.name}
                  </h4>
                  <p className="mt-1 text-[15px] text-[#4A3B5C]">
                    <span className="font-bold">Idade indicada:</span> {ageText(selected.age_groups)}
                  </p>
                  {mismatch && ageGroup && (
                    <p data-testid="archetype-age-warning" className="mt-1 text-[14px] font-semibold text-[#8A4F08]">
                      A faixa da ficha ({AGE_GROUP_LABELS[ageGroup]}) não está entre as indicadas. A faixa não muda.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {ATTRIBUTE_ORDER.map((attrId) => (
                    <div
                      key={attrId}
                      className="rounded-lg bg-[#FAF5EC] border-2 border-[#17111F]/30 py-1.5 flex flex-col items-center"
                    >
                      <span className="font-display text-base uppercase tracking-wide leading-none">
                        {presets?.attributes.find((x) => x.id === attrId)?.label ?? attrId}
                      </span>
                      <PolyhedralDie die={selected.dice[attrId]} className="w-14 h-14 my-0.5" />
                      <span className="text-xs font-bold text-[#4A3B5C]">{selected.dice[attrId]}</span>
                    </div>
                  ))}
                </div>

                <section aria-label="Bike sugerida">
                  <h5 className="font-display text-lg uppercase tracking-wide text-[#17111F]">Bike sugerida</h5>
                  <ul className="mt-1 space-y-1.5">
                    {selected.bikes.map((b, n) => {
                      const color = colorOf(b.color_id)
                      const upgrade = upgradeOf(b.upgrade_id)
                      const on = bikeIdx === n
                      return (
                        <li key={n}>
                          <button
                            type="button"
                            data-testid={`archetype-bike-${n}`}
                            aria-pressed={on}
                            onClick={() => setBikeIdx(n)}
                            className={`w-full text-left flex items-start gap-2.5 rounded-lg border-2 px-3 py-1.5 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                              on ? 'bg-[#FFFDF7] border-[#E5348B] shadow-[2px_2px_0_#17111F]' : 'bg-[#FAF5EC] border-[#17111F]/35 hover:border-[#17111F]'
                            }`}
                          >
                            <Mark on={on} />
                            <span className="min-w-0 flex-1 text-[15px] leading-snug text-[#322640]">
                              <span className="block font-bold text-[#17111F]">
                                {ageText(b.age_groups)}: {color?.name ?? b.color_id} + {upgrade?.name ?? b.upgrade_id}
                              </span>
                              {color && (
                                <span className="block">
                                  <strong className="text-[#B51766]">{color.trait}:</strong> {color.effect}
                                </span>
                              )}
                              {upgrade && (
                                <span className="block">
                                  <strong className="text-[#166960]">{upgrade.trait}:</strong> {upgrade.effect}
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                    <li>
                      <button
                        type="button"
                        data-testid="archetype-bike-none"
                        aria-pressed={bikeIdx === null}
                        onClick={() => setBikeIdx(null)}
                        className={`w-full text-left flex items-center gap-2.5 rounded-lg border-2 px-3 py-1.5 min-h-[40px] cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                          bikeIdx === null ? 'bg-[#FFFDF7] border-[#E5348B] shadow-[2px_2px_0_#17111F]' : 'bg-[#FAF5EC] border-[#17111F]/35 hover:border-[#17111F]'
                        }`}
                      >
                        <Mark on={bikeIdx === null} />
                        <span className="text-[15px] font-bold text-[#4A3B5C]">Não mudar a bike</span>
                      </button>
                    </li>
                  </ul>
                </section>

                <section aria-label="Pontos fortes sugeridos">
                  <h5 className="font-display text-lg uppercase tracking-wide text-[#17111F]">
                    Pontos Fortes sugeridos
                  </h5>
                  <ul className="mt-1 space-y-1.5">
                    {selected.strength_ids.map((sid) => {
                      const st = presets?.strengths.find((s) => s.id === sid)
                      const on = strengthIds.includes(sid)
                      return (
                        <li key={sid}>
                          <button
                            type="button"
                            data-testid={`archetype-strength-${sid}`}
                            aria-pressed={on}
                            onClick={() => setStrengthIds((l) => toggle(l, sid))}
                            className={`w-full text-left flex items-start gap-2.5 rounded-lg border-2 px-3 py-1.5 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                              on ? 'bg-[#FFFDF7] border-[#2F9E91] shadow-[2px_2px_0_#17111F]' : 'bg-[#FAF5EC] border-[#17111F]/35 hover:border-[#17111F]'
                            }`}
                          >
                            <Mark on={on} />
                            <span className="min-w-0 flex-1 text-[15px] leading-snug">
                              <strong>{st?.name ?? sid}</strong>
                              {st && <span className="text-[#322640]">: {st.description}</span>}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>

                <section aria-label="Defeitos sugeridos">
                  <h5 className="font-display text-lg uppercase tracking-wide text-[#17111F]">Defeitos sugeridos</h5>
                  <ul className="mt-1 flex flex-wrap gap-1.5">
                    {selected.flaws.map((f, i) => {
                      const n = i + 1
                      const on = flawNs.includes(n)
                      return (
                        <li key={n}>
                          <button
                            type="button"
                            data-testid={`archetype-flaw-${n}`}
                            aria-pressed={on}
                            onClick={() => setFlawNs((l) => toggle(l, n))}
                            className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-full border-2 text-[15px] font-bold cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                              on ? 'bg-[#F2C230] border-[#17111F] text-[#17111F]' : 'bg-[#FAF5EC] border-[#17111F]/40 text-[#322640] hover:border-[#17111F]'
                            }`}
                          >
                            {on && <Check className="h-3.5 w-3.5" strokeWidth={3.5} aria-hidden="true" />}
                            {f}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </section>

                <section aria-label="Perguntas">
                  <h5 className="font-display text-lg uppercase tracking-wide text-[#17111F]">Perguntas</h5>
                  <ol className="list-decimal pl-5 mt-1 space-y-1 text-[15px] leading-snug text-[#322640]">
                    {selected.questions.map((q) => (
                      <li key={q}>{q}</li>
                    ))}
                  </ol>
                </section>
              </>
            )}
          </div>
        </div>
      )}
    </MenuDialog>
  )
}
