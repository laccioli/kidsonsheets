import { useEffect, useState } from 'react'
import { Copy, KeyRound, Link2, Loader2, RefreshCw } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import type { RegistrationAdmin } from '../../types/api'
import { MenuDialog } from '../sheet/components/MenuDialog'

const BTN_LIGHT =
  'min-h-[44px] grow basis-[8rem] px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer'
const BTN_GOLD =
  'min-h-[44px] grow basis-[8rem] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer'
const BTN_SMALL =
  'min-h-[44px] inline-flex items-center gap-2 px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer'

/** Bloco "Acesso ao site": interruptor aberto/fechado e código de convite. */
export function AccessPanel({ onUnauthorized }: { onUnauthorized: () => void }) {
  const [info, setInfo] = useState<RegistrationAdmin | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<'code' | 'link' | 'fail' | null>(null)
  const [rotateOpen, setRotateOpen] = useState(false)

  const fail = (err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      onUnauthorized()
      return
    }
    setError(err instanceof ApiError ? err.message : 'Falha de conexão. Tente de novo.')
  }

  useEffect(() => {
    let cancelled = false
    api.admin
      .getRegistration()
      .then((r) => {
        if (!cancelled) setInfo(r)
      })
      .catch((err) => {
        if (!cancelled) fail(err)
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const open = info?.mode === 'open'

  const toggle = async () => {
    if (!info || busy) return
    setBusy(true)
    setError(null)
    try {
      setInfo(await api.admin.setRegistrationMode(open ? 'invite' : 'open'))
    } catch (err) {
      fail(err)
    } finally {
      setBusy(false)
    }
  }

  const rotate = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      setInfo(await api.admin.rotateInviteCode())
      setCopied(null)
      setRotateOpen(false)
    } catch (err) {
      fail(err)
      setRotateOpen(false)
    } finally {
      setBusy(false)
    }
  }

  const copy = async (text: string, kind: 'code' | 'link') => {
    try {
      if (!navigator.clipboard) throw new Error('sem área de transferência')
      await navigator.clipboard.writeText(text)
      setCopied(kind)
    } catch {
      setCopied('fail')
    }
  }

  return (
    <section
      data-testid="admin-access"
      aria-label="Acesso ao site"
      className="kob-paper-sheet rounded-xl px-4 py-4 mb-6 text-[#17111F] flex flex-col gap-4"
    >
      <h2 className="font-display text-3xl uppercase tracking-wide leading-none">Acesso ao site</h2>

      {info && !info.env_enabled && (
        <p
          data-testid="admin-access-env-disabled"
          className="m-0 rounded-lg border-2 border-[#B8282E] bg-[#FDECEB] px-3 py-2 text-sm font-semibold text-[#7A181D]"
        >
          O cadastro está desligado na configuração do servidor (KOB_REGISTRATION_ENABLED). O código não tem
          efeito até religar.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={open}
          aria-label="Cadastro aberto ao público"
          data-testid="admin-access-mode"
          disabled={!info || busy}
          onClick={() => void toggle()}
          className={`relative shrink-0 w-14 h-8 rounded-full border-2 border-[#17111F] transition-colors cursor-pointer disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B] ${
            open ? 'bg-[#F2C230]' : 'bg-[#C7B9A1]'
          }`}
        >
          <span
            aria-hidden="true"
            className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-[#17111F] transition-transform ${
              open ? 'translate-x-6' : ''
            }`}
          />
        </button>
        <span className="text-[15px] font-bold">
          {!info
            ? 'Carregando...'
            : open
              ? 'Aberto ao público: qualquer pessoa pode criar conta'
              : 'Fechado: só entra quem tem o código de convite'}
        </span>
        {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
      </div>

      {info && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#4A3B5C]">Código de convite</span>
          <p
            data-testid="admin-invite-code"
            className="m-0 select-all break-all rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-2 font-mono text-xl font-bold tracking-wider"
          >
            {info.invite_code}
          </p>
          {open && (
            <p className="m-0 text-sm font-semibold text-[#5E4E70]">
              O site está aberto: o código só passa a valer quando você fechar.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="admin-invite-copy"
              onClick={() => void copy(info.invite_code, 'code')}
              className={BTN_SMALL}
            >
              <Copy className="w-4 h-4" aria-hidden="true" />
              <span>Copiar código</span>
            </button>
            <button
              type="button"
              data-testid="admin-invite-copy-link"
              onClick={() =>
                void copy(`${window.location.origin}/login?convite=${encodeURIComponent(info.invite_code)}`, 'link')
              }
              className={BTN_SMALL}
            >
              <Link2 className="w-4 h-4" aria-hidden="true" />
              <span>Copiar link de convite</span>
            </button>
            <button
              type="button"
              data-testid="admin-invite-rotate"
              disabled={busy}
              onClick={() => setRotateOpen(true)}
              className={BTN_SMALL}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Gerar novo código</span>
            </button>
          </div>
          {copied === 'code' && <span className="text-sm font-semibold text-[#2E6B3A]">Código copiado.</span>}
          {copied === 'link' && <span className="text-sm font-semibold text-[#2E6B3A]">Link copiado.</span>}
          {copied === 'fail' && (
            <span className="text-sm font-semibold text-[#B8282E]">
              Não foi possível copiar. Selecione o texto e copie.
            </span>
          )}
        </div>
      )}

      {error && (
        <p data-testid="admin-access-error" role="alert" className="m-0 text-sm font-semibold text-[#B8282E]">
          {error}
        </p>
      )}

      {rotateOpen && (
        <MenuDialog
          kicker="Código de convite"
          title="Gerar novo código"
          testId="admin-invite-rotate-dialog"
          widthClass="max-w-lg"
          onClose={() => {
            if (!busy) setRotateOpen(false)
          }}
          footer={
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                data-testid="admin-invite-rotate-cancel"
                disabled={busy}
                onClick={() => setRotateOpen(false)}
                className={BTN_LIGHT}
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="admin-invite-rotate-confirm"
                disabled={busy}
                onClick={() => void rotate()}
                className={BTN_GOLD}
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Gerar novo</span>
              </button>
            </div>
          }
        >
          <div className="p-4">
            <p className="m-0 text-[15px]">
              O código atual para de valer na hora. Quem já tem conta não é afetado.
            </p>
          </div>
        </MenuDialog>
      )}
    </section>
  )
}
