import { useEffect } from 'react'
import { Check, Lock, X } from 'lucide-react'
import { DEFAULT_INTIMACY_RULES, effectiveAgeGroup, lockedReason } from '../../../lib/intimacy'
import type { IntimacyRules, PresetIntimacyOption } from '../../../types/presets'
import {
  DEFAULT_INTIMACY_EMPTY_LABEL,
  DEFAULT_INTIMACY_OPTIONS,
  formatConsentSummary,
  type AgeGroupId,
  type Consent,
  type IntimacyOptionId,
} from '../../../types/sheet'
import { ConsentBlockIcon } from '../icons/KobIcons'

interface ConsentModalProps {
  consent: Consent
  intimacyOptions?: PresetIntimacyOption[]
  emptyLabel?: string
  rules?: IntimacyRules
  ageGroup?: AgeGroupId | null
  age?: number | null
  onChange: (patch: Partial<Consent>) => void
  onClose: () => void
}

export function ConsentModal({
  consent,
  intimacyOptions = DEFAULT_INTIMACY_OPTIONS,
  emptyLabel = DEFAULT_INTIMACY_EMPTY_LABEL,
  rules = DEFAULT_INTIMACY_RULES,
  ageGroup = null,
  age = null,
  onChange,
  onClose,
}: ConsentModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const noBand = effectiveAgeGroup(ageGroup, age) === null

  // Uma opção por grupo: marcar troca a outra do mesmo grupo; clicar na marcada desmarca.
  const toggleIntimacy = (optId: IntimacyOptionId) => {
    if (lockedReason(rules, optId, ageGroup, age)) return
    const group = rules.groups.find((g) => g.includes(optId)) ?? [optId]
    const current = new Set(consent.intimacy)
    const wasOn = current.has(optId)
    for (const other of group) current.delete(other)
    if (!wasOn) current.add(optId)
    const ordered = intimacyOptions.map((o) => o.id).filter((id) => current.has(id))
    onChange({ intimacy: ordered })
  }

  const summaryText = formatConsentSummary(consent.intimacy, intimacyOptions, emptyLabel)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="consent-dialog-title"
      className="fixed inset-0 z-50 bg-[#120920]/80 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4 print:hidden kob-overlay-in"
    >
      <div className="w-full max-w-2xl max-h-[94dvh] sm:max-h-[90vh] flex flex-col kob-paper-sheet rounded-xl max-sm:rounded-b-none overflow-hidden kob-pop-in">
        {/* Cabeçalho noturno ilustrado */}
        <div className="shrink-0 px-4 sm:px-5 py-3 sm:py-3.5 bg-[#26153F] text-[#F3EADB] border-b-[3px] border-[#17111F] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ConsentBlockIcon className="w-8 h-8 shrink-0" />
            <div>
              <span className="font-brush text-base text-[#F2C230] block leading-none">
                Segurança &amp; Mesa
              </span>
              <h2
                id="consent-dialog-title"
                className="font-display text-2xl uppercase tracking-wide text-[#FFFDF7]"
              >
                Ficha de Consentimento
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar ficha de consentimento"
            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border-2 border-[#6B3FA0] bg-[#1B0F2E] hover:bg-[#3A2060] text-[#F3EADB] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-6 min-h-0 flex-1">
          {/* Bloco principal: Intimidade (regra da seção 4.1) */}
          <section className="rounded-xl bg-[#FAF5EC] border-2 border-[#17111F] p-4 shadow-[3px_3px_0_#17111F]">
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
              <h3 className="font-display text-xl uppercase tracking-wide text-[#17111F]">
                Intimidade e Romance
              </h3>
              <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#26153F] text-[#F2C230]">
                Visível na campanha
              </span>
            </div>
            <p className="text-[15px] text-[#4A3B5C] mb-3 leading-snug">
              Escolha no máximo uma opção por grupo; você pode trocar quando quiser. Os outros jogadores da campanha verão este resumo; se nada estiver marcado, aparecerá <strong>"{emptyLabel}"</strong>.
            </p>

            {noBand && (
              <p
                data-testid="consent-need-age"
                className="mb-3 rounded-lg border-2 border-[#C98A2C] bg-[#FDE8B8] px-3 py-2 text-[15px] font-semibold text-[#6B3E04] leading-snug"
              >
                Defina a idade ou a faixa do personagem para liberar mais opções. Por enquanto só Crush está disponível.
              </p>
            )}

            <div className="space-y-4">
              {rules.groups.map((group, gi) => (
                <fieldset key={gi} className="min-w-0">
                  <legend className="mb-1.5 flex flex-wrap items-baseline gap-2">
                    <span className="font-display text-lg uppercase tracking-wide text-[#17111F]">
                      {gi === 0 ? 'Cenas' : 'Romance'}
                    </span>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#5E4E70]">escolha uma</span>
                  </legend>
                  <div className="flex flex-wrap gap-2">
                    {group.map((optId) => {
                      const opt = intimacyOptions.find((o) => o.id === optId)
                      if (!opt) return null
                      const active = consent.intimacy.includes(opt.id)
                      const reason = lockedReason(rules, opt.id, ageGroup, age)
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          data-testid={`consent-intimacy-${opt.id}`}
                          aria-pressed={active}
                          aria-disabled={reason ? 'true' : undefined}
                          title={reason ?? undefined}
                          onClick={() => toggleIntimacy(opt.id)}
                          className={`min-h-[44px] inline-flex flex-col items-start justify-center gap-0 px-3.5 py-1.5 rounded-lg border-2 text-[15px] transition-[translate,box-shadow] focus-visible:outline-3 focus-visible:outline-[#6B3FA0] ${
                            reason
                              ? 'bg-[#EAE0CE]/70 text-[#6E5D80] border-[#B8A990] border-dashed cursor-not-allowed font-bold'
                              : active
                                ? 'bg-[#E5348B] text-[#FFFDF7] border-[#17111F] shadow-[3px_3px_0_#17111F] font-extrabold cursor-pointer -translate-y-px kob-bump-soft'
                                : 'bg-[#FFFDF7] text-[#17111F] border-[#9E8C72] hover:border-[#17111F] hover:bg-[#F3EADB] cursor-pointer font-bold'
                          }`}
                        >
                          <span className="inline-flex items-center gap-2">
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                                active
                                  ? 'bg-[#FFFDF7] text-[#E5348B] border-[#17111F]'
                                  : 'bg-[#EAE0CE] border-[#7D6E8F]'
                              }`}
                              aria-hidden="true"
                            >
                              {reason ? (
                                <Lock className="w-3 h-3" />
                              ) : (
                                active && <Check className="w-3.5 h-3.5 stroke-[3]" />
                              )}
                            </span>
                            <span>{opt.label}</span>
                          </span>
                          {reason && (
                            <span className="text-xs font-semibold text-[#6E5D80] pl-7">{reason}</span>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              ))}
            </div>

            <div className="mt-3 pt-2.5 border-t border-dashed border-[#C7B9A1] text-sm text-[#17111F]">
              <span className="font-bold text-[#4A3B5C]">Resumo atual na ficha: </span>
              <strong className="text-[#B51766]">{summaryText}</strong>
            </div>
          </section>

          {/* Observações (a combinação de linhas e véus é feita fora do app) */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="consent-notes"
                className="block text-xs font-bold uppercase tracking-wider text-[#4A3B5C] mb-1"
              >
                Observações de segurança
              </label>
              <textarea
                id="consent-notes"
                rows={2}
                maxLength={2000}
                value={consent.notes}
                onChange={(e) => onChange({ notes: e.target.value })}
                placeholder="Combinados extras, fobias ou sinais de pausa..."
                className="w-full rounded-lg border-2 border-[#C7B9A1] focus:border-[#6B3FA0] bg-[#FFFDF7] px-3 py-2 text-[15px] text-[#17111F] focus:outline-none resize-none"
              />
            </div>
          </div>
        </div>

        <div className="shrink-0 px-4 sm:px-5 pt-3 pb-3 bg-[#EAE0CE] border-t-2 border-[#17111F] flex justify-end kob-safe-bottom">
          <button
            type="button"
            onClick={onClose}
            className="max-sm:w-full min-h-[48px] px-6 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-lg uppercase tracking-wider text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  )
}
