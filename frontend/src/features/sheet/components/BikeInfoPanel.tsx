import { Check } from 'lucide-react'
import type { PresetBikeOption } from '../../../types/presets'
import type { Bike } from '../../../types/sheet'
import { bikeEffectText } from '../sheetReducer'
import { MenuDialog } from './MenuDialog'

interface BikeInfoPanelProps {
  bike: Bike
  colors: PresetBikeOption[]
  upgrades: PresetBikeOption[]
  /** Seções do preset ainda em rascunho (preset.draft_sections). */
  draftSections: string[]
  /** Coluna que abriu o painel: o foco já cai na escolha atual dela. */
  focus: 'color' | 'upgrade' | null
  onChange: (patch: Partial<Bike>) => void
  onClose: () => void
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

function Choice({
  testId,
  active,
  autoFocus,
  accent,
  name,
  trait,
  effect,
  muted,
  onPick,
}: {
  testId: string
  active: boolean
  autoFocus: boolean
  accent: string
  name: string
  trait?: string
  effect?: string
  muted?: boolean
  onPick: () => void
}) {
  return (
    <li>
      <button
        type="button"
        data-testid={testId}
        data-autofocus={autoFocus ? '' : undefined}
        aria-pressed={active}
        onClick={onPick}
        className={`w-full flex items-start gap-2 text-left rounded-lg border-2 px-2.5 py-1.5 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
          active
            ? `bg-[#FFFDF7] ${accent} shadow-[2px_2px_0_#17111F]`
            : 'bg-[#FAF5EC] border-[#17111F]/35 hover:border-[#17111F] hover:bg-[#FFFDF7]'
        }`}
      >
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span
              className={`font-display text-lg tracking-wide leading-tight ${
                muted ? 'text-[#5E4E70]' : 'text-[#17111F]'
              }`}
            >
              {name}
            </span>
            {trait && <span className="font-brush text-base leading-none text-[#B51766]">{trait}</span>}
          </span>
          {effect && <span className="block text-[14px] leading-snug text-[#322640]">{effect}</span>}
        </span>
        <span
          aria-hidden="true"
          className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
            active ? 'border-[#17111F] bg-[#F2C230] text-[#17111F]' : 'border-transparent text-transparent'
          }`}
        >
          <Check className="h-3 w-3" strokeWidth={3.5} />
        </span>
      </button>
    </li>
  )
}

function Column({
  kind,
  title,
  noneLabel,
  options,
  current,
  accent,
  focused,
  onPick,
}: {
  kind: 'color' | 'upgrade'
  title: string
  noneLabel: string
  options: PresetBikeOption[]
  current: string
  accent: string
  focused: boolean
  onPick: (option: PresetBikeOption | null) => void
}) {
  const has = current.trim() !== ''
  const inList = options.some((o) => same(o.name, current))
  return (
    <section aria-label={title} className="min-w-0 flex flex-col">
      <h4 className="font-display text-xl uppercase tracking-wide text-[#17111F] leading-none mb-1.5">{title}</h4>
      <ul className="grid grid-cols-1 gap-1.5 overflow-y-auto pr-1 pb-1 max-h-[30vh] md:max-h-[52vh]">
        <Choice
          testId={`bike-${kind}-option-none`}
          active={!has}
          autoFocus={focused && !has}
          accent={accent}
          name={noneLabel}
          muted
          onPick={() => onPick(null)}
        />
        {has && !inList && (
          <Choice
            testId={`bike-${kind}-option-offlist`}
            active
            autoFocus={focused}
            accent={accent}
            name={`${current.trim()} (fora da lista)`}
            onPick={() => undefined}
          />
        )}
        {options.map((o) => {
          const active = has && same(o.name, current)
          return (
            <Choice
              key={o.id}
              testId={`bike-${kind}-option-${o.id}`}
              active={active}
              autoFocus={focused && active}
              accent={accent}
              name={o.name}
              trait={o.trait}
              effect={o.effect}
              onPick={() => onPick(o)}
            />
          )
        })}
      </ul>
    </section>
  )
}

export function BikeInfoPanel({
  bike,
  colors,
  upgrades,
  draftSections,
  focus,
  onChange,
  onClose,
}: BikeInfoPanelProps) {
  const incomplete = draftSections.includes('bike_colors') || draftSections.includes('bike_upgrades')
  return (
    <MenuDialog
      kicker="Cor e melhoria"
      title="Bicicleta"
      testId="bike-picker-dialog"
      onClose={onClose}
      widthClass="max-w-4xl"
      footer={
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 text-[13px] leading-snug">
            <p data-testid="fa-legend" className="text-[#5E4E70]">
              FA = Ficha de Adversidade (os tokens) · MJ = Mestre de Jogo · PNJ = personagem do mestre
            </p>
            {incomplete && (
              <p data-testid="bike-draft-warning" className="font-semibold text-[#8A4F08]">
                Lista incompleta: faltam as opções do livro.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-6 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-lg uppercase tracking-wider text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer shrink-0"
          >
            Concluir
          </button>
        </div>
      }
    >
      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
        <Column
          kind="color"
          title="Cor"
          noneLabel="Sem cor especial"
          options={colors}
          current={bike.color}
          accent="border-[#E5348B]"
          focused={focus !== 'upgrade'}
          onPick={(o) =>
            onChange(
              o
                ? { color: o.name.slice(0, 40), color_effect: bikeEffectText(o) }
                : { color: '', color_effect: '' },
            )
          }
        />
        <Column
          kind="upgrade"
          title="Melhoria"
          noneLabel="Sem melhoria"
          options={upgrades}
          current={bike.upgrade}
          accent="border-[#2F9E91]"
          focused={focus === 'upgrade'}
          onPick={(o) =>
            onChange(
              o
                ? { upgrade: o.name.slice(0, 300), upgrade_effect: bikeEffectText(o) }
                : { upgrade: '', upgrade_effect: '' },
            )
          }
        />
      </div>
    </MenuDialog>
  )
}
