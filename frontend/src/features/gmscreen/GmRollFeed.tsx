import { Dices, Sparkles } from 'lucide-react'
import { GmSceneTitle } from './GmSceneTitle'
import { ATTRIBUTE_LABELS } from '../../types/sheet'
import type { CampaignRoll } from '../../types/campaign'
import { PolyhedralDie } from '../sheet/dice/PolyhedralDie'
import { formatBreakdown } from '../sheet/dice/roll'

function formatRollTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
}

interface GmRollFeedProps {
  headingId: string
  rolls: CampaignRoll[]
  animatedIds: ReadonlySet<number>
}

/** Coluna das dez últimas rolagens dos personagens da mesa. */
export function GmRollFeed({ headingId, rolls, animatedIds }: GmRollFeedProps) {
  return (
    <div
      data-testid="gm-roll-feed"
      aria-live="polite"
      className="bg-[#26153F] border-[2.5px] border-[#17111F] shadow-[3px_3px_0_#11081F] rounded-xl flex flex-col max-h-80 min-[70rem]:max-h-none min-[70rem]:absolute min-[70rem]:inset-0"
    >
      <GmSceneTitle
        id={headingId}
        icon={<Dices aria-hidden="true" />}
        seal="text-[#F2C230]"
        className="shrink-0 px-3.5 pt-3 pb-2 text-[#FFFDF7]"
      >
        Últimas rolagens
      </GmSceneTitle>

      {rolls.length === 0 ? (
        <p className="m-0 px-3.5 pb-4 font-brush text-xl leading-tight text-[#C7AFE8]">Nenhuma rolagem ainda.</p>
      ) : (
        <ul className="m-0 list-none p-0 px-3 pb-3 flex flex-col gap-3 min-h-0 overflow-y-auto">
          {rolls.map((roll) => {
            const exploded = roll.faces.length > 1
            const showBreakdown = exploded || roll.bonus !== 0
            const lastFace = roll.faces[roll.faces.length - 1]
            const timeText = formatRollTime(roll.created_at)
            const isNew = animatedIds.has(roll.id)

            return (
              <li
                key={roll.id}
                data-testid="gm-roll-item"
                data-roll-id={roll.id}
                data-total={roll.total}
                className={`min-w-0 ${isNew ? 'kob-slide-up' : ''}`}
              >
                <p className="mb-1 text-sm font-bold text-[#F3EADB] leading-tight break-words">
                  {roll.character_name.trim() || 'Personagem sem nome'}
                </p>
                <div
                  className={`flex items-center gap-2.5 rounded-lg border-2 border-[#17111F] px-2.5 py-2 text-[#17111F] ${
                    exploded ? 'bg-[#FFF3BF]' : 'bg-[#FFFDF7]'
                  }`}
                >
                  <PolyhedralDie die={roll.die} face={lastFace} className="w-9 h-9 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base uppercase tracking-wide leading-tight">
                      {ATTRIBUTE_LABELS[roll.attr]}
                    </p>
                    {showBreakdown && (
                      <p className="text-[11px] font-bold tabular-nums text-[#4A3B5C] leading-tight break-words">
                        {formatBreakdown(roll.faces, roll.bonus)}
                      </p>
                    )}
                    {exploded && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-[#17111F] bg-[#F2C230] px-1.5 py-0.5 font-sans text-[10px] font-extrabold uppercase leading-none whitespace-nowrap">
                        <Sparkles className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                        Explodiu!
                      </span>
                    )}
                  </div>
                  <div className="shrink-0 flex items-baseline gap-1.5">
                    <span className="text-sm font-bold text-[#5E4E70]">=</span>
                    <span className="font-display text-3xl leading-none tabular-nums text-[#6B3FA0]">
                      {roll.total}
                    </span>
                  </div>
                </div>
                <p className="mt-1 text-right text-[10px] text-[#C7AFE8] leading-tight">
                  {timeText ? `${timeText} · ${roll.username}` : roll.username}
                </p>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
