import { Link, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { Bug, KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { BugDialog } from './BugDialog'
import { KidsOnSheetsLogo } from './KidsOnSheetsLogo'

interface AppNavProps {
  /** Destino ativo da barra (recebe `aria-current="page"`). */
  active: 'sheets' | 'campaigns' | 'admin' | 'password'
}

const LINK_BASE =
  'min-h-[44px] inline-flex items-center px-2 sm:px-4 rounded-full text-[13px] sm:text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#F2C230]'

/** Pílula de topo compartilhada: logo, Anuário, Mesas, nome do jogador e sair. */
export function AppNav({ active }: AppNavProps) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const pending = Boolean(user?.must_change_password)
  const [bugOpen, setBugOpen] = useState(false)

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const linkClass = (is: boolean) =>
    `${LINK_BASE} ${
      is
        ? 'bg-[#F2C230] text-[#17111F]'
        : 'text-[#F3EADB] hover:bg-[#351D57]'
    }`

  return (
    <>
    <header className="kob-nav-pill sticky top-3 z-30 mt-3 mx-auto w-[calc(100%-1.5rem)] sm:w-[calc(100%-3rem)] max-w-[1104px] h-16 pl-3.5 sm:pl-6 pr-2 sm:pr-2.5 flex items-center justify-between gap-2 sm:gap-3">
      <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
        <div className="shrink-0 py-0.5">
          <KidsOnSheetsLogo size="nav" />
        </div>
        <span className="hidden sm:block text-xs font-semibold text-[#C7AFE8] min-w-0 truncate border-l border-[#6B3FA0]/60 pl-3">
          Jogador: {user?.username}
        </span>
      </div>

      <nav aria-label="Principal" className="flex items-center gap-0.5 min-[380px]:gap-1 shrink-0">
        {!pending && (
          <>
            <Link
              to="/"
              data-testid="nav-sheets"
              aria-current={active === 'sheets' ? 'page' : undefined}
              className={linkClass(active === 'sheets')}
            >
              Anuário
            </Link>
            <Link
              to="/campaigns"
              data-testid="nav-campaigns"
              aria-current={active === 'campaigns' ? 'page' : undefined}
              className={linkClass(active === 'campaigns')}
            >
              Mesas
            </Link>
            {user?.is_admin && (
              <Link
                to="/admin"
                data-testid="nav-admin"
                aria-label="Admin"
                aria-current={active === 'admin' ? 'page' : undefined}
                className={`${linkClass(active === 'admin')} gap-1.5 max-sm:min-w-[44px] max-[379px]:min-w-[38px] max-sm:justify-center`}
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}
            {!user?.is_admin && (
            <Link
              to="/password"
              data-testid="nav-password"
              aria-label="Trocar senha"
              title="Trocar senha"
              aria-current={active === 'password' ? 'page' : undefined}
              className={`${linkClass(active === 'password')} min-w-[44px] max-[379px]:min-w-[38px] justify-center`}
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            </Link>
            )}
          </>
        )}
        {!pending && (
          <button
            type="button"
            data-testid="nav-bug"
            aria-label="Relatar um bug"
            title="Relatar um bug"
            onClick={() => setBugOpen(true)}
            className={`${LINK_BASE} min-w-[44px] max-[379px]:min-w-[38px] justify-center text-[#F3EADB] hover:bg-[#351D57] cursor-pointer`}
          >
            <Bug className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          data-testid="logout"
          onClick={handleLogout}
          aria-label="Sair"
          className="ml-1 min-h-[44px] min-w-[44px] max-[379px]:min-w-[38px] inline-flex items-center justify-center gap-2 sm:px-4 py-2 rounded-full border-2 border-[#6B3FA0] bg-[#1B0F2E] hover:bg-[#351D57] text-[15px] font-semibold text-[#F3EADB] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
        >
          <LogOut className="w-4 h-4 text-[#C7AFE8]" aria-hidden="true" />
          <span className="hidden sm:inline">Sair</span>
        </button>
      </nav>
    </header>
    {bugOpen && <BugDialog onClose={() => setBugOpen(false)} />}
    </>
  )
}
