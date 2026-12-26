import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Bug, Check, Loader2, RotateCcw, Trash2 } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { screenName } from '../../lib/screens'
import type { BugReportOut } from '../../types/api'
import { MenuDialog } from '../sheet/components/MenuDialog'

// Botões do cartão de relato: largura do próprio texto, numa linha só (o BTN_LIGHT tem base fixa de 8rem e quebrava o rótulo).
const BTN_ROW =
  'min-h-[44px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap px-3.5 py-2 rounded-lg border-2 disabled:opacity-60 text-[15px] font-bold cursor-pointer [&>svg]:shrink-0'
const BTN_LIGHT =
  'min-h-[44px] grow basis-[8rem] px-3 py-2 rounded-lg border-2 border-line bg-card hover:bg-well disabled:opacity-60 text-[15px] font-bold text-ink cursor-pointer'
const BTN_GOLD =
  'min-h-[44px] grow basis-[8rem] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 text-[15px] font-bold text-ink cursor-pointer'

function formatDateTime(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Relatos de bug enviados pelos usuários (mais novos primeiro). */
export function BugReportsPanel({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [items, setItems] = useState<BugReportOut[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [delTarget, setDelTarget] = useState<BugReportOut | null>(null)

  const fail = useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized()
        return
      }
      setError(err instanceof ApiError ? err.message : fallback)
    },
    [onUnauthorized],
  )

  useEffect(() => {
    let cancelled = false
    api.admin
      .listBugReports()
      .then((list) => {
        if (!cancelled) setItems(list)
      })
      .catch((err: unknown) => {
        if (!cancelled) fail(err, 'Não foi possível carregar os relatos.')
      })
    return () => {
      cancelled = true
    }
  }, [fail])

  const toggle = async (r: BugReportOut) => {
    setBusyId(r.id)
    setError(null)
    try {
      const updated = await api.admin.setBugResolved(r.id, r.resolved_at === null)
      setItems((cur) => cur?.map((x) => (x.id === updated.id ? updated : x)) ?? cur)
    } catch (err) {
      fail(err, 'Não foi possível atualizar o relato.')
    } finally {
      setBusyId(null)
    }
  }

  const confirmDelete = async () => {
    if (!delTarget) return
    setBusyId(delTarget.id)
    setError(null)
    try {
      await api.admin.deleteBugReport(delTarget.id)
      setItems((cur) => cur?.filter((x) => x.id !== delTarget.id) ?? cur)
      setDelTarget(null)
    } catch (err) {
      fail(err, 'Não foi possível apagar o relato.')
      setDelTarget(null)
    } finally {
      setBusyId(null)
    }
  }

  const open = items?.filter((r) => r.resolved_at === null).length ?? 0

  return (
    <section data-testid="admin-bugs" className="mt-10 kob-rise-in">
      <h2 className="font-display text-3xl uppercase tracking-wide text-[#FFFDF7] leading-none mb-4 flex items-center gap-2">
        <Bug className="w-6 h-6 text-[#F2C230]" aria-hidden="true" />
        Bugs relatados
        <span data-testid="admin-bugs-open" className="text-base font-bold text-[#C7AFE8]">
          ({open} {open === 1 ? 'aberto' : 'abertos'})
        </span>
      </h2>

      {error && (
        <div
          data-testid="admin-bugs-error"
          role="alert"
          className="mb-3 flex items-start gap-2.5 rounded-lg border-2 border-[#B8282E] bg-blush px-3.5 py-2.5 text-[15px] font-medium text-cherry-ink"
        >
          <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {items === null ? (
        !error && <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
      ) : items.length === 0 ? (
        <p data-testid="admin-bugs-empty" className="m-0 text-[15px] text-[#C7AFE8]">
          Nenhum bug relatado.
        </p>
      ) : (
        <ul className="list-none m-0 p-0 flex flex-col gap-3">
          {items.map((r) => {
            const resolved = r.resolved_at !== null
            const screen = screenName(r.screen)
            return (
              <li
                key={r.id}
                data-testid="admin-bug"
                data-bug-id={r.id}
                data-resolved={resolved ? 'true' : 'false'}
                className={`kob-paper-sheet rounded-xl p-4 text-ink min-w-0 ${resolved ? 'opacity-70' : ''}`}
              >
                <p className="m-0 text-sm font-bold text-muted break-words">
                  {r.username} · {formatDateTime(r.created_at)} ·{' '}
                  {[screen, r.page].filter(Boolean).join(' · ') || 'sem tela'}
                  {resolved ? ' · resolvido' : ''}
                </p>
                <p className="mt-2 mb-0 text-[15px] whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                  {r.message}
                </p>
                <p className="mt-2 mb-0 text-[11px] text-fainter break-words">{r.user_agent}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="admin-bug-resolve"
                    disabled={busyId === r.id}
                    onClick={() => void toggle(r)}
                    className={`${BTN_ROW} ${resolved ? 'border-line bg-card hover:bg-well text-ink' : 'border-[#2E9E5B] bg-sprout hover:bg-sprout-deep text-leaf'}`}
                  >
                    {resolved ? (
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Check className="w-4 h-4" aria-hidden="true" />
                    )}
                    {resolved ? (
                      <span>Reabrir</span>
                    ) : (
                      <>
                        <span className="max-sm:hidden">Marcar como resolvido</span>
                        <span className="sm:hidden">Resolvido</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="admin-bug-delete"
                    disabled={busyId === r.id}
                    onClick={() => setDelTarget(r)}
                    className={`${BTN_ROW} border-[#D9434A] bg-blush hover:bg-blush-deep text-cherry-deep`}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Apagar</span>
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {delTarget && (
        <MenuDialog
          kicker={delTarget.username}
          title="Apagar relato"
          testId="admin-bug-delete-dialog"
          widthClass="max-w-md"
          onClose={() => setDelTarget(null)}
          footer={
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                data-testid="admin-bug-delete-cancel"
                onClick={() => setDelTarget(null)}
                className={BTN_LIGHT}
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="admin-bug-delete-confirm"
                disabled={busyId === delTarget.id}
                onClick={() => void confirmDelete()}
                className={BTN_GOLD}
              >
                Apagar
              </button>
            </div>
          }
        >
          <p className="p-4 m-0 text-[15px] text-ink">Apagar este relato de vez? Não dá para desfazer.</p>
        </MenuDialog>
      )}
    </section>
  )
}
