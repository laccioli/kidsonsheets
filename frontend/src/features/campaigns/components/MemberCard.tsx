import { Link } from 'react-router-dom'
import { BookOpen, Crown, Trash2, UserRound } from 'lucide-react'
import { formatConsentSummary } from '../../../types/sheet'
import type { MemberOut } from '../../../types/campaign'

interface MemberCardProps {
  member: MemberOut
  index: number
  /** O mestre pode remover jogadores (nunca o próprio mestre). */
  canRemove: boolean
  removeDisabled: boolean
  onRemove: (member: MemberOut) => void
  /** Base da rota de leitura (`/campaigns/:id/sheets`); só o mestre recebe. */
  openSheetTo?: string
  /** Rota da ficha completa (`/sheets/:id`); só o cartão do próprio dono recebe. */
  ownSheetTo?: string
  /** Origem enviada ao editor para o botão de voltar levar de volta à mesa. */
  ownSheetFrom?: string
}

export function MemberCard({
  member,
  index,
  canRemove,
  removeDisabled,
  onRemove,
  openSheetTo,
  ownSheetTo,
  ownSheetFrom,
}: MemberCardProps) {
  const sheet = member.sheet
  const tilt =
    index % 3 === 0 ? 'sm:-rotate-[0.6deg]' : index % 3 === 1 ? 'sm:rotate-[0.5deg]' : ''

  return (
    <article
      data-testid="member-card"
      data-user-id={member.user_id}
      data-role={member.role}
      data-has-sheet={sheet ? 'true' : 'false'}
      className={`kob-member-card relative kob-paper-sheet kob-rise-in rounded-xl p-4 pt-5 ${tilt}`}
      style={{ animationDelay: `${Math.min(index, 8) * 60 + 80}ms` }}
    >
      <div
        className="kob-tape absolute -top-2.5 left-8 w-20 h-5 -rotate-2 rounded-[2px]"
        aria-hidden="true"
      />

      <div className="flex items-start gap-3">
        <div className="w-24 h-28 shrink-0 bg-[#FFFDF7] p-1.5 pb-4 border-2 border-[#17111F] shadow-[2px_2px_0_#17111F] -rotate-2 flex items-center justify-center overflow-hidden">
          {sheet?.portrait_url ? (
            <img
              src={sheet.portrait_url}
              alt={`Retrato de ${sheet.name || 'personagem'}`}
              className="w-full h-full object-cover bg-[#26153F]"
            />
          ) : (
            <div
              className={`w-full h-full flex items-center justify-center text-[#6B3FA0] ${
                sheet ? 'bg-[#EAE0CE]' : 'border-2 border-dashed border-[#C7B9A1] bg-[#F3EADB]'
              }`}
            >
              <UserRound className="w-9 h-9" aria-hidden="true" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          {sheet ? (
            <>
              <h3
                data-testid="member-sheet-name"
                className="font-display text-2xl uppercase tracking-wide text-[#17111F] leading-tight break-words"
              >
                {sheet.name.trim() || 'Personagem sem nome'}
              </h3>
              <p className="text-[15px] font-bold text-[#B51766] break-words mt-0.5">
                {sheet.archetype.trim() || 'Tropo livre'}
              </p>
              {/* Letra pequena para o texto caber em uma linha ao lado do retrato. */}
              <p
                data-testid="member-consent"
                data-intimacy={sheet.intimacy.length === 0 ? 'none' : 'some'}
                className={`mt-1 inline-block max-w-full rounded-md border px-1.5 py-0.5 text-[11px] font-bold leading-tight tracking-tight break-words ${
                  sheet.intimacy.length === 0
                    ? 'bg-[#FBE3E1] border-[#E8A5A0] text-[#8E2A2A]'
                    : 'bg-[#FCE4EF] border-[#EFA9CB] text-[#9C1458]'
                }`}
              >
                {formatConsentSummary(sheet.intimacy)}
              </p>
            </>
          ) : (
            <p className="font-display text-xl uppercase tracking-wide text-[#5E4E70] leading-tight">
              Ainda sem ficha
            </p>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-[#4A3B5C]">
          <span data-testid="member-username" className="truncate">
            {member.username}
          </span>
          {member.role === 'gm' && (
            <span
              data-testid="member-gm-badge"
              className="inline-flex items-center gap-1 rounded-full border-2 border-[#17111F] bg-[#F2C230] px-2 py-0.5 text-xs font-bold text-[#17111F]"
            >
              <Crown className="w-3 h-3" aria-hidden="true" />
              Mestre
            </span>
          )}
        </p>
        {canRemove && member.role !== 'gm' && (
          <button
            type="button"
            data-testid="member-remove"
            disabled={removeDisabled}
            onClick={() => onRemove(member)}
            aria-label={`Remover ${member.username} da mesa`}
            className="min-h-[44px] min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-lg text-[#B8282E] hover:bg-[#FDECEB] disabled:opacity-60 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B8282E]"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {ownSheetTo && sheet && (
        <Link
          to={ownSheetTo}
          state={ownSheetFrom ? { from: ownSheetFrom } : undefined}
          data-testid="member-open-own-sheet"
          className="mt-3 min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] px-3 py-2 text-[15px] font-bold text-[#17111F] shadow-[2px_2px_0_#17111F] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
        >
          <BookOpen className="w-4 h-4" aria-hidden="true" />
          <span>Abrir minha ficha</span>
        </Link>
      )}

      {openSheetTo && sheet && (
        <Link
          to={`${openSheetTo}/${encodeURIComponent(sheet.id)}`}
          data-testid="member-open-sheet"
          className="mt-3 min-h-[44px] w-full inline-flex items-center justify-center gap-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] px-3 py-2 text-[15px] font-bold text-[#17111F] shadow-[2px_2px_0_#17111F] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
        >
          <BookOpen className="w-4 h-4" aria-hidden="true" />
          <span>Abrir ficha</span>
        </Link>
      )}

      <span
        className="kob-sheen"
        aria-hidden="true"
        style={{ animationDelay: `${Math.min(index, 8) * 60 + 80 + 450}ms` }}
      />
    </article>
  )
}
