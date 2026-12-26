import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { BookUser, Bug, KeyRound, LogOut, Menu, ScrollText, ShieldCheck, Users, X } from 'lucide-react'
import { useAuth } from '../features/auth/AuthContext'
import { useUnseenUpdates } from '../lib/updatesSeen'
import { BugDialog } from './BugDialog'
import { KidsOnSheetsLogo } from './KidsOnSheetsLogo'
import { ThemeSwitch } from './ThemeSwitch'

interface AppNavProps {
  /** Destino ativo da barra (recebe `aria-current="page"`). */
  active: 'sheets' | 'campaigns' | 'admin' | 'password' | 'updates'
}

const LINK_BASE =
  'min-h-[44px] inline-flex items-center px-2 sm:px-4 rounded-full text-[13px] sm:text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#F2C230]'

/** Pílula de topo compartilhada: logo, Anuário, Mesas, nome do jogador e sair. */
export function AppNav({ active }: AppNavProps) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const pending = Boolean(user?.must_change_password)
  const unseenUpdates = useUnseenUpdates(user?.id)
  const showNew = unseenUpdates && !pending && active !== 'updates'
  const [bugOpen, setBugOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuId = useId()
  const menuRef = useRef<HTMLDivElement | null>(null)
  const menuBtnRef = useRef<HTMLButtonElement | null>(null)

  const closeMenu = useCallback((returnFocus = false) => {
    setMenuOpen(false)
    if (returnFocus) {
      requestAnimationFrame(() => menuBtnRef.current?.focus())
    }
  }, [])

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!menuOpen) return
    const first = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')
    first?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeMenu(true)
      }
    }
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (menuRef.current?.contains(target) || menuBtnRef.current?.contains(target)) return
      closeMenu(false)
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [menuOpen, closeMenu])

  const handleLogout = async () => {
    closeMenu(false)
    await logout()
    navigate('/login', { replace: true })
  }

  const linkClass = (is: boolean) =>
    `${LINK_BASE} ${
      is
        ? 'bg-[#F2C230] text-ink'
        : 'text-[#F3EADB] hover:bg-[#351D57]'
    }`

  const mobileItemClass = (is: boolean) =>
    `w-full min-h-[48px] px-3.5 rounded-lg flex items-center gap-3 text-[15px] font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230] ${
      is
        ? 'bg-[#F2C230] text-ink'
        : 'text-[#F3EADB] hover:bg-[#351D57]'
    }`

  return (
    <>
    <header className="kob-nav-pill sticky top-3 z-30 mt-3 mx-auto w-[calc(100%-1.5rem)] sm:w-[calc(100%-3rem)] max-w-[1416px] h-16 pl-3.5 sm:pl-6 pr-2 sm:pr-2.5 flex items-center justify-between gap-2 sm:gap-3">
      <div className="flex items-center gap-2 sm:gap-3.5 min-w-0">
        <div className="shrink-0 py-0.5">
          <KidsOnSheetsLogo size="nav" />
        </div>
      </div>

      <nav aria-label="Principal" className="flex items-center gap-0.5 min-[380px]:gap-1 shrink-0">
        {!pending && (
          <>
            <Link
              to="/"
              data-testid="nav-sheets"
              aria-label="Anuário"
              aria-current={active === 'sheets' ? 'page' : undefined}
              className={`${linkClass(active === 'sheets')} gap-1.5 max-[379px]:min-w-[44px] max-[379px]:justify-center`}
            >
              <BookUser className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="max-[379px]:sr-only">Anuário</span>
            </Link>
            <Link
              to="/campaigns"
              data-testid="nav-campaigns"
              aria-label="Mesas"
              aria-current={active === 'campaigns' ? 'page' : undefined}
              className={`${linkClass(active === 'campaigns')} gap-1.5 max-[379px]:min-w-[44px] max-[379px]:justify-center`}
            >
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="max-[379px]:sr-only">Mesas</span>
            </Link>
            {user?.is_admin && (
              <Link
                to="/admin"
                data-testid="nav-admin"
                aria-label="Admin"
                aria-current={active === 'admin' ? 'page' : undefined}
                className={`${linkClass(active === 'admin')} gap-1.5 max-sm:min-w-[44px] max-sm:justify-center`}
              >
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}
          </>
        )}

        <ThemeSwitch className="max-sm:hidden ml-1" />

        <button
          ref={menuBtnRef}
          type="button"
          data-testid="nav-menu"
          aria-label={menuOpen ? 'Fechar menu' : showNew ? 'Abrir menu (há uma atualização nova)' : 'Abrir menu'}
          aria-expanded={menuOpen}
          aria-controls={menuId}
          aria-haspopup="menu"
          onClick={() => setMenuOpen((prev) => !prev)}
          className="relative ml-0.5 sm:ml-1 h-11 w-11 inline-flex items-center justify-center rounded-full border-2 border-[#6B3FA0] bg-[#1B0F2E] hover:bg-[#351D57] text-[#F3EADB] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
        >
          {menuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
          {showNew && (
            <span
              data-testid="nav-updates-dot"
              aria-hidden="true"
              className="kob-updates-dot absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#1B0F2E] bg-[#F2C230]"
            />
          )}
        </button>
      </nav>

      {menuOpen && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          data-testid="nav-mobile-menu"
          aria-label="Menu da conta"
          className={`absolute right-0 top-[calc(100%+0.5rem)] ${showNew ? 'w-72' : 'w-64'} rounded-2xl border-2 border-[#6B3FA0] bg-[#1B0F2E] p-2 shadow-[4px_4px_0_#11081F] text-[#F3EADB] kob-pop-in-soft`}
        >
          <div className="px-3.5 py-2 mb-1 border-b border-[#6B3FA0]/50 text-xs font-semibold text-[#C7AFE8] truncate">
            Jogador: {user?.username}
          </div>

          <div className="sm:hidden min-h-[48px] px-3.5 flex items-center justify-between gap-3 text-[15px] font-semibold">
            <span aria-hidden="true">Modo escuro</span>
            <ThemeSwitch />
          </div>

          <div className="flex flex-col gap-1">
            {!pending && (
              <>
                {!user?.is_admin && (
                  <Link
                    to="/password"
                    role="menuitem"
                    data-testid="nav-menu-password"
                    onClick={() => closeMenu(false)}
                    className={mobileItemClass(active === 'password')}
                  >
                    <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Alterar senha</span>
                  </Link>
                )}
                <Link
                  to="/atualizacoes"
                  role="menuitem"
                  data-testid="nav-menu-updates"
                  onClick={() => closeMenu(false)}
                  className={mobileItemClass(active === 'updates')}
                >
                  <ScrollText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Notas de atualização</span>
                  {showNew && (
                    <span
                      data-testid="nav-menu-updates-new"
                      className="ml-auto text-[13px] font-medium leading-none text-[#F2C230]"
                    >
                      Novo
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  data-testid="nav-menu-bug"
                  aria-label="Relatar um bug"
                  onClick={() => {
                    closeMenu(false)
                    setBugOpen(true)
                  }}
                  className={mobileItemClass(false)}
                >
                  <Bug className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Relatar um bug</span>
                </button>
                <div className="my-1 border-t border-[#6B3FA0]/50" role="separator" />
              </>
            )}

            <button
              type="button"
              role="menuitem"
              data-testid="nav-menu-logout"
              onClick={handleLogout}
              className="w-full min-h-[48px] px-3.5 rounded-lg flex items-center gap-3 text-[15px] font-semibold text-[#FFD6D6] hover:bg-[#3D151D] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Sair</span>
            </button>
          </div>
        </div>
      )}
    </header>
    {bugOpen && <BugDialog onClose={() => setBugOpen(false)} />}
    </>
  )
}
