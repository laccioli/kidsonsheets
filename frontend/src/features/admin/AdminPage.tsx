import { useCallback, useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { AlertCircle, Copy, KeyRound, Loader2, Trash2 } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import type { AdminUserOut } from '../../types/api'
import { AppNav } from '../../components/AppNav'
import { usePageTitle } from '../../lib/title'
import { useAuth } from '../auth/AuthContext'
import { AccessPanel } from './AccessPanel'
import { BugReportsPanel } from './BugReportsPanel'
import { MenuDialog } from '../sheet/components/MenuDialog'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'

const BTN_LIGHT =
  'min-h-[44px] grow basis-[8rem] px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer'
const BTN_GOLD =
  'min-h-[44px] grow basis-[8rem] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer'

function formatDate(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR')
}

function resetErrorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'user_not_found') return 'Esta conta não existe mais.'
    if (err.code === 'cannot_reset_self') return 'Para trocar a sua senha, use a tela de troca de senha.'
    return err.message || 'Não foi possível redefinir a senha.'
  }
  return 'Falha de conexão. Tente de novo.'
}

export function AdminPage() {
  const { user, clearSession } = useAuth()
  const navigate = useNavigate()
  usePageTitle('Admin')

  const [users, setUsers] = useState<AdminUserOut[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [delTarget, setDelTarget] = useState<AdminUserOut | null>(null)
  const [delInput, setDelInput] = useState('')
  const [delBusy, setDelBusy] = useState(false)
  const [delError, setDelError] = useState<string | null>(null)

  const [target, setTarget] = useState<AdminUserOut | null>(null)
  const [busy, setBusy] = useState(false)
  const [resetError, setResetError] = useState<string | null>(null)
  const [temporary, setTemporary] = useState<string | null>(null)
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null)

  const isAdmin = Boolean(user?.is_admin)

  const load = useCallback(async () => {
    try {
      setUsers(await api.admin.listUsers())
      setError(null)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
        return
      }
      setError(err instanceof ApiError ? err.message : 'Não foi possível carregar as contas.')
    } finally {
      setLoading(false)
    }
  }, [clearSession, navigate])

  useEffect(() => {
    if (!isAdmin) return
    const timer = window.setTimeout(() => void load(), 0)
    return () => window.clearTimeout(timer)
  }, [isAdmin, load])

  if (!isAdmin) return <Navigate to="/" replace />

  const openReset = (u: AdminUserOut) => {
    setTarget(u)
    setTemporary(null)
    setResetError(null)
    setCopied(null)
  }

  const openDelete = (u: AdminUserOut) => {
    setDelTarget(u)
    setDelInput('')
    setDelError(null)
  }

  const closeDelete = () => {
    if (delBusy) return
    setDelTarget(null)
  }

  const confirmDelete = async () => {
    if (!delTarget || delBusy) return
    if (delInput.trim().toLowerCase() !== delTarget.username.toLowerCase()) return
    setDelBusy(true)
    setDelError(null)
    try {
      await api.admin.deleteUser(delTarget.id)
      setUsers((list) => list.filter((x) => x.id !== delTarget.id))
      setDelTarget(null)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
        return
      }
      setDelError(
        err instanceof ApiError && err.code === 'user_not_found'
          ? 'Esta conta não existe mais.'
          : err instanceof ApiError
            ? err.message
            : 'Falha de conexão. Tente de novo.',
      )
    } finally {
      setDelBusy(false)
    }
  }

  const closeDialog = () => {
    if (busy) return
    const hadPassword = temporary !== null
    setTarget(null)
    setTemporary(null)
    setCopied(null)
    if (hadPassword) void load()
  }

  const confirmReset = async () => {
    if (!target || busy) return
    setBusy(true)
    setResetError(null)
    try {
      const res = await api.admin.resetPassword(target.id)
      setTemporary(res.temporary_password)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
        return
      }
      setResetError(resetErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    if (!temporary) return
    try {
      if (!navigator.clipboard) throw new Error('sem área de transferência')
      await navigator.clipboard.writeText(temporary)
      setCopied('ok')
    } catch {
      setCopied('fail')
    }
  }

  return (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col">
      <SuburbanNightBackdrop variant="list" />
      <AppNav active="admin" />

      <main data-testid="admin-page" className="relative z-10 flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8">
        <h1 className="font-display text-5xl sm:text-6xl uppercase tracking-wide text-[#FFFDF7] kob-title-shadow kob-title-in leading-none mb-8">
          Contas
        </h1>

        <AccessPanel
          onUnauthorized={() => {
            clearSession()
            navigate('/login', { replace: true })
          }}
        />

        {error && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-lg border-2 border-[#B8282E] bg-[#FDECEB] px-3.5 py-2.5 text-[15px] font-medium text-[#7A181D]"
          >
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
            <span>Carregando contas...</span>
          </div>
        ) : (
          <ul className="list-none m-0 p-0 flex flex-col gap-3 kob-rise-in">
            {users.map((u) => (
              <li
                key={u.id}
                data-testid="admin-user"
                data-user-id={u.id}
                className="kob-paper-sheet rounded-xl px-4 py-3 text-[#17111F] flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-2xl uppercase tracking-wide break-all">{u.username}</span>
                    {u.is_admin && (
                      <span
                        data-testid="admin-user-badge"
                        className="rounded-full border-2 border-[#17111F] bg-[#F2C230] px-2 text-xs font-bold uppercase"
                      >
                        Admin
                      </span>
                    )}
                    {u.must_change_password && (
                      <span
                        data-testid="admin-user-pending"
                        className="rounded-full border-2 border-[#B8282E] bg-[#FDECEB] px-2 text-xs font-bold text-[#7A181D]"
                      >
                        troca de senha pendente
                      </span>
                    )}
                  </div>
                  <p className="m-0 mt-0.5 text-sm font-semibold text-[#4A3B5C]">
                    Criada em {formatDate(u.created_at)} · {u.sheet_count}{' '}
                    {u.sheet_count === 1 ? 'ficha' : 'fichas'}
                  </p>
                </div>
                {u.id !== user?.id && (
                  <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    data-testid="admin-reset"
                    onClick={() => openReset(u)}
                    className="min-h-[44px] inline-flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] text-[15px] font-bold text-[#17111F] cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" aria-hidden="true" />
                    <span>Redefinir senha</span>
                  </button>
                  <button
                    type="button"
                    data-testid="admin-delete"
                    onClick={() => openDelete(u)}
                    className="min-h-[44px] inline-flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-[#B8282E] bg-[#FDECEB] hover:bg-[#F8D6D4] text-[15px] font-bold text-[#7A181D] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>Excluir</span>
                  </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        <BugReportsPanel
          onUnauthorized={() => {
            clearSession()
            navigate('/login', { replace: true })
          }}
        />
      </main>

      {target && (
        <MenuDialog
          kicker={target.username}
          title="Redefinir senha"
          testId="admin-reset-dialog"
          widthClass="max-w-lg"
          onClose={closeDialog}
          footer={
            temporary ? (
              <div className="flex flex-wrap justify-end gap-2.5">
                <button type="button" onClick={closeDialog} className={BTN_GOLD}>
                  Fechar
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap justify-end gap-2.5">
                <button
                  type="button"
                  data-testid="admin-reset-cancel"
                  disabled={busy}
                  onClick={closeDialog}
                  className={BTN_LIGHT}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  data-testid="admin-reset-confirm"
                  disabled={busy}
                  onClick={() => void confirmReset()}
                  className={BTN_GOLD}
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>{busy ? 'Redefinindo...' : 'Redefinir'}</span>
                </button>
              </div>
            )
          }
        >
          <div className="p-4 flex flex-col gap-4">
            {temporary ? (
              <>
                <p
                  data-testid="admin-reset-password"
                  className="m-0 select-all break-all rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-3 text-center font-mono text-2xl font-bold tracking-wider text-[#17111F]"
                >
                  {temporary}
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    data-testid="admin-reset-copy"
                    onClick={() => void copy()}
                    className="min-h-[44px] inline-flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] text-[15px] font-bold text-[#17111F] cursor-pointer"
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Copiar</span>
                  </button>
                  {copied === 'ok' && <span className="text-sm font-semibold text-[#2E6B3A]">Copiada.</span>}
                  {copied === 'fail' && (
                    <span className="text-sm font-semibold text-[#B8282E]">
                      Não foi possível copiar. Selecione o texto e copie.
                    </span>
                  )}
                </div>
                <p className="m-0 text-sm font-semibold text-[#5E4E70]">
                  Mande para {target.username}. Ela só serve para o próximo login: o site vai pedir uma senha
                  nova. Depois de fechar, esta senha não aparece de novo.
                </p>
              </>
            ) : (
              <p className="m-0 text-[15px] text-[#17111F]">
                Redefinir a senha de <strong>{target.username}</strong>? A senha atual deixa de valer e a conta
                sai de todos os aparelhos.
              </p>
            )}
            {resetError && (
              <p
                data-testid="admin-reset-error"
                role="alert"
                className="m-0 text-sm font-semibold text-[#B8282E]"
              >
                {resetError}
              </p>
            )}
          </div>
        </MenuDialog>
      )}

      {delTarget && (
        <MenuDialog
          kicker={delTarget.username}
          title="Excluir conta"
          testId="admin-delete-dialog"
          widthClass="max-w-lg"
          onClose={closeDelete}
          footer={
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                data-testid="admin-delete-cancel"
                disabled={delBusy}
                onClick={closeDelete}
                className={BTN_LIGHT}
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="admin-delete-confirm"
                disabled={
                  delBusy || delInput.trim().toLowerCase() !== delTarget.username.toLowerCase()
                }
                onClick={() => void confirmDelete()}
                className="min-h-[44px] grow basis-[8rem] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#B8282E] hover:bg-[#9E2025] disabled:opacity-50 text-[15px] font-bold text-[#FFFDF7] cursor-pointer disabled:cursor-not-allowed"
              >
                {delBusy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{delBusy ? 'Excluindo...' : 'Excluir conta'}</span>
              </button>
            </div>
          }
        >
          <div className="p-4 flex flex-col gap-4">
            <p className="m-0 text-[15px] text-[#17111F]">
              Vai apagar a conta <strong>{delTarget.username}</strong> e{' '}
              {delTarget.sheet_count === 1 ? 'a ficha dela' : `as ${delTarget.sheet_count} fichas dela`}
              {delTarget.campaign_count > 0 &&
                `, além de ${delTarget.campaign_count === 1 ? 'a mesa que ela mestra' : `as ${delTarget.campaign_count} mesas que ela mestra`}`}
              .
            </p>
            {delTarget.campaign_count > 0 && (
              <p className="m-0 text-sm font-semibold text-[#5E4E70]">
                As fichas dos outros jogadores dessas mesas não são apagadas, só saem da mesa.
              </p>
            )}
            <p className="m-0 text-sm font-bold text-[#7A181D]">Não dá para desfazer.</p>
            <div>
              <label htmlFor="admin-delete-input" className="block text-sm font-bold text-[#4A3B5C] mb-1">
                Digite <strong>{delTarget.username}</strong> para confirmar
              </label>
              <input
                id="admin-delete-input"
                data-testid="admin-delete-input"
                data-autofocus
                type="text"
                autoComplete="off"
                value={delInput}
                onChange={(e) => setDelInput(e.target.value)}
                className="w-full min-h-[46px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-2 text-base text-[#17111F] focus-visible:outline-2 focus-visible:outline-[#6B3FA0]"
              />
            </div>
            {delError && (
              <p
                data-testid="admin-delete-error"
                role="alert"
                className="m-0 text-sm font-semibold text-[#B8282E]"
              >
                {delError}
              </p>
            )}
          </div>
        </MenuDialog>
      )}
    </div>
  )
}
