import { Link } from 'react-router-dom'
import { BookOpen, UserRound } from 'lucide-react'
import {
  AGE_GROUP_LABELS,
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  formatConsentSummary,
  injuryPenalties,
  type AttributeId,
} from '../../types/sheet'
import type { MemberOut, QuickSheetCard } from '../../types/campaign'
import { PolyhedralDie } from '../sheet/dice/PolyhedralDie'

const ATTRIBUTE_SHORT: Record<AttributeId, string> = {
  brains: 'CÉR',
  brawn: 'MÚS',
  fight: 'LUT',
  flight: 'FUG',
  charm: 'CHA',
  grit: 'COR',
}

function formatBonus(n: number): string {
  if (n === 0) return '0'
  return n > 0 ? `+${n}` : `\u2212${Math.abs(n)}`
}

const LABEL = 'text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]'

function MiniQuick({ quick }: { quick: QuickSheetCard }) {
  const penalties = injuryPenalties(quick.injuries)
  const lit = quick.tokens.filter(Boolean).length
  const injuries = quick.injuries.filter((i) => i.name.trim() || i.stat)
  const strengths = quick.strengths.map((s) => s.trim()).filter(Boolean)

  return (
    <>
      <ul className="mt-3 grid grid-cols-6 gap-1 list-none p-0 m-0">
        {ATTRIBUTE_ORDER.map((id) => {
          const attr = quick.attributes[id]
          const bonus = (attr?.bonus ?? 0) - penalties[id]
          return (
            <li
              key={id}
              title={ATTRIBUTE_LABELS[id]}
              className="flex min-w-0 flex-col items-center gap-0.5"
            >
              <span className={LABEL} aria-hidden="true">
                {ATTRIBUTE_SHORT[id]}
              </span>
              <span className="sr-only">
                {ATTRIBUTE_LABELS[id]}: {attr?.die ?? 'sem dado'}, {formatBonus(bonus)}
              </span>
              <PolyhedralDie die={attr?.die ?? null} className="w-8 h-8" />
              <span
                aria-hidden="true"
                className={`text-xs font-bold leading-none ${
                  bonus < 0 ? 'text-[#B8282E]' : 'text-[#17111F]'
                }`}
              >
                {formatBonus(bonus)}
              </span>
            </li>
          )
        })}
      </ul>

      <div className="mt-2.5 flex items-center gap-2">
        <span className={LABEL}>Tokens</span>
        <span className="flex gap-1" aria-label={`${lit} de ${quick.tokens.length} tokens acesos`}>
          {quick.tokens.map((on, i) => (
            <span
              key={i}
              aria-hidden="true"
              className={`inline-block h-3.5 w-3.5 rounded-full border-2 border-[#17111F] ${
                on ? 'bg-[#F2C230]' : 'bg-transparent'
              }`}
            />
          ))}
        </span>
      </div>

      <div className="mt-2">
        <span className={LABEL}>Desvantagens</span>
        {injuries.length === 0 ? (
          <p className="text-xs text-[#4A3B5C] leading-snug">Nenhum</p>
        ) : (
          <ul className="m-0 list-none p-0 text-xs leading-snug text-[#17111F]">
            {injuries.map((inj) => (
              <li key={inj.id} className="break-words">
                {inj.name.trim() || 'Desvantagem'}
                {inj.stat ? (
                  <span className="font-bold text-[#B8282E]">
                    {' '}
                    {'\u2212'}{inj.penalty} em {ATTRIBUTE_LABELS[inj.stat]}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-2">
        <span className={LABEL}>Pontos fortes</span>
        <p className="text-xs leading-snug text-[#17111F] break-words">
          {strengths.length > 0 ? strengths.join(' · ') : 'Nenhum'}
        </p>
      </div>
    </>
  )
}

interface GmMiniCardProps {
  campaignId: number
  member: MemberOut
  /** Mesa arquivada não abre ficha de jogador. */
  canOpen: boolean
}

/** Cartão compacto de um personagem da mesa no escudo do mestre. */
export function GmMiniCard({ campaignId, member, canOpen }: GmMiniCardProps) {
  const sheet = member.sheet
  const quick = member.quick
  const ageText = quick
    ? [
        quick.age !== null ? `${quick.age} anos` : null,
        quick.age_group ? AGE_GROUP_LABELS[quick.age_group] : null,
      ]
        .filter(Boolean)
        .join(' · ') || 'Idade livre'
    : ''
  const pronouns = quick?.pronouns.trim() ?? ''

  return (
    <article
      data-testid="gm-mini-card"
      data-user-id={member.user_id}
      className="kob-paper-sheet rounded-xl p-3 flex flex-col min-w-0 h-full text-[#17111F]"
    >
      {/* Altura fixa (nome em duas linhas + três linhas de texto): os dados ficam na mesma altura em todas as fichas. */}
      <div className="flex items-center gap-3 min-w-0 min-h-[5.875rem]">
        <div className="w-16 h-16 shrink-0 bg-[#FFFDF7] p-0.5 border-2 border-[#17111F] flex items-center justify-center overflow-hidden">
          {sheet?.portrait_url ? (
            <img
              src={sheet.portrait_url}
              alt={`Retrato de ${sheet.name || 'personagem'}`}
              className="w-full h-full object-cover bg-[#26153F]"
            />
          ) : (
            <div
              className={`w-full h-full flex items-center justify-center text-[#6B3FA0] ${
                sheet ? 'bg-[#EAE0CE]' : 'border border-dashed border-[#C7B9A1] bg-[#F3EADB]'
              }`}
            >
              <UserRound className="w-6 h-6" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {sheet ? (
            <>
              <h3 className="font-display text-xl uppercase tracking-wide text-[#17111F] leading-none mb-1 break-words">
                {sheet.name.trim() || 'Personagem sem nome'}
              </h3>
              <p
                title={sheet.archetype.trim() || undefined}
                className="text-xs font-bold text-[#B51766] truncate leading-snug"
              >
                {sheet.archetype.trim() || 'Tropo livre'}
              </p>
              <p
                title={member.username}
                className="text-xs font-semibold text-[#4A3B5C] truncate leading-snug"
              >
                {member.username}
              </p>
              {quick && (
                <p
                  title={`${ageText}${pronouns ? ` · ${pronouns}` : ''}`}
                  className="text-xs text-[#4A3B5C] truncate leading-snug"
                >
                  {ageText}
                  {pronouns ? ` · ${pronouns}` : ''}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="font-display text-xl uppercase tracking-wide text-[#5E4E70] leading-tight">
                Ainda sem ficha
              </p>
              <p
                title={member.username}
                className="text-xs font-semibold text-[#4A3B5C] truncate leading-snug"
              >
                {member.username}
              </p>
            </>
          )}
        </div>
      </div>

      {sheet && (
        <span
          className={`mt-2.5 self-start max-w-full rounded border px-1.5 py-0.5 text-[11px] font-bold leading-snug break-words ${
            sheet.intimacy.length === 0
              ? 'bg-[#FBE3E1] border-[#E8A5A0] text-[#8E2A2A]'
              : 'bg-[#FCE4EF] border-[#EFA9CB] text-[#9C1458]'
          }`}
        >
          {formatConsentSummary(sheet.intimacy)}
        </span>
      )}

      {sheet && quick && <MiniQuick quick={quick} />}

      {sheet && (
        <div className="mt-auto pt-3 flex flex-col items-start gap-2">
          {quick?.bike_damaged && (
            <span className="rounded-full border border-[#17111F] bg-[#EF5B5B] px-1.5 py-0.5 text-[11px] font-bold leading-none whitespace-nowrap">
              Bicicleta danificada
            </span>
          )}
          {canOpen && (
            <Link
              to={`/campaigns/${campaignId}/sheets/${encodeURIComponent(sheet.id)}`}
              state={{ from: `/campaigns/${campaignId}/escudo` }}
              data-testid="gm-mini-open"
              className="min-h-[36px] max-[70rem]:min-h-[44px] w-full inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] px-3 py-1 text-sm font-bold text-[#17111F] shadow-[2px_2px_0_#17111F] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Abrir ficha</span>
            </Link>
          )}
        </div>
      )}
    </article>
  )
}
