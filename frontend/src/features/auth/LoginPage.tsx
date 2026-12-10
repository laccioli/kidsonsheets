import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, ArrowRight, Info, Loader2 } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import type { UserOut } from '../../types/api'
import { KidsOnSheetsLogo } from '../../components/KidsOnSheetsLogo'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'
import { usePageTitle } from '../../lib/title'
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
      case 'invite_required':
        return 'Informe o código de convite.'
      case 'invalid_invite_code':
        return 'Código de convite inválido.'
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
  usePageTitle()
  const { user, loading, login, register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const [searchParams] = useSearchParams()
  const conviteParam = searchParams.get('convite') ?? ''
  const [mode, setMode] = useState<AuthMode>(conviteParam ? 'register' : 'login')
  const [inviteCode, setInviteCode] = useState(conviteParam)
  const [inviteRequired, setInviteRequired] = useState<boolean | null>(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (mode !== 'register') return
    let cancelled = false
    api.auth
      .registration()
      .then((info) => {
        if (!cancelled) setInviteRequired(info.invite_required)
      })
      .catch(() => {
        if (!cancelled) setInviteRequired(null)
      })
    return () => {
      cancelled = true
    }
  }, [mode])

  const showInvite = mode === 'register' && inviteRequired !== false

  if (!loading && user) {
    const from = (location.state as { from?: string } | null)?.from || (user.is_admin ? '/admin' : '/')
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

    if (showInvite && !inviteCode.trim()) {
      setError('Informe o código de convite.')
      return
    }

    setSubmitting(true)
    try {
      let logged: UserOut
      if (mode === 'login') {
        logged = await login({ username: trimmedUser, password })
      } else {
        logged = await register({
          username: trimmedUser,
          password,
          ...(showInvite ? { invite_code: inviteCode.trim() } : {}),
        })
      }
      const from = (location.state as { from?: string } | null)?.from || (logged.is_admin ? '/admin' : '/')
      navigate(from, { replace: true })
    } catch (err) {
      setError(mapAuthError(err, mode))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col items-center px-4 sm:px-6 lg:px-8 pt-8 pb-4 overflow-hidden">
      <SuburbanNightBackdrop variant="cover" />

      <div className="relative z-10 my-auto w-full max-w-md lg:max-w-[1000px] lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)] lg:items-center lg:gap-14">
        {/* Cabeçalho estilo capa da 2ª Edição */}
        <div className="mb-7 lg:mb-0 text-center relative kob-rise-in">
          <KidsOnSheetsLogo as="h1" size="hero" />
          <div className="kob-logo-subtitle-row mt-2.5 lg:mt-3.5">
            <span className="kob-logo-subtitle font-brush text-xl sm:text-2xl lg:text-[1.6rem] inline-block leading-none">
              Kids on Bikes · 2ª Edição
            </span>
          </div>
        </div>

        {/* Cartão de papel creme colado com fita sobre a noite */}
        <div className="relative kob-paper-sheet rounded-xl p-6 sm:p-7 kob-rise-in" style={{ animationDelay: '120ms' }}>
          <div
            className="kob-tape absolute -top-3 left-1/2 -translate-x-1/2 w-28 h-6 -rotate-1 rounded-[2px]"
            aria-hidden="true"
          />

          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 mb-5">
            <h2 className="font-display uppercase tracking-wide text-[#17111F] leading-none text-4xl">
              {mode === 'login' ? 'Entrar' : 'Criar conta'}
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

            {showInvite && (
              <div>
                <label
                  htmlFor="register-invite"
                  className="block text-xs font-bold uppercase tracking-wider text-[#4A3B5C] mb-1"
                >
                  Código de convite
                </label>
                <p
                  id="register-invite-info-text"
                  data-testid="register-invite-info-text"
                  className="mb-2 flex items-start gap-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230]/40 px-3 py-2 text-sm font-semibold text-[#17111F]"
                >
                  <Info
                    data-testid="register-invite-info"
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#482475]"
                    aria-hidden="true"
                  />
                  <span>
                    Este site é de uso pessoal e, no momento, está fechado para acesso ao público. Peça o código a
                    quem te convidou.
                  </span>
                </p>
                <input
                  id="register-invite"
                  data-testid="register-invite"
                  aria-describedby="register-invite-info-text"
                  type="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  required
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  placeholder="KIDS-XXXX-XXXX"
                  className="w-full min-h-[46px] rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3.5 py-2 text-base font-medium text-[#17111F] placeholder:text-[#7D6E8F] focus:outline-none focus:border-[#6B3FA0] focus:ring-3 focus:ring-[#F2C230]/55"
                />
              </div>
            )}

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

      <div className="relative z-10 mt-6 flex flex-col items-center gap-1 text-center">
        <Link
          to="/"
          data-testid="login-back-home"
          className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-full text-sm font-semibold text-[#DECFF2] hover:text-[#FFFDF7] underline decoration-2 underline-offset-4 focus-visible:outline-2 focus-visible:outline-[#F2C230]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Voltar para o início</span>
        </Link>

        <p
          data-testid="fan-notice"
          className="text-center text-xs leading-relaxed text-[#A892C8] lg:whitespace-nowrap"
        >
          Projeto de fã, não oficial. <em>Kids on Bikes</em> é uma marca de seus respectivos donos; este site não tem
          vínculo com a editora.
        </p>
      </div>
    </div>
  )
}
