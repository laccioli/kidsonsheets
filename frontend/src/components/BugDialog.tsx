import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ChevronDown, Loader2 } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { api, ApiError } from '../lib/api'
import { SCREENS, screenOf, type ScreenId } from '../lib/screens'
import { MenuDialog } from '../features/sheet/components/MenuDialog'

const BTN_LIGHT =
  'min-h-[44px] grow basis-[8rem] px-3 py-2 rounded-lg border-2 border-line bg-card hover:bg-well disabled:opacity-60 text-[15px] font-bold text-ink cursor-pointer'
const BTN_GOLD =
  'min-h-[44px] grow basis-[8rem] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 text-[15px] font-bold text-ink cursor-pointer'

/** Relato de bug: a tela que deu problema e texto livre; o caminho em que o botão foi usado vai junto. */
export function BugDialog({ onClose }: { onClose: () => void }) {
  const { pathname } = useLocation()
  const { user } = useAuth()
  const [screen, setScreen] = useState<ScreenId>(() => screenOf(pathname))
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  const screens = SCREENS.filter((s) => s.id !== 'admin' || user?.is_admin || screenOf(pathname) === 'admin')
  const canSend = text.trim().length >= 5 && !busy

  const submit = async () => {
    if (!canSend) return
    setBusy(true)
    setError(null)
    try {
      await api.bugs.send(text.trim(), pathname.slice(0, 300), screen)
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
          <p data-testid="bug-sent" role="status" className="m-0 text-[15px] font-semibold text-ink">
            Recebido. Obrigado por avisar!
          </p>
        ) : (
          <>
            <label htmlFor="bug-screen" className="block text-sm font-bold text-muted">
              Em qual tela aconteceu?
            </label>
            <div className="relative">
              <select
                id="bug-screen"
                data-testid="bug-screen"
                value={screen}
                onChange={(e) => setScreen(e.target.value as ScreenId)}
                className="w-full min-h-[44px] appearance-none rounded-lg border-2 border-line bg-card pl-3 pr-10 text-[15px] text-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-grape"
              >
                {screens.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink"
                aria-hidden="true"
              />
            </div>
            <label htmlFor="bug-text" className="block text-sm font-bold text-muted">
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
              className="w-full resize-y rounded-lg border-2 border-line bg-card px-3 py-2 text-[15px] text-ink focus-visible:outline-2 focus-visible:outline-grape"
            />
            {error && (
              <p data-testid="bug-error" role="alert" className="m-0 text-sm font-semibold text-cherry">
                {error}
              </p>
            )}
          </>
        )}
      </div>
    </MenuDialog>
  )
}
