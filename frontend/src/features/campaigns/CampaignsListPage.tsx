import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, Loader2, LogIn, Plus, Users } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import type { SheetSummary } from '../../types/api'
import { formatInviteCode, type CampaignSummary } from '../../types/campaign'
import { AppNav } from '../../components/AppNav'
import { useAuth } from '../auth/AuthContext'
import { usePageTitle } from '../../lib/title'
import { MenuDialog } from '../sheet/components/MenuDialog'
import { BikeBlockIcon, SuburbanNightBackdrop } from '../sheet/icons/KobIcons'

const JOIN_ERRORS: Record<string, string> = {
  invalid_invite: 'Código inválido ou convite desligado.',
  campaign_full: 'Esta mesa já está cheia.',
  too_many_attempts: 'Muitas tentativas. Espere alguns minutos.',
}

export function CampaignsListPage() {
  usePageTitle('Mesas')
  const { clearSession } = useAuth()
  const navigate = useNavigate()

  const [campaigns, setCampaigns] = useState<CampaignSummary[]>([])
  const [sheets, setSheets] = useState<SheetSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [joinCode, setJoinCode] = useState('')
  const [joining, setJoining] = useState(false)
  const [joinError, setJoinError] = useState<string | null>(null)

  const [newOpen, setNewOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [creating, setCreating] = useState(false)
  const [newError, setNewError] = useState<string | null>(null)

  const handleAuthError = useCallback(
    (err: unknown): boolean => {
      if (err instanceof ApiError && err.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
        return true
      }
      return false
    },
    [clearSession, navigate],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [list, mine] = await Promise.all([api.campaigns.list(), api.sheets.list()])
      setCampaigns(list)
      setSheets(mine)
    } catch (err) {
      if (handleAuthError(err)) return
      setError(err instanceof ApiError ? err.message : 'Não foi possível carregar suas mesas.')
    } finally {
      setLoading(false)
    }
  }, [handleAuthError])

  useEffect(() => {
    void load()
  }, [load])

  const sheetNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const s of sheets) map.set(s.id, s.name.trim() || 'Personagem sem nome')
    return map
  }, [sheets])

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault()
    if (joining) return
    const code = joinCode.replace(/[\s-]/g, '')
    if (!code) {
      setJoinError('Digite o código de convite.')
      return
    }
    setJoining(true)
    setJoinError(null)
    try {
      const joined = await api.campaigns.join(code)
      navigate(`/campaigns/${joined.id}`)
    } catch (err) {
      if (handleAuthError(err)) return
      if (err instanceof ApiError && err.code === 'already_member') {
        const id = err.detail?.campaign_id
        if (typeof id === 'number') {
          navigate(`/campaigns/${id}`)
          return
        }
        setJoinError('Você já está nesta mesa.')
      } else if (err instanceof ApiError && JOIN_ERRORS[err.code]) {
        setJoinError(JOIN_ERRORS[err.code])
      } else {
        setJoinError(err instanceof ApiError ? err.message : 'Não foi possível entrar na mesa.')
      }
    } finally {
      setJoining(false)
    }
  }

  const openNew = () => {
    setNewName('')
    setNewDescription('')
    setNewError(null)
    setNewOpen(true)
  }

  const handleCreate = async () => {
    const name = newName.trim()
    if (name.length < 3 || name.length > 60) {
      setNewError('O nome da mesa precisa ter de 3 a 60 caracteres.')
      return
    }
    setCreating(true)
    setNewError(null)
    try {
      const created = await api.campaigns.create(name, newDescription.trim())
      setNewOpen(false)
      navigate(`/campaigns/${created.id}`)
    } catch (err) {
      if (handleAuthError(err)) return
      setNewError(
        err instanceof ApiError && err.code === 'campaign_limit_reached'
          ? 'Você já criou o máximo de mesas permitido.'
          : err instanceof ApiError
            ? err.message
            : 'Não foi possível criar a mesa.',
      )
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col">
      <SuburbanNightBackdrop variant="list" />
      <AppNav active="campaigns" />

      <main className="relative z-10 flex-1 flex flex-col max-w-[1464px] w-full mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
          <h1 className="font-display text-5xl sm:text-6xl uppercase tracking-wide text-[#FFFDF7] kob-title-shadow kob-title-in leading-none">
            Minhas Mesas
          </h1>

          <div className="flex flex-col sm:flex-row sm:items-start gap-3 kob-rise-in min-w-0">
            <form onSubmit={handleJoin} className="flex flex-col gap-1.5 min-w-0" noValidate>
              <div className="flex items-stretch gap-2">
                <label htmlFor="campaign-join-code" className="sr-only">
                  Código de convite
                </label>
                <input
                  id="campaign-join-code"
                  data-testid="campaign-join-code"
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={9}
                  placeholder="XXXX-XXXX"
                  value={joinCode}
                  onChange={(e) => {
                    setJoinCode(formatInviteCode(e.target.value))
                    setJoinError(null)
                  }}
                  aria-invalid={joinError ? true : undefined}
                  aria-describedby={joinError ? 'campaign-join-error' : undefined}
                  className="kob-invite-code min-h-[46px] w-full min-w-0 sm:w-44 rounded-lg border-2 border-[#6B3FA0] bg-[#1B0F2E] px-3 py-2 text-center text-lg font-bold text-[#FFFDF7] placeholder:text-[#8F78B3] focus-visible:outline-2 focus-visible:outline-[#F2C230]"
                />
                <button
                  type="submit"
                  data-testid="campaign-join-submit"
                  disabled={joining}
                  className="min-h-[46px] shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-lg border-2 border-[#6B3FA0] bg-[#26153F] hover:bg-[#38205C] disabled:opacity-60 text-[15px] font-bold text-[#F3EADB] shadow-[3px_3px_0_#11081F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
                >
                  {joining ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogIn className="w-4 h-4 text-[#3FB5A8]" aria-hidden="true" />
                  )}
                  <span>{joining ? 'Entrando...' : 'Entrar'}</span>
                </button>
              </div>
              {joinError && (
                <p
                  id="campaign-join-error"
                  data-testid="campaign-join-error"
                  role="alert"
                  className="text-sm font-semibold text-[#FF9C9C]"
                >
                  {joinError}
                </p>
              )}
            </form>

            <button
              type="button"
              data-testid="campaign-new"
              onClick={openNew}
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-xl uppercase tracking-wide text-[#17111F] shadow-[3px_3px_0_#11081F] transition-transform hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
            >
              <Plus className="w-5 h-5" aria-hidden="true" />
              <span>Nova mesa</span>
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-2.5 rounded-lg border-2 border-[#EF5B5B] bg-[#3B1528] px-4 py-3 text-[15px] font-medium text-[#FDECEB]"
          >
            <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-[#EF5B5B]" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {loading ? (
          <div className="py-16 flex items-center justify-center gap-3 text-[#C7AFE8]">
            <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
            <span className="text-base font-medium">Carregando mesas...</span>
          </div>
        ) : campaigns.length === 0 ? (
          !error && (
            <div className="flex-1 flex items-center justify-center py-6">
              <div
                data-testid="campaigns-empty"
                className="relative kob-paper-sheet rounded-xl p-6 sm:p-10 text-center max-w-xl w-full kob-rise-in"
              >
                <div
                  className="kob-tape absolute -top-3 left-1/2 -translate-x-1/2 w-28 h-6 rotate-1 rounded-[2px]"
                  aria-hidden="true"
                />
                <div className="w-20 h-20 rounded-full bg-[#6B469C] border-[3px] border-[#17111F] mx-auto flex items-center justify-center mb-4 shadow-[3px_3px_0_#17111F]">
                  <BikeBlockIcon className="w-12 h-12" />
                </div>
                <h2 className="font-display text-3xl uppercase tracking-wide text-[#17111F]">
                  Você ainda não está em nenhuma mesa
                </h2>
                <p className="mt-2 text-[15px] text-[#4A3B5C] leading-relaxed">
                  Crie uma mesa para mestrar ou entre com o código que o mestre te passou.
                </p>
              </div>
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 min-[85rem]:grid-cols-4 gap-6">
            {campaigns.map((c, index) => {
              const tiltClass =
                index % 3 === 0 ? 'sm:-rotate-[0.6deg]' : index % 3 === 1 ? 'sm:rotate-[0.5deg]' : ''
              const sheetName = c.my_sheet_id ? sheetNames.get(c.my_sheet_id) : undefined
              return (
                <article
                  key={c.id}
                  data-testid="campaign-card"
                  data-campaign-id={c.id}
                  data-role={c.role}
                  className={`relative group kob-paper-sheet kob-lift kob-rise-in rounded-xl hover:rotate-0 ${tiltClass}`}
                  style={{ animationDelay: `${Math.min(index, 8) * 60 + 80}ms` }}
                >
                  <div
                    className="kob-tape absolute -top-2.5 left-8 w-20 h-5 -rotate-2 rounded-[2px]"
                    aria-hidden="true"
                  />
                  <Link
                    to={`/campaigns/${c.id}`}
                    className="block p-4 pt-6 rounded-xl focus-visible:outline-3 focus-visible:outline-inset focus-visible:outline-[#6B3FA0]"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-full border-2 border-[#17111F] bg-[#F2C230] px-2 py-0.5 text-xs font-bold text-[#17111F]">
                        {c.role === 'gm' ? 'Mestre' : 'Jogador'}
                      </span>
                      {c.archived && (
                        <span className="inline-flex items-center rounded-full border-2 border-[#17111F] bg-[#C7B9A1] px-2 py-0.5 text-xs font-bold text-[#17111F]">
                          Arquivada
                        </span>
                      )}
                    </div>
                    <h2 className="mt-2 font-display text-2xl uppercase tracking-wide text-[#17111F] leading-tight break-words">
                      {c.name}
                    </h2>
                    <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#4A3B5C]">
                      <Users className="w-4 h-4 text-[#6B3FA0]" aria-hidden="true" />
                      {c.member_count} {c.member_count === 1 ? 'membro' : 'membros'}
                    </p>
                    <p className="mt-1 text-[15px] font-bold text-[#B51766] break-words">
                      {c.my_sheet_id
                        ? `Minha ficha: ${sheetName ?? 'ficha vinculada'}`
                        : 'Sem ficha vinculada'}
                    </p>
                    <p className="mt-3 font-display text-lg uppercase tracking-wide text-[#6B3FA0]">
                      Abrir mesa →
                    </p>
                  </Link>
                  <span
                    className="kob-sheen"
                    aria-hidden="true"
                    style={{ animationDelay: `${Math.min(index, 8) * 60 + 80 + 450}ms` }}
                  />
                </article>
              )
            })}
          </div>
        )}
      </main>

      {newOpen && (
        <MenuDialog
          kicker="Hora de reunir a turma"
          title="Nova mesa"
          testId="campaign-new-dialog"
          widthClass="max-w-lg"
          onClose={() => {
            if (!creating) setNewOpen(false)
          }}
          footer={
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                data-testid="campaign-new-cancel"
                disabled={creating}
                onClick={() => setNewOpen(false)}
                className="min-h-[44px] grow basis-[8rem] px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="campaign-new-submit"
                disabled={creating}
                onClick={() => void handleCreate()}
                className="min-h-[44px] grow basis-[8rem] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer"
              >
                {creating && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{creating ? 'Criando...' : 'Criar mesa'}</span>
              </button>
            </div>
          }
        >
          <form
            className="p-4 flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              void handleCreate()
            }}
          >
            <div>
              <label htmlFor="campaign-new-name" className="block text-sm font-bold text-[#4A3B5C] mb-1">
                Nome da mesa (3 a 60 caracteres)
              </label>
              <input
                id="campaign-new-name"
                data-testid="campaign-new-name"
                data-autofocus
                type="text"
                maxLength={60}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-2 text-[15px] text-[#17111F] focus-visible:outline-2 focus-visible:outline-[#6B3FA0]"
              />
            </div>
            <div>
              <label
                htmlFor="campaign-new-description"
                className="block text-sm font-bold text-[#4A3B5C] mb-1"
              >
                Descrição (opcional, até 500 caracteres)
              </label>
              <textarea
                id="campaign-new-description"
                data-testid="campaign-new-description"
                rows={4}
                maxLength={500}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                className="w-full resize-y rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-2 text-[15px] text-[#17111F] focus-visible:outline-2 focus-visible:outline-[#6B3FA0]"
              />
            </div>
            {newError && (
              <p role="alert" className="text-sm font-semibold text-[#B8282E]">
                {newError}
              </p>
            )}
          </form>
        </MenuDialog>
      )}
    </div>
  )
}
