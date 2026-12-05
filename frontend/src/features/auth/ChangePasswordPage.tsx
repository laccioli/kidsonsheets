import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { AlertCircle, Loader2 } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { AppNav } from '../../components/AppNav'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'
import { usePageTitle } from '../../lib/title'
import { useAuth } from './AuthContext'

const INPUT_CLASS =
  'w-full min-h-[46px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3.5 py-2 text-base font-medium text-[#17111F] focus:outline-none focus:border-[#6B3FA0] focus:ring-3 focus:ring-[#F2C230]/55'
const LABEL_CLASS = 'block text-xs font-bold uppercase tracking-wider text-[#4A3B5C] mb-1'

function mapError(err: unknown): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'wrong_current_password':
        return 'A senha atual está incorreta.'
      case 'same_password':
        return 'A senha nova precisa ser diferente da atual.'
      case 'too_many_attempts':
        return 'Muitas tentativas. Espere alguns minutos.'
      default:
        return err.message || 'Não foi possível trocar a senha.'
    }
  }
  return 'Falha de conexão. Tente de novo.'
}

export function ChangePasswordPage() {
  const { user, updateUser } = useAuth()
  const navigate = useNavigate()
  usePageTitle('Trocar senha')
  const forced = Boolean(user?.must_change_password)

  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (user?.is_admin) return <Navigate to="/admin" replace />

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError(null)
    if (next.length < 8 || next.length > 128) {
      setError('A senha nova deve ter entre 8 e 128 caracteres.')
      return
    }
    if (next !== confirm) {
      setError('As senhas não conferem.')
      return
    }
    setSubmitting(true)
    try {
      const updated = await api.auth.changePassword({ current_password: current, new_password: next })
      updateUser(updated)
      navigate('/', { replace: true })
    } catch (err) {
      setError(mapError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col">
      <SuburbanNightBackdrop variant="list" />
      <AppNav active="password" />

      <main
        data-testid="password-page"
        className="relative z-10 flex-1 w-full max-w-md mx-auto px-4 sm:px-6 py-8 flex flex-col justify-center"
      >
        <div className="relative kob-paper-sheet rounded-xl p-6 sm:p-7 kob-rise-in">
          <h1 className="font-display uppercase tracking-wide text-[#17111F] leading-none text-4xl mb-5">
            Trocar senha
          </h1>

          {forced && (
            <p
              data-testid="password-forced-notice"
              className="mb-4 rounded-lg border-2 border-[#17111F] bg-[#F2C230]/40 px-3.5 py-2.5 text-[15px] font-semibold text-[#17111F]"
            >
              Sua senha foi redefinida. Escolha uma nova para continuar.
            </p>
          )}

          {error && (
            <div
              data-testid="password-error"
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border-2 border-[#B8282E] bg-[#FDECEB] px-3.5 py-2.5 text-[15px] font-medium text-[#7A181D]"
            >
              <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="password-current" className={LABEL_CLASS}>
                {forced ? 'Senha provisória' : 'Senha atual'}
              </label>
              <input
                id="password-current"
                data-testid="password-current"
                type="password"
                autoComplete="current-password"
                required
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="password-new" className={LABEL_CLASS}>
                Senha nova
              </label>
              <input
                id="password-new"
                data-testid="password-new"
                type="password"
                autoComplete="new-password"
                required
                value={next}
                onChange={(e) => setNext(e.target.value)}
                placeholder="Mínimo de 8 caracteres"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="password-confirm" className={LABEL_CLASS}>
                Repita a senha nova
              </label>
              <input
                id="password-confirm"
                data-testid="password-confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
            <button
              type="submit"
              data-testid="password-submit"
              disabled={submitting}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 text-[#17111F] font-display text-xl uppercase tracking-wider px-4 py-2 shadow-[3px_3px_0_#17111F] active:translate-x-[1px] active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B]"
            >
              {submitting && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
              <span>{submitting ? 'Salvando...' : 'Salvar senha'}</span>
            </button>
          </form>
        </div>
      </main>
    </div>
  )
}
