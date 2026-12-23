import { useEffect, useId, useRef, useState } from 'react'
import { Check, Copy, Dices, Plus, Settings } from 'lucide-react'
import { GmExpandButton } from './GmExpandButton'
import { GmSceneTitle } from './GmSceneTitle'
import {
  DEFAULT_NAME_OPTIONS,
  NAME_DECADES,
  randomNames,
  type NameDecade,
  type NameGender,
  type NameOptions,
} from './names'
import { randomTrait } from './traits'

const GENDERS: ReadonlyArray<{ id: NameGender; label: string }> = [
  { id: 'any', label: 'Qualquer' },
  { id: 'male', label: 'Masculino' },
  { id: 'female', label: 'Feminino' },
]

const COUNT = 8
const STORAGE_KEY = 'kob:gm-names'

/** Lê só o campo do traço (valor antigo sem o campo conta como desligado). */
function loadTrait(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return false
    const data: unknown = JSON.parse(raw)
    return typeof data === 'object' && data !== null && (data as Record<string, unknown>).trait === true
  } catch {
    return false
  }
}

/** Lê as opções guardadas, validando cada campo; qualquer coisa estranha volta ao padrão. */
function loadOptions(): NameOptions {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_NAME_OPTIONS
    const data: unknown = JSON.parse(raw)
    if (typeof data !== 'object' || data === null) return DEFAULT_NAME_OPTIONS
    const rec = data as Record<string, unknown>
    const gender = GENDERS.some((g) => g.id === rec.gender)
      ? (rec.gender as NameGender)
      : DEFAULT_NAME_OPTIONS.gender
    const decades = Array.isArray(rec.decades)
      ? NAME_DECADES.filter((d) => (rec.decades as unknown[]).includes(d))
      : []
    return { gender, decades, middleName: rec.middleName === true }
  } catch {
    return DEFAULT_NAME_OPTIONS
  }
}

/** Um traço para cada nome da leva, sem repetir dentro dela. */
function drawTraits(count: number): string[] {
  const picked: string[] = []
  for (let guard = 0; picked.length < count && guard < count * 20; guard += 1) {
    const trait = randomTrait()
    if (!picked.includes(trait)) picked.push(trait)
  }
  while (picked.length < count) picked.push(randomTrait())
  return picked
}

function saveOptions(options: NameOptions, trait: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...options, trait }))
  } catch {
    // Sem armazenamento local: as opções valem só nesta visita.
  }
}

interface GmNameGeneratorProps {
  /** Ausente em mesa arquivada: some o atalho `+ NPC`. */
  onCreateNpc?: (name: string, note?: string) => void
  /** Na frente da pilha; o cartão só mostra o botão de recolher nesse caso. */
  expanded: boolean
  onCollapse: () => void
}

/** Gerador de nome e sobrenome, sorteado no navegador. */
export function GmNameGenerator({ onCreateNpc, expanded, onCollapse }: GmNameGeneratorProps) {
  const [options, setOptions] = useState<NameOptions>(loadOptions)
  const [withTrait, setWithTrait] = useState<boolean>(loadTrait)
  const [names, setNames] = useState<string[]>(() => randomNames(COUNT, options))
  const [traits, setTraits] = useState<string[]>(() => drawTraits(COUNT))
  const [copied, setCopied] = useState<number | null>(null)
  const [panelOpen, setPanelOpen] = useState(false)
  const timerRef = useRef<number | null>(null)
  const panelId = useId()

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    },
    [],
  )

  const apply = (next: NameOptions, trait = withTrait) => {
    setOptions(next)
    setWithTrait(trait)
    saveOptions(next, trait)
    setNames(randomNames(COUNT, next))
    setTraits(drawTraits(COUNT))
    setCopied(null)
  }

  const toggleDecade = (decade: NameDecade) => {
    const has = options.decades.includes(decade)
    const decades = has
      ? options.decades.filter((d) => d !== decade)
      : NAME_DECADES.filter((d) => d === decade || options.decades.includes(d))
    apply({ ...options, decades })
  }

  const copy = async (name: string, index: number) => {
    try {
      await navigator.clipboard.writeText(name)
    } catch {
      return
    }
    setCopied(index)
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setCopied(null), 1500)
  }

  const pill = (on: boolean) =>
    `min-h-[30px] max-[70rem]:min-h-[44px] inline-flex items-center justify-center whitespace-nowrap px-3 text-xs font-bold rounded-full border-2 border-[#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
      on ? 'bg-[#6B3FA0] text-[#FFFDF7]' : 'bg-[#FFFDF7] text-[#17111F] hover:bg-[#F3EADB]'
    }`

  return (
    <section
      data-testid="gm-names"
      aria-labelledby="gm-names-h"
      className="kob-paper-sheet rounded-xl p-4 text-[#17111F] min-w-0 min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:min-h-0"
    >
      <div className="flex items-center justify-between gap-2 shrink-0">
        <GmSceneTitle id="gm-names-h" icon={<Dices aria-hidden="true" />} seal="text-[#6B3FA0]">
          Gerador de nomes
        </GmSceneTitle>
        {expanded && (
          <GmExpandButton label="Gerador de nomes" expanded onToggle={onCollapse} className="max-[70rem]:hidden" />
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div role="radiogroup" aria-label="Gênero do nome" className="flex flex-wrap gap-1.5">
          {GENDERS.map((g) => (
            <button
              key={g.id}
              type="button"
              role="radio"
              aria-checked={options.gender === g.id}
              onClick={() => apply({ ...options, gender: g.id })}
              className={pill(options.gender === g.id)}
            >
              {g.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="gm-names-settings"
            aria-expanded={panelOpen}
            aria-controls={panelId}
            aria-label="Opções do gerador"
            title="Opções do gerador"
            onClick={() => setPanelOpen((v) => !v)}
            className={`h-9 w-9 max-[70rem]:h-11 max-[70rem]:w-11 inline-flex items-center justify-center rounded-lg border-2 border-[#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
              panelOpen ? 'bg-[#6B3FA0] text-[#FFFDF7]' : 'bg-[#FFFDF7] text-[#6B3FA0] hover:bg-[#F3EADB]'
            }`}
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            data-testid="gm-names-generate"
            onClick={() => {
              setNames(randomNames(COUNT, options))
              setTraits(drawTraits(COUNT))
              setCopied(null)
            }}
            className="min-h-[36px] max-[70rem]:min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] px-3 max-[70rem]:px-3.5 text-sm font-bold text-[#17111F] whitespace-nowrap shadow-[2px_2px_0_#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            <Dices className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Gerar</span>
          </button>
        </div>
      </div>

      <div className={`mt-3 min-[70rem]:flex-[0_1_auto] min-[70rem]:min-h-0 min-[70rem]:overflow-y-auto ${panelOpen ? 'min-[70rem]:pr-2' : ''}`}>
      {panelOpen && (
        <div
          id={panelId}
          data-testid="gm-names-options"
          className="rounded-lg border border-[#17111F]/70 bg-[#FFFDF7] p-3 flex flex-col gap-2.5"
        >
          <button
            type="button"
            role="checkbox"
            aria-checked={options.middleName}
            data-testid="gm-names-middle"
            onClick={() => apply({ ...options, middleName: !options.middleName })}
            className="self-start max-[70rem]:min-h-[44px] inline-flex items-center gap-2 text-sm font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] rounded"
          >
            <span
              className={`h-5 w-5 inline-flex items-center justify-center rounded border-2 border-[#17111F] ${
                options.middleName ? 'bg-[#6B3FA0] text-[#FFFDF7]' : 'bg-[#FFFDF7]'
              }`}
              aria-hidden="true"
            >
              {options.middleName && <Check className="w-3.5 h-3.5" />}
            </span>
            Nome do meio
          </button>

          <button
            type="button"
            role="checkbox"
            aria-checked={withTrait}
            data-testid="gm-names-trait"
            onClick={() => apply(options, !withTrait)}
            className="self-start max-[70rem]:min-h-[44px] inline-flex items-center gap-2 text-sm font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] rounded"
          >
            <span
              className={`h-5 w-5 inline-flex items-center justify-center rounded border-2 border-[#17111F] ${
                withTrait ? 'bg-[#6B3FA0] text-[#FFFDF7]' : 'bg-[#FFFDF7]'
              }`}
              aria-hidden="true"
            >
              {withTrait && <Check className="w-3.5 h-3.5" />}
            </span>
            Traço de improviso
          </button>

          <div>
            <p className="m-0 text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]">Décadas</p>
            <div role="group" aria-label="Décadas do nome" className="mt-1 flex flex-wrap gap-1.5">
              <button
                type="button"
                aria-pressed={options.decades.length === 0}
                onClick={() => apply({ ...options, decades: [] })}
                className={pill(options.decades.length === 0)}
              >
                Todas
              </button>
              {NAME_DECADES.map((decade) => (
                <button
                  key={decade}
                  type="button"
                  aria-pressed={options.decades.includes(decade)}
                  onClick={() => toggleDecade(decade)}
                  className={pill(options.decades.includes(decade))}
                >
                  {decade}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <ul
        className={`m-0 p-0 list-none grid grid-cols-1 gap-1.5 ${panelOpen ? '!mt-3 ' : ''}${
          options.middleName ? '' : 'min-[44rem]:grid-cols-2'
        }`}
      >
        {names.map((name, index) => (
          <li
            key={`${name}-${index}`}
            className="flex items-stretch min-w-0 overflow-hidden rounded-lg border border-[#17111F]/70 bg-[#FFFDF7]"
          >
            <button
              type="button"
              data-testid="gm-name-item"
              onClick={() => void copy(name, index)}
              title={name}
              className="min-h-[34px] max-[70rem]:min-h-[44px] flex-1 min-w-0 inline-flex items-center justify-between gap-2 hover:bg-[#F3EADB] px-2.5 text-left text-sm font-semibold cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#E5348B]"
            >
              <span className="min-w-0 flex-1 flex flex-col">
                <span className="truncate">{name}</span>
                {withTrait && (
                  <span
                    data-testid="gm-name-trait"
                    className="font-brush text-base font-normal text-[#6B3FA0] leading-tight break-words whitespace-normal"
                  >
                    {traits[index]}
                  </span>
                )}
              </span>
              {copied === index ? (
                <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-bold text-[#6B3FA0]">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Copiado
                </span>
              ) : (
                <Copy className="w-3.5 h-3.5 shrink-0 text-[#6B3FA0]" aria-hidden="true" />
              )}
            </button>
            {onCreateNpc && (
              <button
                type="button"
                data-testid="gm-name-to-npc"
                onClick={() => onCreateNpc(name, withTrait ? traits[index] : undefined)}
                aria-label={`Criar NPC com o nome ${name}`}
                title="Criar NPC com este nome"
                className="w-9 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center border-l border-[#17111F]/25 text-[#6B3FA0] hover:bg-[#F3EADB] cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#E5348B]"
              >
                <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      </div>
    </section>
  )
}
