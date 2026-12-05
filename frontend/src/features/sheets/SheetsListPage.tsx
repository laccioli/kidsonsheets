import { ConfirmDialog } from '../sheet/components/ConfirmDialog'
import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  FileUp,
  Loader2,
  LogOut,
  Plus,
  Trash2,
  UserRound,
} from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { parseImportedSheetFile } from '../../lib/export'
import { dataUrlToBlob } from '../../lib/image'
import type { SheetSummary } from '../../types/api'
import { useAuth } from '../auth/AuthContext'
import { KidsOnSheetsLogo } from '../../components/KidsOnSheetsLogo'
import { BikeBlockIcon, SuburbanNightBackdrop } from '../sheet/icons/KobIcons'

function formatUpdatedDate(iso: string): string {
  try {
    const d = new Date(iso)
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(d)
  } catch {
    return iso
  }
}

export function SheetsListPage() {
  const { user, logout, clearSession } = useAuth()
  const navigate = useNavigate()
  const importInputRef = useRef<HTMLInputElement | null>(null)

  const [sheets, setSheets] = useState<SheetSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [importing, setImporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<SheetSummary | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadSheets = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const list = await api.sheets.list()
      setSheets(list)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
        return
      }
      setError(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível carregar suas fichas.',
      )
    } finally {
      setLoading(false)
    }
  }, [clearSession, navigate])

  useEffect(() => {
    void loadSheets()
  }, [loadSheets])

  const handleCreateBlank = async () => {
    setError(null)
    setCreating(true)
    try {
      const created = await api.sheets.create()
      navigate(`/sheets/${created.id}`)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
        return
      }
      setError(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível criar a ficha.',
      )
    } finally {
      setCreating(false)
    }
  }

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    setError(null)
    setImporting(true)
    try {
      const text = await file.text()
      const { data, portrait } = parseImportedSheetFile(text)
      const created = await api.sheets.create(data)
      if (portrait) {
        try {
          const { blob, filename } = await dataUrlToBlob(portrait)
          await api.sheets.uploadPortrait(created.id, blob, filename)
        } catch {
          // A ficha foi criada; retrato opcional não bloqueia a importação
        }
      }
      navigate(`/sheets/${created.id}`)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
        return
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível importar este arquivo.',
      )
    } finally {
      setImporting(false)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setError(null)
    try {
      await api.sheets.remove(deleteTarget.id)
      setSheets((prev) => prev.filter((s) => s.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSession()
        navigate('/login', { replace: true })
        return
      }
      setError(
        err instanceof ApiError
          ? err.message
          : 'Não foi possível apagar a ficha.',
      )
      setDeleteTarget(null)
    } finally {
      setDeleting(false)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col">
      <SuburbanNightBackdrop variant="list" />

      <header className="kob-nav-pill sticky top-3 z-30 mt-3 mx-auto w-[calc(100%-2rem)] sm:w-[calc(100%-3rem)] max-w-[1104px] h-16 pl-5 sm:pl-6 pr-2.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          <div className="shrink-0 py-0.5">
            <KidsOnSheetsLogo size="nav" />
          </div>
          <span className="text-xs font-semibold text-[#C7AFE8] min-w-0 truncate border-l border-[#6B3FA0]/60 pl-2.5 sm:pl-3">
            Jogador: {user?.username}
          </span>
        </div>

        <button
          type="button"
          data-testid="logout"
          onClick={handleLogout}
          className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full border-2 border-[#6B3FA0] bg-[#1B0F2E] hover:bg-[#351D57] text-[15px] font-semibold text-[#F3EADB] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
        >
          <LogOut className="w-4 h-4 text-[#C7AFE8]" aria-hidden="true" />
          <span>Sair</span>
        </button>
      </header>

      <main className="relative z-10 flex-1 flex flex-col max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h1 className="font-display text-5xl sm:text-6xl uppercase tracking-wide text-[#FFFDF7] kob-title-shadow kob-title-in leading-none">
              Meu Anuário
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3 kob-rise-in">
            <input
              ref={importInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />
            <button
              type="button"
              data-testid="sheet-import"
              disabled={importing}
              onClick={() => importInputRef.current?.click()}
              className="min-h-[46px] inline-flex items-center gap-2 px-4 py-2 rounded-lg border-2 border-[#6B3FA0] bg-[#26153F] hover:bg-[#38205C] disabled:opacity-60 text-[15px] font-bold text-[#F3EADB] shadow-[3px_3px_0_#11081F] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
            >
              {importing ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <FileUp className="w-4 h-4 text-[#3FB5A8]" aria-hidden="true" />
              )}
              <span>{importing ? 'Importando...' : 'Importar JSON'}</span>
            </button>

            <button
              type="button"
              data-testid="sheet-new"
              disabled={creating}
              onClick={handleCreateBlank}
              className="min-h-[46px] inline-flex items-center gap-2 px-5 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 font-display text-xl uppercase tracking-wide text-[#17111F] shadow-[3px_3px_0_#11081F] transition-transform hover:-translate-y-0.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
            >
              {creating ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="w-5 h-5" aria-hidden="true" />
              )}
              <span>{creating ? 'Criando...' : 'Nova Ficha'}</span>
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
            <span className="text-base font-medium">Carregando fichas...</span>
          </div>
        ) : sheets.length === 0 ? (
          <div className="flex-1 flex items-center justify-center py-6">
            <div className="relative kob-paper-sheet rounded-xl p-6 sm:p-10 text-center max-w-xl w-full kob-rise-in">
              <div
                className="kob-tape absolute -top-3 left-1/2 -translate-x-1/2 w-28 h-6 rotate-1 rounded-[2px]"
                aria-hidden="true"
              />
              <div className="w-20 h-20 rounded-full bg-[#6B469C] border-[3px] border-[#17111F] mx-auto flex items-center justify-center mb-4 shadow-[3px_3px_0_#17111F]">
                <BikeBlockIcon className="w-12 h-12" />
              </div>
              <h2 className="font-display text-3xl uppercase tracking-wide text-[#17111F]">
                Nenhum personagem no seu anuário ainda
              </h2>
              <p className="mt-2 text-[15px] text-[#4A3B5C] leading-relaxed">
                Monte seu primeiro personagem para pedalar pela noite ou importe uma ficha salva em JSON.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={handleCreateBlank}
                  disabled={creating}
                  className="min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-xl uppercase tracking-wide text-[#17111F] shadow-[3px_3px_0_#17111F] cursor-pointer"
                >
                  <Plus className="w-5 h-5" aria-hidden="true" />
                  <span>Criar primeira ficha</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {sheets.map((sheet, index) => {
              const tiltClass =
                index % 3 === 0 ? 'sm:-rotate-[0.6deg]' : index % 3 === 1 ? 'sm:rotate-[0.5deg]' : ''
              return (
                <article
                  key={sheet.id}
                  data-testid="sheet-card"
                  className={`relative group kob-paper-sheet kob-lift kob-rise-in rounded-xl flex flex-col hover:rotate-0 ${tiltClass}`}
                  style={{ animationDelay: `${Math.min(index, 8) * 60 + 80}ms` }}
                >
                  <div
                    className="kob-tape absolute -top-2.5 left-8 w-20 h-5 -rotate-2 rounded-[2px]"
                    aria-hidden="true"
                  />

                  <Link
                    to={`/sheets/${sheet.id}`}
                    className="flex-1 p-4 pt-5 flex items-start gap-4 focus-visible:outline-3 focus-visible:outline-inset focus-visible:outline-[#6B3FA0] rounded-t-xl"
                  >
                    <div className="w-24 h-28 shrink-0 bg-[#FFFDF7] p-1.5 pb-4 border-2 border-[#17111F] shadow-[2px_2px_0_#17111F] -rotate-2 group-hover:rotate-0 transition-transform flex items-center justify-center overflow-hidden">
                      {sheet.portrait_url ? (
                        <img
                          src={sheet.portrait_url}
                          alt={`Retrato de ${sheet.name || 'personagem'}`}
                          className="w-full h-full object-cover bg-[#26153F]"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#EAE0CE] flex items-center justify-center text-[#6B3FA0]">
                          <UserRound className="w-9 h-9" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h2 className="font-display text-2xl uppercase tracking-wide text-[#17111F] truncate leading-tight">
                        {sheet.name.trim() || 'Personagem sem nome'}
                      </h2>
                      <p className="text-[15px] font-bold text-[#B51766] truncate mt-0.5">
                        {sheet.archetype.trim() || 'Tropo livre'}
                      </p>
                      <p className="text-sm font-medium text-[#4A3B5C] mt-0.5">
                        {sheet.age !== null ? `${sheet.age} anos` : 'Idade livre'}
                      </p>
                      <p className="mt-3 text-xs font-semibold text-[#5E4E70]">
                        Atualizada em {formatUpdatedDate(sheet.updated_at)}
                      </p>
                    </div>
                  </Link>

                  <div className="px-4 py-2 bg-[#EAE0CE]/85 border-t-2 border-dashed border-[#C7B9A1] rounded-b-xl flex items-center justify-between gap-2">
                    <Link
                      to={`/sheets/${sheet.id}`}
                      className="min-h-[44px] inline-flex items-center font-display text-lg uppercase tracking-wide text-[#6B3FA0] hover:text-[#482475]"
                    >
                      Abrir ficha →
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(sheet)}
                      aria-label={`Apagar ficha ${sheet.name || 'sem nome'}`}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-[#B8282E] hover:bg-[#FDECEB] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#B8282E]"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>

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

      {deleteTarget && (
        <ConfirmDialog
          titleId="delete-dialog-title"
          title="Apagar ficha?"
          testId="delete-dialog"
          actions={[
            { label: "Cancelar", tone: "neutral", disabled: deleting, onClick: () => setDeleteTarget(null) },
            {
              label: deleting ? "Apagando..." : "Apagar",
              tone: "danger",
              disabled: deleting,
              onClick: handleConfirmDelete,
            },
          ]}
        >
          A ficha{" "}
          <strong className="text-[#17111F]">{deleteTarget.name.trim() || "Personagem sem nome"}</strong> e o
          retrato dela serão removidos permanentemente.
        </ConfirmDialog>
      )}
    </div>
  )
}
