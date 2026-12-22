import { useEffect, useRef, useState } from 'react'
import { Lock } from 'lucide-react'
import { api } from '../../lib/api'
import { GmExpandButton } from './GmExpandButton'
import { GmSceneTitle } from './GmSceneTitle'

interface GmSecretNotesProps {
  campaignId: number
  archived: boolean
  initial: string
  onAuthError: (err: unknown) => boolean
  expanded: boolean
  onToggleExpand: () => void
}

const MAX_NOTES = 20000
const SAVE_DELAY_MS = 800

type Status = 'idle' | 'saving' | 'saved' | 'error'

/** Bloco de texto puro, salvo sozinho no banco da mesa. */
const SCROLL = 'min-[70rem]:flex-1 min-[70rem]:min-h-0 min-[70rem]:overflow-y-auto max-[70rem]:min-[44rem]:max-h-80 max-[70rem]:min-[44rem]:overflow-y-auto pr-2 pb-1 pt-2'

export function GmSecretNotes({ campaignId, archived, initial, onAuthError, expanded, onToggleExpand }: GmSecretNotesProps) {
  const [text, setText] = useState(initial)
  const [status, setStatus] = useState<Status>('idle')
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const textRef = useRef(initial)
  const savedRef = useRef(initial)
  const seqRef = useRef(0)
  const timerRef = useRef<number | null>(null)

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const save = async () => {
    clearTimer()
    const value = textRef.current
    if (value === savedRef.current) return
    const seq = ++seqRef.current
    setStatus('saving')
    try {
      await api.campaigns.updateAtmosphere(campaignId, { notes: value })
      // Só a última gravação muda o estado: resposta atrasada é ignorada.
      if (seq !== seqRef.current) return
      savedRef.current = value
      const now = new Date()
      setSavedAt(`${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`)
      setStatus(textRef.current === value ? 'saved' : 'saving')
    } catch (err) {
      if (seq !== seqRef.current) return
      if (onAuthError(err)) return
      setStatus('error')
    }
  }

  const change = (value: string) => {
    textRef.current = value
    setText(value)
    setStatus('saving')
    clearTimer()
    timerRef.current = window.setTimeout(() => void save(), SAVE_DELAY_MS)
  }

  // Ao sair da tela com texto ainda não gravado, grava em vez de descartar.
  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      if (textRef.current !== savedRef.current) void save()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const statusText =
    status === 'saving'
      ? 'Salvando...'
      : status === 'error'
        ? 'Não salvou.'
        : savedAt
          ? `Salvo às ${savedAt}`
          : 'Salvo'
  const dot = status === 'saving' ? 'bg-[#F2C230]' : status === 'error' ? 'bg-[#B8282E]' : 'bg-[#2F9E91]'

  return (
    <section
      data-testid="gm-secret-notes"
      aria-labelledby="gm-notes-h"
      className="kob-paper-sheet rounded-xl p-4 text-[#17111F] min-w-0 min-[70rem]:h-full min-[70rem]:flex min-[70rem]:flex-col min-[70rem]:min-h-0"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <GmSceneTitle id="gm-notes-h" icon={<Lock className="w-4 h-4" aria-hidden="true" />} seal="text-[#17111F]">
          Notas secretas
        </GmSceneTitle>
        {!archived && (
          <span
            data-testid="gm-notes-status"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
              status === 'error' ? 'text-[#B8282E]' : 'text-[#5E4E70]'
            }`}
          >
            <span className={`h-2 w-2 shrink-0 rounded-full ${dot}`} aria-hidden="true" />
            {statusText}
            {status === 'error' && (
              <button
                type="button"
                onClick={() => void save()}
                className="ml-2 min-h-[28px] max-[70rem]:min-h-[44px] px-2.5 rounded-full border-2 border-[#17111F] bg-[#F2C230] text-xs font-bold text-[#17111F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
              >
                Tentar de novo
              </button>
            )}
          </span>
        )}
        <GmExpandButton label="Notas secretas" expanded={expanded} onToggle={onToggleExpand} className="ml-auto min-[70rem]:-my-2 max-[70rem]:hidden" />
      </div>
      {archived ? (
        <p className={`m-0 mt-2 text-[15px] leading-snug whitespace-pre-wrap break-words ${SCROLL}`}>{text}</p>
      ) : (
        <textarea
          data-testid="gm-notes-text"
          maxLength={MAX_NOTES}
          value={text}
          onChange={(e) => change(e.target.value)}
          onBlur={() => void save()}
          aria-label="Notas secretas"
          placeholder="Consequências, segredos, o que os jogadores não sabem..."
          className="kob-ink-field mt-2 w-full min-h-[14rem] min-[70rem]:flex-1 min-[70rem]:min-h-0 min-[70rem]:resize-none resize-y px-1.5 py-1 text-[15px] max-[70rem]:text-[16px] leading-snug text-[#17111F]"
        />
      )}
    </section>
  )
}
