import { useState, type ReactNode } from 'react'
import { NOAH_SHEET } from '../sample/noahSheet'
import { ArcadeHeart, ArcadeSkull } from '../sheet/icons/ArcadeMeter'
import {
  BikeBlockIcon,
  QuickItemIcon,
  TabBackpackIcon,
  TabRelationshipsIcon,
} from '../sheet/icons/KobIcons'
import { nextFill } from '../sheet/sheetReducer'
import { RevealBlock } from './RevealBlock'
import { handleSpotlightMove } from './spotlight'

/** Bolso Rápido da mochila: os oito itens prontos da ficha. */
const QUICK_ITEMS = [
  { id: 'walkie-talkie', name: 'Walkie-talkie' },
  { id: 'flashlight', name: 'Lanterna' },
  { id: 'chocolate-bar', name: 'Barra de chocolate' },
  { id: 'chewing-gum', name: 'Chiclete' },
  { id: 'sports-ball', name: 'Bola esportiva' },
  { id: 'cigarettes', name: 'Cigarros' },
  { id: 'lighter', name: 'Isqueiro' },
  { id: 'watch', name: 'Relógio' },
] as const

const QUICK_NAMES: ReadonlySet<string> = new Set(QUICK_ITEMS.map((item) => item.name))

/** O que já está na mochila da ficha de exemplo e não vem do Bolso Rápido. */
const EXTRA_ITEMS = NOAH_SHEET.backpack.map((item) => item.name).filter((name) => !QUICK_NAMES.has(name))

const INITIAL_BAG = QUICK_ITEMS.filter((item) => NOAH_SHEET.backpack.some((owned) => owned.name === item.name)).map(
  (item) => item.id,
)

/** As relações da ficha de exemplo: uma de corações e uma de caveiras. */
const SHOWN_RELATIONSHIPS = NOAH_SHEET.relationships

const MORE_FEATURES = [
  'Pontos fortes',
  'Desvantagens',
  'Consentimento',
  'Caderno com 12 páginas',
  'Imprimir e PDF',
  'Baixar e importar JSON',
]

/** "Nome: texto" vira o nome em destaque e o resto em texto corrido. */
function splitEffect(effect: string): { title: string; text: string } {
  const cut = effect.indexOf(': ')
  if (cut < 0) return { title: '', text: effect }
  return { title: effect.slice(0, cut), text: effect.slice(cut + 2) }
}

/** Cartão de papel de uma peça: fita no alto, cabeçalho, uma linha de texto e a peça, alinhados ao topo. */
function PieceCard({
  icon,
  title,
  lead,
  tilt,
  children,
}: {
  icon: ReactNode
  title: string
  lead: string
  tilt: string
  children: ReactNode
}) {
  return (
    <div
      onPointerMove={handleSpotlightMove}
      className={`kob-paper-sheet kob-spotlight relative min-w-0 rounded-2xl px-4 pb-4 pt-5 sm:px-5 sm:pb-5 ${tilt}`}
    >
      <div
        aria-hidden="true"
        className="kob-tape absolute -top-2.5 left-1/2 h-5 w-20 -translate-x-1/2 -rotate-2 rounded-[2px]"
      />
      <div className="flex items-center gap-2.5">
        <span className="shrink-0">{icon}</span>
        <h3 className="min-w-0 font-display text-[1.7rem] uppercase leading-tight tracking-wide text-[#17111F]">
          {title}
        </h3>
      </div>
      <p className="mt-2 text-sm font-medium leading-snug text-[#4A3B5C]">{lead}</p>
      <div className="mt-4">{children}</div>
    </div>
  )
}

/**
 * "Mexa aqui": três peças da ficha em cartões de papel (mochila, relações e bicicleta),
 * com os dados da ficha de exemplo, e uma linha com o que mais a ficha tem.
 */
export function LandingPieces() {
  const [bagIds, setBagIds] = useState<string[]>(INITIAL_BAG)
  const [meters, setMeters] = useState<Record<string, number>>(() =>
    Object.fromEntries(SHOWN_RELATIONSHIPS.map((rel) => [rel.id, rel.hearts])),
  )
  const [bikeDamaged, setBikeDamaged] = useState<boolean>(NOAH_SHEET.bike.damaged)

  const toggleBagItem = (id: string) => {
    setBagIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]))
  }

  const bagNames = [
    ...QUICK_ITEMS.filter((item) => bagIds.includes(item.id)).map((item) => item.name),
    ...EXTRA_ITEMS,
  ]
  const colorEffect = splitEffect(NOAH_SHEET.bike.color_effect)
  const upgradeEffect = splitEffect(NOAH_SHEET.bike.upgrade_effect)

  return (
    <section aria-labelledby="landing-pieces-heading" className="mt-20 sm:mt-28">
      <RevealBlock>
        <div className="max-w-2xl">
          <span className="font-brush text-2xl leading-none text-[#FF6BB5] sm:text-[1.7rem]">02 Mexa aqui</span>
          <h2
            id="landing-pieces-heading"
            className="mt-1.5 font-display text-4xl uppercase tracking-wide text-[#FFFDF7] sm:text-5xl"
          >
            Três peças da ficha do Noah
          </h2>
          <p className="mt-2.5 text-base text-[#E6D9F7]">
            Pode clicar à vontade. Aqui é só vitrine: nada do que você mexer fica guardado.
          </p>
        </div>
      </RevealBlock>

      <div className="mt-9 grid grid-cols-1 items-start gap-x-6 gap-y-8 md:grid-cols-2 lg:grid-cols-3">
        {/* Mochila: Bolso Rápido com os oito itens prontos */}
        <RevealBlock className="min-w-0">
          <PieceCard
            icon={<TabBackpackIcon className="h-9 w-9" />}
            title="Mochila"
            lead="Toque num item do Bolso Rápido para guardar ou tirar."
            tilt="lg:-rotate-[0.7deg]"
          >
            <div className="grid grid-cols-2 gap-2">
              {QUICK_ITEMS.map((item) => {
                const picked = bagIds.includes(item.id)
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={picked}
                    onClick={() => toggleBagItem(item.id)}
                    className={`flex min-h-[48px] w-full min-w-0 cursor-pointer items-center gap-2 rounded-xl border-2 border-[#17111F] px-2 py-1.5 text-left focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B] ${
                      picked
                        ? 'bg-[#F2C230] shadow-[2px_2px_0_#17111F]'
                        : 'bg-[#FFFDF7] opacity-75 hover:opacity-100'
                    }`}
                  >
                    <QuickItemIcon itemId={item.id} className="h-7 w-7 shrink-0" />
                    <span className="min-w-0 flex-1 break-words text-[13px] font-bold leading-tight text-[#17111F]">
                      {item.name}
                    </span>
                  </button>
                )
              })}
            </div>

            <p
              aria-live="polite"
              className="mt-3 rounded-xl border-2 border-dashed border-[#6B3FA0]/55 bg-[#FFFDF7] px-3 py-2 text-[13px] leading-snug text-[#17111F]"
            >
              <span className="font-extrabold">Na mochila:</span>{' '}
              {bagNames.length > 0 ? bagNames.join(', ') : 'vazia'}.
            </p>
          </PieceCard>
        </RevealBlock>

        {/* Relações: um medidor de corações e um de caveiras */}
        <RevealBlock className="min-w-0" delayMs={80}>
          <PieceCard
            icon={<TabRelationshipsIcon className="h-9 w-9" />}
            title="Relações"
            lead="Corações para quem é próximo, caveiras para quem não é. Clique para mudar."
            tilt="lg:rotate-[0.5deg]"
          >
            <div className="flex flex-col gap-3">
              {SHOWN_RELATIONSHIPS.map((rel) => {
                const isSkull = rel.icon === 'skull'
                const value = meters[rel.id] ?? 0
                return (
                  <div key={rel.id} className="min-w-0 rounded-xl border-2 border-[#17111F] bg-[#FFFDF7] p-3">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate font-display text-xl uppercase leading-tight tracking-wide text-[#17111F]">
                        {rel.name}
                      </span>
                      {rel.tag && (
                        <span className="shrink-0 whitespace-nowrap rounded-full border border-[#17111F] bg-[#F2C230] px-2.5 py-0.5 text-xs font-extrabold text-[#17111F]">
                          {rel.tag}
                        </span>
                      )}
                    </div>
                    {rel.description && (
                      <p className="mt-1.5 text-xs font-medium leading-snug text-[#4A3B5C]">{rel.description}</p>
                    )}
                    <div
                      role="group"
                      aria-label={`${isSkull ? 'Caveiras' : 'Corações'} de ${rel.name}`}
                      className="mt-2 flex items-center justify-start gap-1"
                    >
                      {[1, 2, 3, 4, 5].map((slot) => {
                        const filled = slot <= value
                        return (
                          <button
                            key={slot}
                            type="button"
                            aria-pressed={filled}
                            aria-label={`${isSkull ? 'Caveira' : 'Coração'} ${slot}`}
                            onClick={() =>
                              setMeters((prev) => ({ ...prev, [rel.id]: nextFill(prev[rel.id] ?? 0, slot) }))
                            }
                            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-1 focus-visible:outline-3 focus-visible:outline-[#E5348B]"
                          >
                            <span className="block h-8 w-8">
                              {isSkull ? <ArcadeSkull filled={filled} /> : <ArcadeHeart filled={filled} />}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </PieceCard>
        </RevealBlock>

        {/* Bicicleta: cor, melhoria e a marca de danificada */}
        <RevealBlock className="min-w-0 md:col-span-2 lg:col-span-1" delayMs={160}>
          <PieceCard
            icon={<BikeBlockIcon damaged={bikeDamaged} className="h-9 w-11" />}
            title="Bicicleta"
            lead="Cada cor e cada melhoria dá um efeito no jogo."
            tilt="lg:-rotate-[0.4deg]"
          >
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-1">
              <div className="min-w-0 rounded-xl border-2 border-[#17111F] bg-[#FFFDF7] p-3">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6B3FA0]">Cor</p>
                <p className="mt-0.5 font-display text-xl uppercase leading-none tracking-wide text-[#17111F]">
                  {NOAH_SHEET.bike.color}
                </p>
                <p className="mt-1.5 text-[13px] leading-snug text-[#17111F]">
                  {colorEffect.title && <span className="font-extrabold">{colorEffect.title}. </span>}
                  {colorEffect.text}
                </p>
              </div>

              <div className="min-w-0 rounded-xl border-2 border-[#17111F] bg-[#FFFDF7] p-3">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#6B3FA0]">Melhoria</p>
                <p className="mt-0.5 font-display text-xl uppercase leading-none tracking-wide text-[#17111F]">
                  {NOAH_SHEET.bike.upgrade}
                </p>
                <p className="mt-1.5 text-[13px] leading-snug text-[#17111F]">
                  {upgradeEffect.title && <span className="font-extrabold">{upgradeEffect.title}. </span>}
                  {upgradeEffect.text}
                </p>
              </div>
            </div>

            <button
              type="button"
              aria-pressed={bikeDamaged}
              onClick={() => setBikeDamaged((prev) => !prev)}
              className={`mt-3 flex min-h-[44px] w-full cursor-pointer items-center gap-2.5 rounded-xl border-2 border-[#17111F] px-3 py-2 text-left text-sm font-extrabold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B] ${
                bikeDamaged ? 'bg-[#FBD9D9] text-[#8F1D22]' : 'bg-[#FFFDF7] text-[#17111F]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 border-[#17111F] text-xs leading-none ${
                  bikeDamaged ? 'bg-[#EF5B5B] text-[#17111F]' : 'bg-[#FFFDF7] text-transparent'
                }`}
              >
                ✕
              </span>
              <span className="min-w-0 flex-1">
                {bikeDamaged ? 'Danificada: na ficha, abre um campo para anotar o estrago.' : 'Danificada'}
              </span>
            </button>
          </PieceCard>
        </RevealBlock>
      </div>

      {/* O que mais a ficha tem */}
      <RevealBlock className="mt-9" delayMs={80}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 font-brush text-2xl leading-none text-[#F2C230]">E ainda:</span>
          {MORE_FEATURES.map((feature) => (
            <span
              key={feature}
              className="whitespace-nowrap rounded-full border border-[#C7AFE8]/35 bg-[#1B0E30]/75 px-3.5 py-1.5 text-sm font-bold text-[#F3EADB]"
            >
              {feature}
            </span>
          ))}
        </div>
      </RevealBlock>
    </section>
  )
}
