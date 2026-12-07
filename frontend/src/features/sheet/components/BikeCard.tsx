import { useId, useRef, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { AutoTextarea } from '../../../components/AutoTextarea'
import type { PresetBikeOption } from '../../../types/presets'
import type { Bike } from '../../../types/sheet'
import { BikeBlockIcon } from '../icons/KobIcons'
import { BikeDescription } from './BikeDescription'
import { BikeInfoPanel } from './BikeInfoPanel'

interface BikeCardProps {
  bike: Bike
  colors: PresetBikeOption[]
  upgrades: PresetBikeOption[]
  draftSections: string[]
  /** Se os presets já carregaram (evita marcar fora da lista antes do carregamento). */
  presetsLoaded: boolean
  onChange: (patch: Partial<Bike>) => void
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

export function BikeCard({
  bike,
  colors,
  upgrades,
  draftSections,
  presetsLoaded,
  onChange,
}: BikeCardProps) {
  const [open, setOpen] = useState(true)
  const [descFocused, setDescFocused] = useState(false)
  const [pickerFocus, setPickerFocus] = useState<'color' | 'upgrade' | null>(null)
  const descRef = useRef<HTMLTextAreaElement | null>(null)
  const contentId = useId()

  const colorOffList =
    presetsLoaded &&
    bike.color.trim() !== '' &&
    !colors.some((o) => sameName(o.name, bike.color))
  const upgradeOffList =
    presetsLoaded &&
    bike.upgrade.trim() !== '' &&
    !upgrades.some((o) => sameName(o.name, bike.upgrade))

  const handleToggleCard = () => {
    setOpen((prev) => {
      const next = !prev
      if (!next && descFocused) {
        descRef.current?.blur()
      }
      return next
    })
  }

  return (
    <>
      <section
        data-expanded={open ? 'true' : 'false'}
        className={`rounded-xl px-3 py-2.5 border-[2.5px] transition-colors flex flex-col min-w-0 ${
          bike.damaged
            ? 'bg-[#FDECEB] text-[#17111F] border-[#B8282E] shadow-[4px_4px_0_#7A181D]'
            : 'bg-[#FAF5EC] text-[#17111F] border-[#17111F] shadow-[3px_3px_0_#11081F]'
        }`}
      >
        <div className={`flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0 ${open ? 'mb-1' : ''}`}>
          <div className="flex items-center gap-1.5 min-w-0">
            <BikeBlockIcon damaged={bike.damaged} className="w-9 h-7 shrink-0" />
            <span className="font-display text-xl uppercase tracking-wide text-[#17111F] leading-none truncate">
              Bicicleta
            </span>
          </div>

          <div className="ml-auto flex items-center gap-1.5 shrink-0">
            <label className="inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-0 text-xs font-bold cursor-pointer select-none">
              <input
                data-testid="bike-damaged"
                type="checkbox"
                checked={bike.damaged}
                onChange={(e) => onChange({ damaged: e.target.checked })}
                className="w-4 h-4 accent-[#B8282E]"
              />
              <span className={bike.damaged ? 'text-[#B8282E]' : 'text-[#4A3B5C]'}>
                Danificada
              </span>
            </label>

            <button
              type="button"
              data-testid="bike-description-toggle"
              aria-expanded={open}
              aria-controls={contentId}
              aria-label={open ? 'Recolher bicicleta' : 'Abrir bicicleta'}
              title={open ? 'Recolher bicicleta' : 'Abrir bicicleta'}
              onMouseDown={(e) => e.preventDefault()}
              onClick={handleToggleCard}
              className="h-[30px] w-[30px] max-lg:h-11 max-lg:w-11 shrink-0 inline-flex items-center justify-center rounded-md border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] text-[#17111F] cursor-pointer p-0 focus-visible:outline-2 focus-visible:outline-[#E5348B]"
            >
              <ChevronDown
                className={`w-4 h-4 kob-chevron ${open ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {open && (
          <div id={contentId} className="min-w-0">
            <div className="grid grid-cols-2 gap-2 shrink-0 min-w-0">
              <BikePicker
                kind="color"
                label="Cor"
                emptyLabel="Escolher cor"
                value={bike.color}
                effect={bike.color_effect}
                offList={colorOffList}
                accent="text-[#B51766]"
                expanded={open}
                onOpen={() => setPickerFocus('color')}
                onClear={() => onChange({ color: '', color_effect: '' })}
              />
              <BikePicker
                kind="upgrade"
                label="Melhoria"
                emptyLabel="Escolher melhoria"
                value={bike.upgrade}
                effect={bike.upgrade_effect}
                offList={upgradeOffList}
                accent="text-[#166960]"
                expanded={open}
                onOpen={() => setPickerFocus('upgrade')}
                onClear={() => onChange({ upgrade: '', upgrade_effect: '' })}
              />
            </div>

            <div className="mt-1.5 min-w-0">
              <BikeDescription
                value={bike.description}
                onValueChange={(v) => onChange({ description: v })}
                expanded={open}
                focused={descFocused}
                onFocusedChange={setDescFocused}
                fieldRef={descRef}
              />
            </div>

            {bike.damaged && (
              <AutoTextarea
                singleLine
                maxLength={300}
                aria-label="O que está quebrado na bicicleta"
                value={bike.damage_notes}
                onValueChange={(v) => onChange({ damage_notes: v })}
                placeholder="O que quebrou? (ex: corrente solta, aro torto)"
                className="mt-1.5 w-full rounded-md border border-[#B8282E] bg-[#FFFDF7] px-2 py-1 text-[15px] font-medium text-[#7A181D] placeholder:text-[#B86E72] focus:outline-none"
              />
            )}
          </div>
        )}
      </section>

      {pickerFocus !== null && (
        <BikeInfoPanel
          focus={pickerFocus}
          bike={bike}
          colors={colors}
          upgrades={upgrades}
          draftSections={draftSections}
          onChange={onChange}
          onClose={() => setPickerFocus(null)}
        />
      )}
    </>
  )
}

/** Seletor fixo da bicicleta: mostra a escolha (ou o convite) e abre o seletor; o X remove. */
function BikePicker({
  kind,
  label,
  emptyLabel,
  value,
  effect,
  offList,
  accent,
  expanded,
  onOpen,
  onClear,
}: {
  kind: 'color' | 'upgrade'
  label: string
  emptyLabel: string
  value: string
  effect: string
  offList: boolean
  accent: string
  expanded: boolean
  onOpen: () => void
  onClear: () => void
}) {
  const has = value.trim().length > 0
  const sep = effect.indexOf(': ')
  const effectHead = sep > 0 && sep <= 24 ? effect.slice(0, sep + 1) : 'Efeito:'
  const effectRest = sep > 0 && sep <= 24 ? effect.slice(sep + 2) : effect
  return (
    <div className="min-w-0">
      <span className="block text-xs font-bold text-[#5E4E70]">{label}</span>
      <div className="flex items-stretch gap-1">
        <button
          type="button"
          data-testid={`bike-${kind}`}
          data-empty={has ? 'false' : 'true'}
          aria-haspopup="dialog"
          aria-label={has ? `${label}: ${value.trim()}. Trocar` : emptyLabel}
          title={has ? value.trim() : emptyLabel}
          onClick={onOpen}
          className={`kob-ink-field flex-1 min-w-0 min-h-[30px] inline-flex items-center justify-between gap-1 px-1.5 py-0.5 text-left text-[15px] leading-tight cursor-pointer ${
            has ? 'font-semibold text-[#17111F]' : 'font-normal text-[#6E5D80]'
          }`}
        >
          <span className={expanded ? 'min-w-0 break-words whitespace-normal' : 'min-w-0 truncate'}>
            {has ? value.trim() : emptyLabel}
          </span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#6B3FA0]" aria-hidden="true" />
        </button>
        {has && (
          <button
            type="button"
            data-testid={`bike-${kind}-clear`}
            aria-label={`Remover ${label.toLowerCase()}`}
            title={`Remover ${label.toLowerCase()}`}
            onClick={onClear}
            className="h-[30px] w-[30px] shrink-0 self-start inline-flex items-center justify-center rounded-md border border-[#17111F]/40 bg-[#EAE0CE] hover:bg-[#F2C230] text-[#17111F] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      {offList && has && (
        <span className="mt-0.5 ml-1.5 inline-block rounded border border-dashed border-[#8A4F08] px-1 text-[12px] font-bold leading-4 text-[#8A4F08]">
          fora da lista
        </span>
      )}
      {effect.trim() && (
        <p
          data-testid={`bike-${kind}-effect-line`}
          title={effect}
          className={`mt-0.5 px-1.5 text-[13px] leading-snug text-[#322640] ${
            expanded ? 'break-words' : 'line-clamp-2'
          }`}
        >
          <strong className={accent}>{effectHead}</strong> {effectRest}
        </p>
      )}
    </div>
  )
}
