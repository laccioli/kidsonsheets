import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Cake, Clover, Coins, Gauge, Handshake, List, Sparkles, Timer, type LucideIcon } from 'lucide-react'
import { GmSceneTitle } from './GmSceneTitle'
import { AGE_GROUP_LABELS, ATTRIBUTE_LABELS } from '../../types/sheet'
import { PolyhedralDie } from '../sheet/dice/PolyhedralDie'
import { GmBondedActionsMenu } from './GmBondedActionsMenu'
import {
  ACTION_KINDS,
  ACTION_KIND_NOTES,
  AGE_GROUP_RULES,
  DEGREE_BANDS,
  DEGREE_NOTE,
  DIFFICULTY_BANDS,
  DIFFICULTY_NOTE,
  HALF_DIE,
  LUCK_AND_HELP,
} from './quickRules'

const CARD = 'kob-paper-sheet rounded-xl p-4 text-[#17111F] min-w-0'
const LABEL = 'text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]'
const NOTE = 'text-xs text-[#4A3B5C] leading-snug'

/** Cor do texto da faixa: claro só sobre as duas mais escuras. */
function bandTextColor(color: string): string {
  return color === '#E5348B' || color === '#8A52CC' ? '#FFFDF7' : '#17111F'
}

const TOPIC_ICONS: Record<'lucky-break' | 'tokens' | 'bonded', LucideIcon> = {
  'lucky-break': Sparkles,
  tokens: Coins,
  bonded: Handshake,
}

function maxFace(die: string): number {
  return Number(die.slice(1))
}

/** Guia "Regras rápidas" do escudo do mestre: consulta de uma tela. */
export function GmQuickRules() {
  const [bondedOpen, setBondedOpen] = useState(false)
  const [difficultyView, setDifficultyView] = useState<'difficulty' | 'degrees'>('difficulty')
  return (
    <>
    {/* Duas colunas independentes: cada cartão fica com a altura do próprio conteúdo, sem vão entre eles.
        No celular as colunas somem e os cartões seguem a ordem 1 a 4. */}
    <div className="flex flex-col gap-3 min-w-0 min-[70rem]:grid min-[70rem]:grid-cols-2 min-[70rem]:items-start">
      <div className="contents min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:gap-3 min-[70rem]:min-w-0">
      <section data-testid="gm-rules-actions" aria-labelledby="gm-rules-actions-h" className={`${CARD} order-1`}>
        <GmSceneTitle id="gm-rules-actions-h" icon={<Timer aria-hidden="true" />} seal="text-[#6B3FA0]">
          Ação planejada vs. decisão rápida
        </GmSceneTitle>

        <div className="mt-2 max-[44rem]:-mx-1 max-[44rem]:px-1 max-[44rem]:overflow-x-auto kob-scroll-compact">
        <table className="w-full max-[44rem]:min-w-[26rem] table-fixed border-collapse text-left">
          <colgroup>
            <col className="w-[4.5rem]" />
            <col />
            <col />
          </colgroup>
          <thead>
            <tr>
              <td />
              {ACTION_KINDS.map((kind) => (
                <th
                  key={kind.id}
                  scope="col"
                  className="pb-1.5 pr-3 last:pr-0 align-bottom text-left font-display text-lg font-normal uppercase tracking-wide text-[#B51766] leading-tight"
                >
                  {kind.title}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-dashed border-[#C7B9A1]">
              <th scope="row" className={`py-2 pr-2 align-top text-left ${LABEL}`}>
                Quando
              </th>
              {ACTION_KINDS.map((kind) => (
                <td
                  key={kind.id}
                  className="py-2 pr-3 last:pr-0 align-top text-sm font-semibold text-[#6B3FA0] leading-snug"
                >
                  {kind.when}
                </td>
              ))}
            </tr>
            {ACTION_KINDS[0].points.map((point, row) => (
              <tr key={point.label} className="border-t border-dashed border-[#C7B9A1]">
                <th scope="row" className={`py-2 pr-2 align-top text-left ${LABEL}`}>
                  {point.label}
                </th>
                {ACTION_KINDS.map((kind) => (
                  <td key={kind.id} className="py-2 pr-3 last:pr-0 align-top text-sm leading-snug">
                    {kind.points[row]?.text}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        </div>

        <div className="mt-3 rounded-lg border border-[#17111F]/70 bg-[#FFFDF7] px-3 py-2">
          <p className={LABEL}>Metade do dado, sem rolar</p>
          <ul className="mt-2 mb-0 p-0 list-none grid grid-cols-6 gap-1">
            {HALF_DIE.map((item) => (
              <li key={item.die} className="flex flex-col items-center gap-1 min-w-0">
                <PolyhedralDie die={item.die} face={maxFace(item.die)} className="w-9 h-9 max-[44rem]:w-8 max-[44rem]:h-8" />
                <span className="font-display text-xl leading-none text-[#6B3FA0]">
                  <span className="sr-only">{item.die}: </span>
                  {item.half}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <ul className="mt-3 mb-0 pl-4 list-disc marker:text-[#6B3FA0] flex flex-col gap-1">
          {ACTION_KIND_NOTES.map((note) => (
            <li key={note} className={NOTE}>
              {note}
            </li>
          ))}
        </ul>
      </section>

      <section data-testid="gm-rules-ages" aria-labelledby="gm-rules-ages-h" className={`${CARD} order-4`}>
        <GmSceneTitle id="gm-rules-ages-h" icon={<Cake aria-hidden="true" />} seal="text-[#B51766]">
          Faixas etárias
        </GmSceneTitle>
        <div className="mt-3 grid grid-cols-1 min-[44rem]:grid-cols-3 gap-3">
          {AGE_GROUP_RULES.map((rule) => (
            <div
              key={rule.id}
              className="min-w-0 rounded-lg border border-[#17111F]/70 bg-[#FFFDF7] p-3 flex flex-col gap-2"
            >
              <h3 className="font-display text-lg uppercase tracking-wide text-[#17111F] leading-tight">
                {AGE_GROUP_LABELS[rule.id]}
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {rule.bonuses.map((attr) => (
                  <span
                    key={attr}
                    className="rounded-full border border-[#17111F] bg-[#F2C230] px-2 py-0.5 text-xs font-bold leading-none whitespace-nowrap"
                  >
                    +1 {ATTRIBUTE_LABELS[attr]}
                  </span>
                ))}
              </div>
              <div>
                <p className={LABEL}>Ponto forte gratuito</p>
                <p className="m-0 text-sm leading-snug">
                  <span className="font-bold text-[#B51766]">{rule.strength}.</span> {rule.strengthText}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
      </div>

      <div className="contents min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:gap-3 min-[70rem]:min-w-0">
      <section data-testid="gm-rules-difficulty" aria-labelledby="gm-rules-difficulty-h" className={`${CARD} order-2`}>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <GmSceneTitle id="gm-rules-difficulty-h" icon={<Gauge aria-hidden="true" />} seal="text-[#0F6B60]">
          Dificuldade
        </GmSceneTitle>
          <div
            data-testid="gm-rules-difficulty-view"
            role="group"
            aria-label="O que mostrar"
            className="inline-flex shrink-0 overflow-hidden rounded-full border-2 border-[#17111F]"
          >
            {(
              [
                ['difficulty', 'Dificuldade'],
                ['degrees', 'Falhas'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={difficultyView === id}
                onClick={() => setDifficultyView(id)}
                className={`min-h-[28px] max-[70rem]:min-h-[44px] px-3 max-[70rem]:px-4 text-xs font-bold whitespace-nowrap border-r-2 border-[#17111F] last:border-r-0 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#E5348B] ${
                  difficultyView === id ? 'bg-[#6B3FA0] text-[#FFFDF7]' : 'bg-[#FFFDF7] text-[#17111F] hover:bg-[#F3EADB]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* As duas visões ocupam a mesma célula: o cartão fica sempre com a altura da mais alta e nada pula na troca. */}
        <div className="mt-3 grid">
          <div
            className={`col-start-1 row-start-1 min-w-0 flex flex-col ${difficultyView === 'degrees' ? '' : 'invisible'}`}
            aria-hidden={difficultyView !== 'degrees'}
          >
            <div className="flex overflow-hidden rounded-lg border-2 border-[#17111F]" aria-hidden="true">
              {DEGREE_BANDS.map((band) => (
                <div
                  key={band.range}
                  className="flex-1 min-w-0 py-2 text-center font-display text-sm max-[44rem]:text-xs leading-none border-r-2 border-[#17111F] last:border-r-0"
                  style={{ backgroundColor: band.color, color: bandTextColor(band.color) }}
                >
                  {band.short}
                </div>
              ))}
            </div>

            <ul data-testid="gm-rules-degrees" className="mt-3 m-0 p-0 list-none flex flex-col">
              {DEGREE_BANDS.map((band, index) => (
                <li
                  key={band.range}
                  className={
                    // Entre o último sucesso e a primeira falha a linha é roxa e um pouco mais grossa.
                    index > 0 && DEGREE_BANDS[index - 1].outcome !== band.outcome
                      ? 'mt-1 pt-1 border-t-2 border-dashed border-[#6B3FA0]'
                      : 'border-t border-dashed border-[#C7B9A1] first:border-t-0'
                  }
                >
                  <div className="flex items-baseline gap-2 py-1.5">
                    <span
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 self-start rounded-sm border-2 border-[#17111F]"
                      style={{ backgroundColor: band.color }}
                      aria-hidden="true"
                    />
                    <span className="w-[5.75rem] shrink-0 font-display text-base leading-none text-[#6B3FA0] whitespace-nowrap">
                      {band.range}
                    </span>
                    <p className="m-0 min-w-0 text-sm leading-snug">
                      <span className="font-bold">{band.label}.</span> {band.meaning}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <p className={`mt-auto pt-2 ${NOTE}`}>{DEGREE_NOTE}</p>
          </div>

          <div
            className={`col-start-1 row-start-1 min-w-0 flex flex-col ${difficultyView === 'difficulty' ? '' : 'invisible'}`}
            aria-hidden={difficultyView !== 'difficulty'}
          >
        <div className="flex overflow-hidden rounded-lg border-2 border-[#17111F]" aria-hidden="true">
          {DIFFICULTY_BANDS.map((band) => (
            <div
              key={band.range}
              className="flex-1 min-w-0 py-2 text-center font-display text-sm max-[44rem]:text-xs leading-none border-r-2 border-[#17111F] last:border-r-0"
              style={{ backgroundColor: band.color, color: bandTextColor(band.color) }}
            >
              {band.range}
            </div>
          ))}
        </div>

        <ul className="mt-3 m-0 p-0 list-none flex flex-col">
          {DIFFICULTY_BANDS.map((band) => (
            <li
              key={band.range}
              className="flex items-baseline gap-2 py-1.5 border-t border-dashed border-[#C7B9A1] first:border-t-0"
            >
              <span
                className="mt-0.5 h-3.5 w-3.5 shrink-0 self-start rounded-sm border-2 border-[#17111F]"
                style={{ backgroundColor: band.color }}
                aria-hidden="true"
              />
              <span className="w-14 shrink-0 font-display text-base leading-none text-[#6B3FA0]">
                {band.range}
              </span>
              <p className="m-0 min-w-0 text-sm leading-snug">
                <span className="font-bold">{band.label}.</span> {band.meaning}
              </p>
            </li>
          ))}
        </ul>

        <p className={`mt-auto pt-2 ${NOTE}`}>{DIFFICULTY_NOTE}</p>
          </div>
        </div>
      </section>

      <section data-testid="gm-rules-luck" aria-labelledby="gm-rules-luck-h" className={`${CARD} order-3`}>
        <GmSceneTitle id="gm-rules-luck-h" icon={<Clover aria-hidden="true" />} seal="text-[#0F6B60]">
          Golpe de sorte e ajuda
        </GmSceneTitle>
        <div className="mt-3 flex flex-col gap-2">
          {LUCK_AND_HELP.map((topic) => {
            const Icon = TOPIC_ICONS[topic.id]
            return (
              <div
                key={topic.id}
                className="min-w-0 rounded-lg border border-[#17111F]/70 bg-[#FFFDF7] px-3 py-2.5 grid grid-cols-1 min-[44rem]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-4 gap-y-2"
              >
                <div className="min-w-0 flex flex-col items-start gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-[#17111F] bg-[#F2C230]"
                      aria-hidden="true"
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <h3 className="m-0 font-display text-lg uppercase tracking-wide text-[#B51766] leading-tight">
                      {topic.title}
                    </h3>
                  </div>
                  <p className="m-0 text-sm font-semibold text-[#6B3FA0] leading-snug">{topic.summary}</p>
                  {topic.id === 'bonded' && (
                    <button
                      type="button"
                      data-testid="gm-rules-bonded-open"
                      onClick={() => setBondedOpen(true)}
                      className="min-h-[30px] max-[70rem]:min-h-[44px] inline-flex items-center gap-1.5 rounded-full border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] px-3 max-[70rem]:px-4 text-xs font-bold text-[#17111F] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                    >
                      <List className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Ver a lista</span>
                    </button>
                  )}
                </div>
                <div className="min-w-0">
                  <ul className="m-0 pl-4 list-disc marker:text-[#6B3FA0] flex flex-col gap-1">
                    {topic.points.map((point) => (
                      <li key={point} className="text-sm leading-snug">
                        {point}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )
          })}
        </div>
      </section>
      </div>
    </div>
    {/* Fora do main ampliado do escudo, para o menu ter o tamanho dos outros menus do site. */}
    {bondedOpen &&
      createPortal(<GmBondedActionsMenu onClose={() => setBondedOpen(false)} />, document.body)}
    </>
  )
}
