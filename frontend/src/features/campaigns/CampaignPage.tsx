import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Archive,
  ArchiveRestore,
  Copy,
  KeyRound,
  Link2,
  Link2Off,
  Loader2,
  Plus,
  LogOut,
  Pencil,
  Pin,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { keepIfSame } from '../../lib/same'
import type { SheetSummary } from '../../types/api'
import { formatInviteCode, type CampaignOut, type MemberOut } from '../../types/campaign'
import { AppNav } from '../../components/AppNav'
import { useAuth } from '../auth/AuthContext'
import { usePageTitle } from '../../lib/title'
import { GmRollFeed } from '../gmscreen/GmRollFeed'
import { ConfirmDialog } from '../sheet/components/ConfirmDialog'
import { MenuDialog } from '../sheet/components/MenuDialog'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'
import { MemberCard } from './components/MemberCard'
import { SafetyDialog } from './components/SafetyDialog'
import { useCampaignRolls } from './useCampaignRolls'

const REFRESH_MS = 30_000

type ConfirmKind = 'leave' | 'rotate' | 'delete' | 'remove' | null

const BTN_SECONDARY =
  'min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border-2 border-[#6B3FA0] bg-[#26153F] hover:bg-[#38205C] disabled:opacity-60 text-[15px] font-bold text-[#F3EADB] shadow-[3px_3px_0_#11081F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]'
const BTN_DANGER =
  'min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border-2 border-[#EF5B5B] bg-[#3B1528] hover:bg-[#561E39] disabled:opacity-60 text-[15px] font-bold text-[#FDECEB] shadow-[3px_3px_0_#11081F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]'

export function CampaignPage() {
  const { id: idParam } = useParams<{ id: string }>()
  const campaignId = Number(idParam)
  const validId = Number.isInteger(campaignId) && campaignId > 0

  const { user, clearSession } = useAuth()
  const navigate = useNavigate()

  const [campaign, setCampaign] = useState<CampaignOut | null>(null)
  usePageTitle(campaign?.name || 'Mesa')
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(!validId)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [confirm, setConfirm] = useState<ConfirmKind>(null)
  const [removeTarget, setRemoveTarget] = useState<MemberOut | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [linkOpen, setLinkOpen] = useState(false)
  const [safetyOpen, setSafetyOpen] = useState(false)
  const [mySheets, setMySheets] = useState<SheetSummary[] | null>(null)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle')

  // Estado lido pelo temporizador sem recriá-lo.
  const busyRef = useRef(false)
  const dialogOpenRef = useRef(false)
  const loadingRef = useRef(false)
  const dialogOpen = confirm !== null || editOpen || linkOpen || safetyOpen
  useEffect(() => {
    dialogOpenRef.current = dialogOpen
  }, [dialogOpen])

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

  // Compara o id: ao trocar de mesa, espera a nova carregar.
  const { rolls, animatedIds } = useCampaignRolls(
    campaignId,
    campaign?.id === campaignId,
    handleAuthError,
  )

  const load = useCallback(
    async (silent: boolean) => {
      if (!validId || loadingRef.current) return
      loadingRef.current = true
      if (!silent) setLoading(true)
      try {
        const data = await api.campaigns.get(campaignId)
        // Mutação que começou durante a leitura: a resposta dela vale mais.
        if (silent && busyRef.current) return
        setCampaign((prev) => keepIfSame(prev, data))
        setNotFound(false)
        setLoadError(null)
      } catch (err) {
        if (handleAuthError(err)) return
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true)
          setCampaign(null)
        } else if (!silent) {
          setLoadError(err instanceof ApiError ? err.message : 'Não foi possível carregar a mesa.')
        }
      } finally {
        loadingRef.current = false
        if (!silent) setLoading(false)
      }
    },
    [campaignId, validId, handleAuthError],
  )

  useEffect(() => {
    void load(false)
  }, [load])

  // Atualização periódica: a cada 30 s e quando a aba volta a ficar visível.
  useEffect(() => {
    if (!validId) return
    const tick = () => {
      if (document.visibilityState !== 'visible') return
      if (dialogOpenRef.current || busyRef.current || loadingRef.current) return
      void load(true)
    }
    const timer = window.setInterval(tick, REFRESH_MS)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [load, validId])

  const run = async (action: () => Promise<void>, fallback: string): Promise<boolean> => {
    setBusy(true)
    busyRef.current = true
    setActionError(null)
    try {
      await action()
      return true
    } catch (err) {
      if (handleAuthError(err)) return false
      if (err instanceof ApiError && err.status === 404 && err.code === 'campaign_not_found') {
        setNotFound(true)
        setCampaign(null)
        return false
      }
      setActionError(err instanceof ApiError ? err.message : fallback)
      return false
    } finally {
      setBusy(false)
      busyRef.current = false
    }
  }

  const patch = (body: Parameters<typeof api.campaigns.update>[1], fallback: string) =>
    run(async () => {
      setCampaign(await api.campaigns.update(campaignId, body))
    }, fallback)

  const handleLeave = async () => {
    if (!user) return
    const ok = await run(async () => {
      await api.campaigns.removeMember(campaignId, user.id)
    }, 'Não foi possível sair da mesa.')
    setConfirm(null)
    if (ok) navigate('/campaigns', { replace: true })
  }

  const handleDelete = async () => {
    const ok = await run(async () => {
      await api.campaigns.remove(campaignId)
    }, 'Não foi possível apagar a mesa.')
    setConfirm(null)
    if (ok) navigate('/campaigns', { replace: true })
  }

  const handleRotate = async () => {
    await run(async () => {
      const out = await api.campaigns.rotateInvite(campaignId)
      setCampaign((prev) => (prev ? { ...prev, invite_code: out.invite_code } : prev))
      setCopyState('idle')
    }, 'Não foi possível trocar o código.')
    setConfirm(null)
  }

  const handleRemoveMember = async () => {
    const target = removeTarget
    if (!target) return
    await run(async () => {
      await api.campaigns.removeMember(campaignId, target.user_id)
      setCampaign(await api.campaigns.get(campaignId))
    }, 'Não foi possível remover o jogador.')
    setConfirm(null)
    setRemoveTarget(null)
  }

  const handleCopy = async () => {
    if (!campaign?.invite_code) return
    try {
      await navigator.clipboard.writeText(formatInviteCode(campaign.invite_code))
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  const openEdit = () => {
    if (!campaign) return
    setEditName(campaign.name)
    setEditDescription(campaign.description)
    setEditError(null)
    setEditOpen(true)
  }

  const handleSaveEdit = async () => {
    const name = editName.trim()
    if (name.length < 3 || name.length > 60) {
      setEditError('O nome da mesa precisa ter de 3 a 60 caracteres.')
      return
    }
    setEditError(null)
    const ok = await patch({ name, description: editDescription.trim() }, 'Não foi possível salvar a mesa.')
    if (ok) setEditOpen(false)
  }

  const openLink = async () => {
    setLinkError(null)
    setLinkOpen(true)
    if (mySheets === null) {
      try {
        setMySheets(await api.sheets.list())
      } catch (err) {
        if (handleAuthError(err)) return
        setLinkError(err instanceof ApiError ? err.message : 'Não foi possível carregar suas fichas.')
      }
    } else {
      // Atualiza em segundo plano para refletir vínculos feitos em outra aba.
      api.sheets.list().then(setMySheets).catch(() => undefined)
    }
  }

  const handleLinkSheet = async (sheetId: string) => {
    setLinkError(null)
    const ok = await run(async () => {
      setCampaign(await api.campaigns.setMySheet(campaignId, sheetId))
    }, 'Não foi possível vincular a ficha.')
    if (ok) setLinkOpen(false)
  }

  /** Sem ficha nenhuma: cria uma em branco, vincula a esta mesa e abre para preencher. */
  const handleCreateAndLink = async () => {
    setLinkError(null)
    await run(async () => {
      const created = await api.sheets.create()
      await api.campaigns.setMySheet(campaignId, created.id)
      navigate(`/sheets/${created.id}`)
    }, 'Não foi possível criar a ficha.')
  }

  const handleUnlink = async () => {
    await run(async () => {
      setCampaign(await api.campaigns.setMySheet(campaignId, null))
    }, 'Não foi possível desvincular a ficha.')
  }

  const isGm = campaign?.role === 'gm'
  const mine = campaign?.members.find((m) => m.user_id === user?.id)
  // O mestre só ganha cartão se tiver ficha vinculada (nem todo mestre joga). Jogador sem ficha continua aparecendo.
  const gmMember = campaign?.members.find((m) => m.role === 'gm')
  const visibleMembers = (campaign?.members ?? []).filter((m) => m.role !== 'gm' || m.sheet !== null)
  const mySheetName = mine?.sheet?.name.trim() || (campaign?.my_sheet_id ? 'Personagem sem nome' : '')

  const shell = (children: ReactNode) => (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col">
      <SuburbanNightBackdrop variant="list" />
      <AppNav active="campaigns" />
      <main className="relative z-10 flex-1 flex flex-col max-w-[1464px] w-full mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>
    </div>
  )

  if (notFound) {
    return shell(
      <div className="flex-1 flex items-center justify-center py-6">
        <div
          data-testid="campaign-not-found"
          className="relative kob-paper-sheet rounded-xl p-6 sm:p-10 text-center max-w-xl w-full kob-rise-in"
        >
          <div
            className="kob-tape absolute -top-3 left-1/2 -translate-x-1/2 w-28 h-6 rotate-1 rounded-[2px]"
            aria-hidden="true"
          />
          <h1 className="font-display text-3xl uppercase tracking-wide text-ink">
            Mesa não encontrada
          </h1>
          <p className="mt-2 text-[15px] text-muted leading-relaxed">
            Ela não existe mais ou você não faz parte dela.
          </p>
          <Link
            to="/campaigns"
            className="mt-6 min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 rounded-lg border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] font-display text-xl uppercase tracking-wide text-ink shadow-[3px_3px_0_#17111F] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            Voltar às mesas
          </Link>
        </div>
      </div>,
    )
  }

  if (loading && !campaign) {
    return shell(
      <div className="py-16 flex items-center justify-center gap-3 text-[#C7AFE8]">
        <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
        <span className="text-base font-medium">Carregando mesa...</span>
      </div>,
    )
  }

  if (!campaign) {
    return shell(
      <div role="alert" className="flex items-start gap-2.5 rounded-lg border-2 border-[#EF5B5B] bg-[#3B1528] px-4 py-3 text-[15px] font-medium text-[#FDECEB]">
        <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-[#EF5B5B]" aria-hidden="true" />
        <span>{loadError ?? 'Não foi possível carregar a mesa.'}</span>
      </div>,
    )
  }

  const linkedHere = campaign.my_sheet_id
  const inviteText = campaign.invite_code ? formatInviteCode(campaign.invite_code) : ''

  return (
    <>
      {shell(
        <>
          <Link
            to="/campaigns"
            data-testid="campaign-back"
            className="mb-4 min-h-[44px] self-start inline-flex items-center gap-2 text-[15px] font-semibold text-[#C7AFE8] hover:text-[#F3EADB] focus-visible:outline-2 focus-visible:outline-[#F2C230]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            Minhas Mesas
          </Link>

          <div className="mb-6 flex flex-col gap-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 min-w-0">
                <h1
                  data-testid="campaign-title"
                  className="font-display text-4xl sm:text-6xl uppercase tracking-wide text-[#FFFDF7] kob-title-shadow kob-title-in leading-none break-words min-w-0"
                >
                  {campaign.name}
                </h1>
                <span
                  data-testid="campaign-role"
                  data-role={campaign.role}
                  className="inline-flex items-center rounded-full border-2 border-line bg-[#F2C230] px-2.5 py-0.5 text-sm font-bold text-ink"
                >
                  {isGm ? 'Mestre' : 'Jogador'}
                </span>
                {!isGm && gmMember && !gmMember.sheet && (
                  <span
                    data-testid="campaign-gm-name"
                    className="inline-flex items-center rounded-full border-2 border-[#6B3FA0] bg-[#1B0F2E] px-2.5 py-0.5 text-sm font-semibold text-[#F3EADB] max-w-full"
                  >
                    <span className="truncate">Mestre: {gmMember.username}</span>
                  </span>
                )}
                {campaign.archived && (
                  <span
                    data-testid="campaign-archived"
                    className="inline-flex items-center rounded-full border-2 border-line bg-rule px-2.5 py-0.5 text-sm font-bold text-ink"
                  >
                    Arquivada
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                <Link
                  to={`/campaigns/${campaign.id}/quadro`}
                  data-testid="campaign-board"
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border-2 border-line bg-[#3FB5A8] hover:bg-[#2F9E91] text-[15px] font-bold text-ink shadow-[3px_3px_0_#11081F] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                >
                  <Pin className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">Quadro de investigação</span>
                </Link>
                {isGm && (
                  <Link
                    to={`/campaigns/${campaign.id}/escudo`}
                    data-testid="campaign-gm-screen"
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] text-[15px] font-bold text-ink shadow-[3px_3px_0_#11081F] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                  >
                    <Shield className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="whitespace-nowrap">Escudo do mestre</span>
                  </Link>
                )}
                <button
                  type="button"
                  data-testid="campaign-safety-open"
                  onClick={() => setSafetyOpen(true)}
                  className={`${BTN_SECONDARY} shrink-0`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0 text-[#3FB5A8]" aria-hidden="true" />
                  <span className="whitespace-nowrap">Linhas e véus</span>
                </button>
              </div>
            </div>
            {campaign.description.trim() && (
              <p className="max-w-3xl text-[15px] leading-relaxed text-[#C7AFE8] whitespace-pre-line break-words">
                {campaign.description}
              </p>
            )}
          </div>

          {campaign.archived && (
            <div
              role="status"
              className="mb-6 rounded-lg border-2 border-rule bg-[#26153F] px-4 py-3 text-[15px] font-medium text-[#F3EADB]"
            >
              Esta mesa está arquivada: ninguém novo entra e as fichas vinculadas não mudam.
            </div>
          )}

          {(actionError || loadError) && (
            <div
              role="alert"
              className="mb-6 flex items-start gap-2.5 rounded-lg border-2 border-[#EF5B5B] bg-[#3B1528] px-4 py-3 text-[15px] font-medium text-[#FDECEB]"
            >
              <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-[#EF5B5B]" aria-hidden="true" />
              <span>{actionError ?? loadError}</span>
            </div>
          )}

          <section aria-label="Minha ficha" className="mb-6 flex flex-wrap items-center gap-3 kob-rise-in">
            <p className="text-[15px] font-semibold text-[#C7AFE8] min-w-0 break-words">
              {linkedHere ? `Minha ficha: ${mySheetName}` : 'Você ainda não vinculou uma ficha.'}
            </p>
            {linkedHere && (
              <Link
                to={`/sheets/${linkedHere}`}
                state={{ from: `/campaigns/${campaign.id}` }}
                data-testid="my-sheet-open"
                className={BTN_SECONDARY}
              >
                Abrir minha ficha
              </Link>
            )}
            {!campaign.archived && (
              <>
                <button
                  type="button"
                  data-testid="my-sheet-link"
                  disabled={busy}
                  onClick={() => void openLink()}
                  className={BTN_SECONDARY}
                >
                  <Link2 className="w-4 h-4 text-[#3FB5A8]" aria-hidden="true" />
                  <span>{linkedHere ? 'Trocar ficha' : 'Vincular ficha'}</span>
                </button>
                {linkedHere && (
                  <button
                    type="button"
                    data-testid="my-sheet-unlink"
                    disabled={busy}
                    onClick={() => void handleUnlink()}
                    className={BTN_SECONDARY}
                  >
                    <Link2Off className="w-4 h-4 text-[#C7AFE8]" aria-hidden="true" />
                    <span>Desvincular</span>
                  </button>
                )}
              </>
            )}
          </section>

          {isGm && (
            <section
              data-testid="invite-box"
              aria-label="Convite"
              className="mb-6 rounded-xl border-2 border-[#6B3FA0] bg-[#1B0F2E]/80 p-4 kob-rise-in"
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-[#C7AFE8]">
                    Código de convite {campaign.invite_enabled ? '' : '(desligado)'}
                  </p>
                  <p
                    data-testid="invite-code"
                    className={`kob-invite-code text-3xl font-bold ${
                      campaign.invite_enabled ? 'text-[#F2C230]' : 'text-[#8F78B3] line-through'
                    }`}
                  >
                    {inviteText}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 sm:ml-auto">
                  <button
                    type="button"
                    data-testid="invite-copy"
                    disabled={busy}
                    onClick={() => void handleCopy()}
                    className={BTN_SECONDARY}
                  >
                    <Copy className="w-4 h-4 text-[#3FB5A8]" aria-hidden="true" />
                    <span>{copyState === 'copied' ? 'Copiado' : 'Copiar'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="invite-toggle"
                    data-enabled={campaign.invite_enabled ? 'true' : 'false'}
                    disabled={busy}
                    onClick={() =>
                      void patch(
                        { invite_enabled: !campaign.invite_enabled },
                        'Não foi possível mudar o convite.',
                      )
                    }
                    className={BTN_SECONDARY}
                  >
                    <KeyRound className="w-4 h-4 text-[#C7AFE8]" aria-hidden="true" />
                    <span>{campaign.invite_enabled ? 'Desligar convite' : 'Ligar convite'}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="invite-rotate"
                    disabled={busy}
                    onClick={() => setConfirm('rotate')}
                    className={BTN_SECONDARY}
                  >
                    <RefreshCw className="w-4 h-4 text-[#C7AFE8]" aria-hidden="true" />
                    <span>Trocar código</span>
                  </button>
                </div>
              </div>
              {copyState === 'failed' && (
                <p role="status" className="mt-2 text-sm font-semibold text-[#FF9C9C]">
                  Não deu para copiar sozinho. Selecione o código acima e copie à mão.
                </p>
              )}
            </section>
          )}

          <div className="flex flex-col gap-6 min-[70rem]:grid min-[70rem]:grid-cols-[minmax(0,1fr)_22rem] min-w-0">
            {/* Painel acompanha a altura do bloco de membros e rola por dentro. */}
            <section
              aria-labelledby="campaign-rolls-heading"
              className="relative min-w-0 order-1 min-[70rem]:order-2 min-[70rem]:min-h-[16rem]"
            >
              <GmRollFeed headingId="campaign-rolls-heading" rolls={rolls} animatedIds={animatedIds} />
            </section>

            <section aria-label="Membros" className="min-w-0 order-2 min-[70rem]:order-1">
              {visibleMembers.length === 0 && (
                <p data-testid="campaign-members-empty" className="text-base font-medium text-[#C7AFE8]">
                  Ainda não há jogadores nesta mesa. Passe o código de convite para a turma.
                </p>
              )}
              <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 min-[70rem]:grid-cols-2 min-[88rem]:grid-cols-3 gap-6 list-none p-0 m-0">
                {visibleMembers.map((member, index) => (
                  <li key={member.user_id} className="min-w-0">
                    <MemberCard
                      member={member}
                      index={index}
                      openSheetTo={
                        isGm && !campaign.archived && member.sheet?.id !== campaign.my_sheet_id
                          ? `/campaigns/${campaign.id}/sheets`
                          : undefined
                      }
                      ownSheetTo={
                        member.sheet && member.sheet.id === campaign.my_sheet_id
                          ? `/sheets/${encodeURIComponent(member.sheet.id)}`
                          : undefined
                      }
                      ownSheetFrom={`/campaigns/${campaign.id}`}
                      canRemove={isGm === true}
                      removeDisabled={busy}
                      onRemove={(m) => {
                        setRemoveTarget(m)
                        setConfirm('remove')
                      }}
                    />
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section aria-label="Ações da mesa" className="mt-10 flex flex-wrap gap-3">
            {isGm ? (
              <>
                <button
                  type="button"
                  data-testid="campaign-edit"
                  disabled={busy}
                  onClick={openEdit}
                  className={BTN_SECONDARY}
                >
                  <Pencil className="w-4 h-4 text-[#3FB5A8]" aria-hidden="true" />
                  <span>Editar mesa</span>
                </button>
                <button
                  type="button"
                  data-testid="campaign-archive"
                  data-archived={campaign.archived ? 'true' : 'false'}
                  disabled={busy}
                  onClick={() =>
                    void patch(
                      { archived: !campaign.archived },
                      'Não foi possível mudar o arquivamento.',
                    )
                  }
                  className={BTN_SECONDARY}
                >
                  {campaign.archived ? (
                    <ArchiveRestore className="w-4 h-4 text-[#C7AFE8]" aria-hidden="true" />
                  ) : (
                    <Archive className="w-4 h-4 text-[#C7AFE8]" aria-hidden="true" />
                  )}
                  <span>{campaign.archived ? 'Desarquivar' : 'Arquivar'}</span>
                </button>
                <button
                  type="button"
                  data-testid="campaign-delete"
                  disabled={busy}
                  onClick={() => setConfirm('delete')}
                  className={BTN_DANGER}
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                  <span>Apagar mesa</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                data-testid="campaign-leave"
                disabled={busy}
                onClick={() => setConfirm('leave')}
                className={BTN_DANGER}
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sair da mesa</span>
              </button>
            )}
          </section>
        </>,
      )}

      {confirm === 'leave' && (
        <ConfirmDialog
          titleId="campaign-leave-title"
          title="Sair da mesa?"
          testId="campaign-leave-dialog"
          actions={[
            { label: 'Cancelar', tone: 'neutral', disabled: busy, onClick: () => setConfirm(null) },
            {
              label: busy ? 'Saindo...' : 'Sair',
              tone: 'danger',
              disabled: busy,
              testId: 'campaign-leave-confirm',
              onClick: () => void handleLeave(),
            },
          ]}
        >
          Sua ficha continua com você, só deixa de estar vinculada à mesa{' '}
          <strong className="text-ink">{campaign.name}</strong>.
        </ConfirmDialog>
      )}

      {confirm === 'rotate' && (
        <ConfirmDialog
          titleId="invite-rotate-title"
          title="Trocar o código?"
          testId="invite-rotate-dialog"
          actions={[
            { label: 'Cancelar', tone: 'neutral', disabled: busy, onClick: () => setConfirm(null) },
            {
              label: busy ? 'Trocando...' : 'Trocar código',
              tone: 'danger',
              disabled: busy,
              testId: 'invite-rotate-confirm',
              onClick: () => void handleRotate(),
            },
          ]}
        >
          O código atual deixa de valer na hora. Quem já está na mesa continua nela.
        </ConfirmDialog>
      )}

      {confirm === 'delete' && (
        <ConfirmDialog
          titleId="campaign-delete-title"
          title="Apagar a mesa?"
          testId="campaign-delete-dialog"
          actions={[
            { label: 'Cancelar', tone: 'neutral', disabled: busy, onClick: () => setConfirm(null) },
            {
              label: busy ? 'Apagando...' : 'Apagar mesa',
              tone: 'danger',
              disabled: busy,
              testId: 'campaign-delete-confirm',
              onClick: () => void handleDelete(),
            },
          ]}
        >
          A mesa <strong className="text-ink">{campaign.name}</strong> some para todos. Nenhuma
          ficha é apagada: elas só deixam de estar vinculadas.
        </ConfirmDialog>
      )}

      {confirm === 'remove' && removeTarget && (
        <ConfirmDialog
          titleId="member-remove-title"
          title="Remover jogador?"
          testId="member-remove-dialog"
          actions={[
            {
              label: 'Cancelar',
              tone: 'neutral',
              disabled: busy,
              onClick: () => {
                setConfirm(null)
                setRemoveTarget(null)
              },
            },
            {
              label: busy ? 'Removendo...' : 'Remover',
              tone: 'danger',
              disabled: busy,
              testId: 'member-remove-confirm',
              onClick: () => void handleRemoveMember(),
            },
          ]}
        >
          <strong className="text-ink">{removeTarget.username}</strong> sai da mesa e a ficha dele
          é desvinculada, sem ser apagada.
        </ConfirmDialog>
      )}

      {editOpen && (
        <MenuDialog
          kicker="Ajustes da mesa"
          title="Editar mesa"
          testId="campaign-edit-dialog"
          widthClass="max-w-lg"
          onClose={() => {
            if (!busy) setEditOpen(false)
          }}
          footer={
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditOpen(false)}
                className="min-h-[44px] grow basis-[8rem] px-3 py-2 rounded-lg border-2 border-line bg-card hover:bg-well disabled:opacity-60 text-[15px] font-bold text-ink cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                data-testid="campaign-edit-save"
                disabled={busy}
                onClick={() => void handleSaveEdit()}
                className="min-h-[44px] grow basis-[8rem] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 text-[15px] font-bold text-ink cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{busy ? 'Salvando...' : 'Salvar'}</span>
              </button>
            </div>
          }
        >
          <form
            className="p-4 flex flex-col gap-4"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              void handleSaveEdit()
            }}
          >
            <div>
              <label htmlFor="campaign-edit-name" className="block text-sm font-bold text-muted mb-1">
                Nome da mesa (3 a 60 caracteres)
              </label>
              <input
                id="campaign-edit-name"
                data-testid="campaign-edit-name"
                data-autofocus
                type="text"
                maxLength={60}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border-2 border-line bg-card px-3 py-2 text-[15px] text-ink focus-visible:outline-2 focus-visible:outline-grape"
              />
            </div>
            <div>
              <label
                htmlFor="campaign-edit-description"
                className="block text-sm font-bold text-muted mb-1"
              >
                Descrição (até 500 caracteres)
              </label>
              <textarea
                id="campaign-edit-description"
                data-testid="campaign-edit-description"
                rows={4}
                maxLength={500}
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full resize-y rounded-lg border-2 border-line bg-card px-3 py-2 text-[15px] text-ink focus-visible:outline-2 focus-visible:outline-grape"
              />
            </div>
            {(editError || actionError) && (
              <p role="alert" className="text-sm font-semibold text-cherry">
                {editError ?? actionError}
              </p>
            )}
          </form>
        </MenuDialog>
      )}

      {safetyOpen && (
        <SafetyDialog
          text={campaign.lines_and_veils}
          canEdit={isGm === true && !campaign.archived}
          busy={busy}
          error={actionError}
          onSave={(text) => patch({ lines_and_veils: text }, 'Não foi possível salvar as linhas e véus.')}
          onClose={() => setSafetyOpen(false)}
        />
      )}

      {linkOpen && (
        <MenuDialog
          kicker="Quem vai pedalar?"
          title={linkedHere ? 'Trocar ficha' : 'Vincular ficha'}
          testId="link-sheet-dialog"
          widthClass="max-w-lg"
          onClose={() => {
            if (!busy) setLinkOpen(false)
          }}
        >
          <div className="p-4">
            {mySheets === null && !linkError ? (
              <div className="py-6 flex items-center justify-center gap-3 text-muted">
                <Loader2 className="w-5 h-5 animate-spin text-grape" aria-hidden="true" />
                <span className="text-[15px] font-medium">Carregando fichas...</span>
              </div>
            ) : mySheets !== null && mySheets.length === 0 ? (
              <div className="flex flex-col items-start gap-3">
                <p className="m-0 text-[15px] text-muted">
                  Você ainda não tem fichas. Crie uma agora: ela já entra nesta mesa e abre para você preencher.
                </p>
                <button
                  type="button"
                  data-testid="link-sheet-create"
                  disabled={busy}
                  onClick={() => void handleCreateAndLink()}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border-2 border-line bg-[#F2C230] hover:bg-[#E5B320] px-4 py-2 font-display text-lg uppercase tracking-wide text-ink shadow-[2px_2px_0_#17111F] disabled:opacity-60 cursor-pointer"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{busy ? 'Criando...' : 'Criar ficha'}</span>
                </button>
              </div>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {(mySheets ?? []).map((s) => {
                  const elsewhere = s.campaign_id !== null && s.campaign_id !== campaign.id
                  const current = s.id === linkedHere
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        data-testid="link-sheet-option"
                        data-sheet-id={s.id}
                        disabled={busy || elsewhere || current}
                        onClick={() => void handleLinkSheet(s.id)}
                        className="min-h-[52px] w-full flex flex-col items-start justify-center rounded-lg border-2 border-line bg-card px-3 py-2 text-left hover:bg-well disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-grape"
                      >
                        <span className="font-display text-lg uppercase tracking-wide text-ink leading-tight break-words">
                          {s.name.trim() || 'Personagem sem nome'}
                        </span>
                        <span className="text-xs font-semibold text-subtle break-words">
                          {current
                            ? 'Vinculada a esta mesa'
                            : elsewhere
                              ? `Já está na mesa ${s.campaign_name ?? 'outra mesa'}`
                              : s.archetype.trim() || 'Tropo livre'}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
            {(linkError || actionError) && (
              <p role="alert" className="mt-3 text-sm font-semibold text-cherry">
                {linkError ?? actionError}
              </p>
            )}
          </div>
        </MenuDialog>
      )}
    </>
  )
}
