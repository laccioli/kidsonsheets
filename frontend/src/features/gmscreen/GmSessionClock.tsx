import { useEffect, useRef, useState } from 'react'
import { Check, Clock, Pencil } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import type { AtmosphereClock } from '../../types/campaign'
import { GmDatePicker } from './GmDatePicker'
import { GmSceneTitle } from './GmSceneTitle'
import { GmTimeField } from './GmTimeField'
import { formatLongDate, isValidTime, legacyTime } from './sceneSupport'

interface GmSessionClockProps {
  campaignId: number
  archived: boolean
  initial: AtmosphereClock
  onAuthError: (err: unknown) => boolean
}

const LABEL = 'text-[11px] font-bold uppercase tracking-wide text-[#5E4E70]'
const FIELD =
  'w-full min-w-0 min-h-[36px] max-[70rem]:min-h-[44px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-2.5 text-[15px] max-[70rem]:text-[16px] font-bold text-[#17111F] placeholder:font-normal placeholder:text-[#8A7B9B] focus:outline-none focus:border-[#6B3FA0]'
const TEXT_KEYS = ['day', 'time', 'scene'] as const

type TextKey = (typeof TEXT_KEYS)[number]

/** Marcador único de dia, data, hora e cena: parado só mostra a linha; os campos abrem no lápis. */
export function GmSessionClock({ campaignId, archived, initial, onAuthError }: GmSessionClockProps) {
  const [saved, setSaved] = useState<AtmosphereClock>(initial)
  const [draft, setDraft] = useState<AtmosphereClock>(initial)
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const inputs = useRef<Partial<Record<TextKey, HTMLInputElement | null>>>({})

  // Ao abrir a edição, o foco vai para o primeiro campo vazio (ou o dia).
  useEffect(() => {
    if (!editing) return
    const key = TEXT_KEYS.find((k) => !draft[k].trim()) ?? 'day'
    const el = inputs.current[key]
    el?.focus()
    el?.select()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing])

  const commit = async (key: TextKey, override?: string) => {
    const value = (override ?? draft[key]).trim()
    if (key === 'time' && !isValidTime(value)) {
      // Incompleto ou fora de 00:00–23:59: volta ao último valor válido.
      setDraft((d) => ({ ...d, time: isValidTime(saved.time) ? saved.time : '' }))
      return
    }
    if (value === saved[key]) {
      if (draft[key] !== value) setDraft((d) => ({ ...d, [key]: value }))
      return
    }
    setError(null)
    try {
      const out = await api.campaigns.updateAtmosphere(campaignId, { [key]: value })
      setSaved(out.clock)
      setDraft((d) => ({ ...d, [key]: out.clock[key] }))
    } catch (err) {
      if (onAuthError(err)) return
      setDraft((d) => ({ ...d, [key]: saved[key] }))
      setError(err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.')
    }
  }

  // Data escolhida: grava junto o dia da semana se o campo Dia estiver vazio.
  const saveDate = async (date: string | null, weekday?: string) => {
    const fillDay = date !== null && weekday !== undefined && !draft.day.trim()
    setError(null)
    try {
      const out = await api.campaigns.updateAtmosphere(
        campaignId,
        fillDay ? { date, day: weekday } : { date },
      )
      setSaved(out.clock)
      setDraft((d) => ({ ...d, date: out.clock.date, day: fillDay ? out.clock.day : d.day }))
    } catch (err) {
      if (onAuthError(err)) return
      setError(err instanceof ApiError ? err.message : 'Não foi possível salvar. Tente de novo.')
    }
  }

  const day = draft.day.trim()
  const time = draft.time.trim()
  const scene = draft.scene.trim()
  const whenDate = [day, draft.date ? formatLongDate(draft.date) : ''].filter(Boolean).join(', ')
  const hasLine = Boolean(whenDate || time || scene)

  const field = (key: TextKey, label: string, example: string, max: number, wrap: string) => (
    <label className={`block min-w-0 ${wrap}`}>
      <span className={LABEL}>{label}</span>
      {key === 'time' ? (
        <GmTimeField
          inputRef={(el) => {
            inputs.current[key] = el
          }}
          testId="gm-clock-time"
          value={draft.time}
          onChange={(v) => setDraft((d) => ({ ...d, time: v }))}
          onComplete={(v) => void commit('time', v)}
          onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            setEditing(false)
          } else if (e.key === 'Escape') {
            e.preventDefault()
            setDraft(saved)
            setEditing(false)
          }
        }}
          className={FIELD}
        />
      ) : (
        <input
          ref={(el) => {
            inputs.current[key] = el
          }}
          type="text"
          data-testid={`gm-clock-${key}`}
          maxLength={max}
          value={draft[key]}
          placeholder={example}
          onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
          onBlur={() => void commit(key)}
          onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            void commit(key)
            setEditing(false)
          } else if (e.key === 'Escape') {
            e.preventDefault()
            setDraft(saved)
            setEditing(false)
          }
        }}
          className={FIELD}
        />
      )}
    </label>
  )

  return (
    <section
      data-testid="gm-clock"
      aria-labelledby="gm-clock-h"
      className="kob-paper-sheet rounded-xl p-4 text-[#17111F] min-w-0 min-[70rem]:shrink-0"
    >
      <GmSceneTitle id="gm-clock-h" icon={<Clock className="w-4 h-4" aria-hidden="true" />} seal="text-[#6B3FA0]">
        Relógio da sessão
      </GmSceneTitle>
      <div className="mt-2 flex items-start gap-2">
        <p
          data-testid="gm-clock-line"
          className={`m-0 flex-1 min-w-0 font-display text-2xl leading-tight break-words ${
            hasLine ? 'text-[#26153F]' : 'text-[#6E5D80]'
          }`}
        >
          {hasLine ? (
            <>
              {whenDate}
              {time && (
                <>
                  {whenDate ? ', ' : ''}
                  <span className="kob-scene-visor">{time}</span>
                </>
              )}
              {scene && (
                <>
                  {whenDate || time ? ' — ' : ''}
                  {scene}
                </>
              )}
            </>
          ) : (
            'Sem marcação'
          )}
        </p>
        {!archived && (
          <button
            type="button"
            data-testid="gm-clock-edit"
            aria-pressed={editing}
            aria-label={editing ? 'Concluir edição' : 'Editar marcação'}
            title={editing ? 'Concluir edição' : 'Editar marcação'}
            onClick={() => {
              if (!editing) setDraft((d) => ({ ...d, time: legacyTime(d.time) }))
              setEditing((v) => !v)
            }}
            className={`h-8 w-8 max-[70rem]:h-11 max-[70rem]:w-11 shrink-0 inline-flex items-center justify-center rounded-full cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
              editing
                ? 'border-2 border-[#17111F] bg-[#F2C230] text-[#17111F]'
                : 'text-[#6B3FA0] hover:bg-[#F3EADB]'
            }`}
          >
            {editing ? <Check className="w-4 h-4" aria-hidden="true" /> : <Pencil className="w-4 h-4" aria-hidden="true" />}
          </button>
        )}
      </div>
      {editing && !archived && (
        <>
          <div className="mt-3 flex flex-col gap-2 min-[44rem]:flex-row min-[44rem]:items-end">
            {field('day', 'Dia', 'Sexta', 30, 'min-[44rem]:w-32 min-[44rem]:shrink-0')}
            {field('time', 'Hora', '00:00', 5, 'min-[44rem]:w-24 min-[44rem]:shrink-0')}
            {field('scene', 'Cena', 'Baile da Escola', 80, 'min-[44rem]:flex-1')}
          </div>
          <div className="mt-2">
            <GmDatePicker
              value={draft.date}
              onPick={(iso, weekday) => void saveDate(iso, weekday)}
              onClear={() => void saveDate(null)}
            />
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="m-0 mt-2 text-xs font-medium text-[#B8282E]">
          {error}
        </p>
      )}
    </section>
  )
}
