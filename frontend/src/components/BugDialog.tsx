import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { api, ApiError } from '../lib/api'
import { MenuDialog } from '../features/sheet/components/MenuDialog'

const BTN_LIGHT =
  'min-h-[44px] grow basis-[8rem] px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer'
const BTN_GOLD =
  'min-h-[44px] grow basis-[8rem] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer'

/** Relato de bug: texto livre; a tela em que o botão foi usado vai junto. */
export function BugDialog({ onClose }: { onClose: () => void }) {
  const { pathname } = useLocation()
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const canSend = text.trim().length >= 5 && !busy

  const submit = async () => {
    if (!canSend) return
    setBusy(true)
    setError(null)
    try {
      await api.bugs.send(text.trim(), pathname.slice(0, 300))
      setSent(true)
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'too_many_attempts'
          ? 'Muitos relatos em pouco tempo. Tente de novo mais tarde.'
          : err instanceof ApiError
            ? err.message
            : 'Não foi possível enviar. Tente de novo.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <MenuDialog
      kicker="Algo deu errado?"
      title="Relatar um bug"
      testId="bug-dialog"
      widthClass="max-w-lg"
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <div className="flex flex-wrap justify-end gap-2.5">
          {sent ? (
            <button type="button" onClick={onClose} className={BTN_GOLD}>
              Fechar
            </button>
          ) : (
            <>
              <button type="button" data-testid="bug-cancel" disabled={busy} onClick={onClose} className={BTN_LIGHT}>
                Cancelar
              </button>
              <button
                type="button"
                data-testid="bug-submit"
                disabled={!canSend}
                onClick={() => void submit()}
                className={BTN_GOLD}
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{busy ? 'Enviando...' : 'Enviar'}</span>
              </button>
            </>
          )}
        </div>
      }
    >
      <div className="p-4 flex flex-col gap-3">
        {sent ? (
          <p data-testid="bug-sent" role="status" className="m-0 text-[15px] font-semibold text-[#17111F]">
            Recebido. Obrigado por avisar!
          </p>
        ) : (
          <>
            <label htmlFor="bug-text" className="block text-sm font-bold text-[#4A3B5C]">
              O que você fez, o que esperava e o que aconteceu?
            </label>
            <textarea
              id="bug-text"
              data-testid="bug-text"
              data-autofocus
              rows={7}
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full resize-y rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-2 text-[15px] text-[#17111F] focus-visible:outline-2 focus-visible:outline-[#6B3FA0]"
            />
            {error && (
              <p data-testid="bug-error" role="alert" className="m-0 text-sm font-semibold text-[#B8282E]">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </MenuDialog>
  )
}
