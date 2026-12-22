import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Minus, Plus, Skull } from 'lucide-react'
import { GmExpandButton } from './GmExpandButton'
import { EXPANDED_LIST } from './sceneSupport'
import { GmSceneTitle } from './GmSceneTitle'
import { api, ApiError } from '../../lib/api'
import type { Threat } from '../../types/campaign'
import { ConfirmDeleteButton } from './GmHooksTable'

interface GmThreatPanelProps {
  campaignId: number
  archived: boolean
  threats: Threat[]
  setThreats: Dispatch<SetStateAction<Threat[]>>
  onAuthError: (err: unknown) => boolean
  expanded: boolean
  onToggleExpand: () => void
}

const LABEL = 'text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]'
const FIELD =
  'kob-ink-field w-full min-w-0 px-1.5 py-0.5 text-[15px] max-[70rem]:text-[16px] max-[70rem]:min-h-[44px] text-[#17111F]'
const STEP =
  'h-[22px] w-[22px] max-[70rem]:h-11 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center rounded border-[1.5px] border-[#17111F] bg-[#EAE0CE] hover:bg-[#F2C230] text-[#17111F] cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-[#EAE0CE] focus-visible:outline-2 focus-visible:outline-[#E5348B]'
const SMALL_BTN =
  'min-h-[26px] max-[70rem]:min-h-[44px] px-2.5 rounded-full border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#F3EADB] text-sm font-bold text-[#17111F] whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]'
const MAX_PSYCHE = 99

function ThreatCard({
  threat,
  campaignId,
  readOnly,
  autoFocus,
  setThreats,
  onAuthError,
}: {
  threat: Threat
  campaignId: number
  readOnly: boolean
  autoFocus: boolean
  setThreats: Dispatch<SetStateAction<Threat[]>>
  onAuthError: (err: unknown) => boolean
}) {
  const [name, setName] = useState(threat.name)
  const [rules, setRules] = useState(threat.rules)
  const [psyche, setPsyche] = useState<number | null>(threat.psyche)
  const [step, setStep] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const nameRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (autoFocus) {
      nameRef.current?.focus()
      nameRef.current?.select()
    }
  }, [autoFocus])

  const fail = (err: unknown) => {
    if (onAuthError(err)) return
    setError(err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.')
  }

  const patch = async (body: { name?: string; psyche?: number | null; rules?: string }) => {
    setError(null)
    try {
      const out = await api.campaigns.updateThreat(campaignId, threat.id, body)
      setThreats((prev) => prev.map((t) => (t.id === out.id ? out : t)))
      return true
    } catch (err) {
      fail(err)
      return false
    }
  }

  const commitName = async () => {
    const clean = name.trim()
    if (!clean) {
      setName(threat.name)
      return
    }
    if (clean === threat.name) return
    if (!(await patch({ name: clean }))) setName(threat.name)
  }

  const commitRules = async () => {
    if (rules === threat.rules) return
    if (!(await patch({ rules }))) setRules(threat.rules)
  }

  const changePsyche = async (value: number | null) => {
    if (value === threat.psyche) return
    if (!(await patch({ psyche: value }))) setPsyche(threat.psyche)
  }

  const stepPsyche = (delta: number) => {
    setPsyche((p) => Math.max(0, Math.min(MAX_PSYCHE, (p ?? 0) + delta)))
    setStep((n) => n + 1)
  }

  // Menos e mais: o número muda na hora e a gravação espera os cliques pararem.
  useEffect(() => {
    if (step === 0) return
    const timer = window.setTimeout(() => void changePsyche(psyche), 400)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step])

  const remove = async () => {
    setError(null)
    try {
      await api.campaigns.deleteThreat(campaignId, threat.id)
      setThreats((prev) => prev.filter((t) => t.id !== threat.id))
    } catch (err) {
      fail(err)
    }
  }

  return (
    <div
      data-testid="gm-threat-card"
      data-id={threat.id}
      className="rounded-lg border border-[#17111F]/70 border-l-[6px] border-l-[#B8282E] bg-[#FFFDF7] p-2.5 min-w-0"
    >
      <div className="flex items-center gap-2 min-w-0">
        {readOnly ? (
          <p className="m-0 flex-1 min-w-0 font-display text-lg uppercase tracking-wide break-words">
            {threat.name}
          </p>
        ) : (
          <input
            ref={nameRef}
            type="text"
            maxLength={80}
            value={name}
            aria-label="Nome da ameaça"
            onChange={(e) => setName(e.target.value)}
            onBlur={() => void commitName()}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
            }}
            className="kob-ink-field flex-1 min-w-0 px-1.5 py-0.5 font-display text-lg max-[70rem]:text-[18px] max-[70rem]:min-h-[44px] uppercase tracking-wide text-[#17111F]"
          />
        )}
        {!readOnly && <ConfirmDeleteButton label="Excluir ameaça" onConfirm={() => void remove()} />}
      </div>

      <div className="mt-2 flex items-center gap-2 flex-wrap">
        <span className={LABEL}>Psique</span>
        {psyche === null ? (
          !readOnly && (
            <button
              type="button"
              data-testid="gm-threat-psyche-on"
              onClick={() => {
                setPsyche(0)
                void changePsyche(0)
              }}
              className={SMALL_BTN}
            >
              Usar psique
            </button>
          )
        ) : readOnly ? (
          <span className="text-[15px] font-bold">{psyche}</span>
        ) : (
          <>
            <div
              data-testid="gm-threat-psyche"
              className="h-[30px] max-[70rem]:h-auto max-[70rem]:p-0.5 shrink-0 inline-flex items-center gap-0.5 rounded-md border-2 border-[#17111F] bg-[#FAF5EC] px-0.5"
            >
              <button
                type="button"
                aria-label="Diminuir psique"
                disabled={psyche <= 0}
                onClick={() => stepPsyche(-1)}
                className={STEP}
              >
                <Minus className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
              </button>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                value={String(psyche)}
                aria-label="Psique"
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 2)
                  setPsyche(digits === '' ? 0 : +digits)
                }}
                onBlur={() => void changePsyche(psyche)}
                className="w-9 max-[70rem]:w-11 min-w-0 bg-transparent border-0 p-0 text-center text-[15px] max-[70rem]:text-[16px] font-bold text-[#17111F] focus:outline-none"
              />
              <button
                type="button"
                aria-label="Aumentar psique"
                disabled={psyche >= MAX_PSYCHE}
                onClick={() => stepPsyche(1)}
                className={STEP}
              >
                <Plus className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              data-testid="gm-threat-psyche-off"
              onClick={() => {
                setPsyche(null)
                void changePsyche(null)
              }}
              className={SMALL_BTN}
            >
              Tirar
            </button>
          </>
        )}
      </div>

      <div className="mt-2">
        <span className={LABEL}>Regras especiais</span>
        {readOnly ? (
          <p className="m-0 text-sm leading-snug break-words whitespace-pre-wrap">{threat.rules}</p>
        ) : (
          <textarea
            data-testid="gm-threat-rules"
            rows={3}
            maxLength={2000}
            value={rules}
            aria-label="Regras especiais"
            placeholder="O que ela pode fazer, o que custa, como reage..."
            onChange={(e) => setRules(e.target.value)}
            onBlur={() => void commitRules()}
            className={`${FIELD} leading-snug resize-y`}
          />
        )}
      </div>

      {error && (
        <p role="alert" className="m-0 mt-1 text-xs font-medium text-[#B8282E]">
          {error}
        </p>
      )}
    </div>
  )
}

/** Cartões de ameaça: nome, psique opcional e regras especiais. */
export function GmThreatPanel({ campaignId, archived, threats, setThreats, onAuthError, expanded, onToggleExpand }: GmThreatPanelProps) {
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [focusId, setFocusId] = useState<number | null>(null)

  const create = async () => {
    if (creating) return
    setCreating(true)
    setError(null)
    try {
      const out = await api.campaigns.addThreat(campaignId, { name: 'Nova ameaça' })
      setThreats((prev) => [...prev, out])
      setFocusId(out.id)
    } catch (err) {
      if (!onAuthError(err)) {
        setError(err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.')
      }
    } finally {
      setCreating(false)
    }
  }

  return (
    <section
      data-testid="gm-threats"
      aria-labelledby="gm-threats-h"
      className="kob-paper-sheet rounded-xl p-4 text-[#17111F] min-w-0 min-[70rem]:h-full min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:min-h-0"
    >
      <div className="flex items-start justify-between gap-2">
        <GmSceneTitle id="gm-threats-h" icon={<Skull aria-hidden="true" />} seal="text-[#B8282E]">
          Personagens poderosos e ameaças
        </GmSceneTitle>
        <div className="flex items-center gap-2 shrink-0">
        {!archived && (
          <button
            type="button"
            data-testid="gm-threat-new"
            disabled={creating}
            onClick={() => void create()}
            className="min-h-[36px] max-[70rem]:min-h-[44px] inline-flex items-center gap-1.5 px-3 max-[70rem]:px-3.5 text-sm font-bold whitespace-nowrap rounded-lg border-2 border-[#17111F] bg-[#3FB5A8] hover:bg-[#2F9E91] shadow-[2px_2px_0_#17111F] cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Adicionar
          </button>
        )}
        <GmExpandButton label="Personagens poderosos e ameaças" expanded={expanded} onToggle={onToggleExpand} className="max-[44rem]:hidden" />
        </div>
      </div>
      {error && (
        <p role="alert" className="m-0 mt-2 text-xs font-medium text-[#B8282E]">
          {error}
        </p>
      )}
      {threats.length === 0 ? (
        <p className="m-0 font-brush text-xl leading-tight text-[#5E4E70] mt-3">Nenhuma ameaça nesta sessão.</p>
      ) : (
        <div className={`mt-3 flex flex-col gap-2 min-[44rem]:max-h-80 min-[44rem]:overflow-y-auto min-[44rem]:pr-1.5 min-[44rem]:pb-1 min-[70rem]:max-h-none min-[70rem]:flex-1 min-[70rem]:min-h-0 ${expanded ? EXPANDED_LIST : ''}`}>
          {threats.map((t) => (
            <ThreatCard
              key={t.id}
              threat={t}
              campaignId={campaignId}
              readOnly={archived}
              autoFocus={focusId === t.id}
              setThreats={setThreats}
              onAuthError={onAuthError}
            />
          ))}
        </div>
      )}
    </section>
  )
}
