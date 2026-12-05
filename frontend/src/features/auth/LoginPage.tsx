import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react'
import { ApiError } from '../../lib/api'
import { PolyhedralDie } from '../sheet/dice/PolyhedralDie'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'
import { useAuth } from './AuthContext'

type AuthMode = 'login' | 'register'

const USERNAME_RE = /^[A-Za-z0-9_.-]+$/

function mapAuthError(err: unknown, mode: AuthMode): string {
  if (err instanceof ApiError) {
    switch (err.code) {
      case 'invalid_credentials':
        return err.message || 'Usuário ou senha incorretos.'
      case 'username_taken':
        return err.message || 'Este nome de usuário já está em uso.'
      case 'registration_disabled':
        return err.message || 'O cadastro de novas contas está desativado no momento.'
      case 'too_many_attempts':
        return err.message || 'Muitas tentativas seguidas. Aguarde alguns minutos e tente novamente.'
      case 'validation_error':
        return err.message || 'Verifique o usuário e a senha informados.'
      default:
        return err.message || 'Não foi possível concluir a operação.'
    }
  }
  return mode === 'login'
    ? 'Falha de conexão ao tentar entrar.'
    : 'Falha de conexão ao tentar criar a conta.'
}

export function LoginPage() {
  const { user, loading, login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [mode, setMode] = useState<AuthMode>('login')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!loading && user) {
    const from = (location.state as { from?: string } | null)?.from || '/'
    return <Navigate to={from} replace />
  }

  const handleToggleMode = () => {
    setMode((prev) => (prev === 'login' ? 'register' : 'login'))
    setError(null)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const trimmedUser = username.trim()
    if (trimmedUser.length < 3 || trimmedUser.length > 32 || !USERNAME_RE.test(trimmedUser)) {
      setError('O usuário deve ter entre 3 e 32 caracteres (letras, números, ".", "_" ou "-").')
      return
    }
    if (password.length < 8 || password.length > 128) {
      setError('A senha deve ter entre 8 e 128 caracteres.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'login') {
        await login({ username: trimmedUser, password })
      } else {
        await register({ username: trimmedUser, password })
      }
      const from = (location.state as { from?: string } | null)?.from || '/'
      navigate(from, { replace: true })
    } catch (err) {
      setError(mapAuthError(err, mode))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-screen bg-[#1B0F2E] text-[#F3EADB] flex flex-col justify-center items-center px-4 py-8 overflow-hidden">
      <SuburbanNightBackdrop variant="cover" />

      <div className="relative z-10 w-full max-w-md">
        {/* Cabeçalho estilo capa da 2ª Edição */}
        <div className="mb-7 text-center relative kob-rise-in">
          <div className="inline-flex items-center justify-center mb-2">
            <PolyhedralDie die="d20" className="w-16 h-16 -rotate-6" />
          </div>
          <h1 className="font-display text-6xl sm:text-7xl uppercase tracking-wide text-[#FFFDF7] kob-title-shadow leading-[0.9]">
            KoB Sheets
          </h1>
          <div className="mt-1 flex items-center justify-center gap-2">
            <span className="font-brush text-2xl sm:text-3xl text-[#FF8EC4] -rotate-3 inline-block drop-shadow-[1px_2px_0_#11081F]">
              Kids on Bikes · 2ª Edição
            </span>
          </div>
          <p className="mt-2 text-[15px] text-[#E4D6F8] font-medium">
            Aventuras estranhas em cidades pequenas
          </p>
        </div>

        {/* Cartão de papel creme colado com fita sobre a noite */}
        <div className="relative kob-paper-sheet rounded-xl p-6 sm:p-7 kob-rise-in" style={{ animationDelay: '120ms' }}>
          <div
            className="kob-tape absolute -top-3 left-1/2 -translate-x-1/2 w-28 h-6 -rotate-1 rounded-[2px]"
            aria-hidden="true"
          />

          <div className="flex items-baseline justify-between gap-3 mb-5">
            <h2 className="font-display text-3xl uppercase tracking-wide text-[#17111F]">
              {mode === 'login' ? 'Entrar na mesa' : 'Criar conta'}
            </h2>
            {mode === 'register' && (
              <span className="font-brush text-lg text-[#B51766] -rotate-2">Novo jogador</span>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-lg border-2 border-[#B8282E] bg-[#FDECEB] px-3.5 py-2.5 text-[15px] font-medium text-[#7A181D]"
            >
              <AlertCircle className="w-5 h-5 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-username"
                className="block text-xs font-bold uppercase tracking-wider text-[#4A3B5C] mb-1"
              >
                Nome de usuário
              </label>
              <input
                id="login-username"
                data-testid="login-username"
                type="text"
                autoComplete="username"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="ex: michael.wheeler"
                className="w-full min-h-[46px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3.5 py-2 text-base font-medium text-[#17111F] placeholder:text-[#7D6E8F] focus:outline-none focus:border-[#6B3FA0] focus:ring-3 focus:ring-[#F2C230]/55"
              />
              {mode === 'register' && (
                <p className="mt-1 text-xs text-[#4A3B5C]">
                  3 a 32 caracteres: letras, números, ponto, hífen ou underline.
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-bold uppercase tracking-wider text-[#4A3B5C] mb-1"
              >
                Senha secreta
              </label>
              <input
                id="login-password"
                data-testid="login-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo de 8 caracteres"
                className="w-full min-h-[46px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3.5 py-2 text-base font-medium text-[#17111F] placeholder:text-[#7D6E8F] focus:outline-none focus:border-[#6B3FA0] focus:ring-3 focus:ring-[#F2C230]/55"
              />
            </div>

            <button
              type="submit"
              data-testid="login-submit"
              disabled={submitting || loading}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 text-[#17111F] font-display text-xl uppercase tracking-wider px-4 py-2 shadow-[3px_3px_0_#17111F] active:translate-x-[1px] active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B]"
            >
              {submitting ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              )}
              <span>
                {submitting
                  ? 'Aguarde...'
                  : mode === 'login'
                    ? 'Acender lanterna e entrar'
                    : 'Criar conta e entrar'}
              </span>
            </button>
          </form>

          <div className="mt-5 pt-4 border-t-2 border-dashed border-[#C7B9A1] flex items-center justify-between gap-2 text-[15px]">
            <span className="text-[#4A3B5C] font-medium">
              {mode === 'login' ? 'Primeira vez na cidade?' : 'Já tem uma conta?'}
            </span>
            <button
              type="button"
              data-testid="auth-toggle"
              onClick={handleToggleMode}
              className="min-h-[44px] px-2 font-bold text-[#6B3FA0] hover:text-[#482475] underline decoration-2 underline-offset-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] rounded"
            >
              {mode === 'login' ? 'Criar conta' : 'Já tenho conta'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
