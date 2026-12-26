import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent as ReactClipboardEvent,
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Bandage,
  Camera,
  Check,
  ChevronDown,
  Download,
  FileJson,
  Loader2,
  Minus,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react'
import { AutoTextarea } from '../../components/AutoTextarea'
import { api, ApiError } from '../../lib/api'
import { clearDraft, loadDraft, saveDraft, type SheetDraft } from '../../lib/draft'
import { DEFAULT_INTIMACY_RULES, sanitizeIntimacy } from '../../lib/intimacy'
import { buildExportPayload, downloadJsonFile, normalizeSheetData } from '../../lib/export'
import { fetchImageAsDataUrl } from '../../lib/image'
import { useBump } from '../../lib/motion'
import type { SheetOut } from '../../types/api'
import type { CampaignOut, CampaignSheetOption } from '../../types/campaign'
import type { Presets } from '../../types/presets'
import {
  AGE_GROUP_LABELS,
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  createBlankSheetData,
  DEFAULT_INTIMACY_EMPTY_LABEL,
  DEFAULT_INTIMACY_OPTIONS,
  formatConsentSummary,
  injuryPenalties,
  type AgeGroupId,
  type AttributeId,
  type DieType,
  type Identity,
  type Injury,
  type SheetData,
} from '../../types/sheet'
import { useAuth } from '../auth/AuthContext'
import { blobToDataUrl } from '../guest/guestSheet'
import { usePageTitle } from '../../lib/title'
import { ArchetypeMenu } from './components/ArchetypeMenu'
import { ConfirmDialog } from './components/ConfirmDialog'
import { BackpackTab } from './components/BackpackTab'
import { ConsentModal } from './components/ConsentModal'
import { DetailsTab } from './components/DetailsTab'
import { InjuriesCard } from './components/InjuriesCard'
import { InjuryDialog } from './components/InjuryDialog'
import { NotebookTab } from './components/NotebookTab'
import { NotebookPrintView } from './components/NotebookPrintView'
import { PortraitCropDialog } from './components/PortraitCropDialog'
import { PrintSheetView } from './components/PrintSheetView'
import { useSessionChoice } from '../../lib/sessionChoice'
import { RelationshipsTab } from './components/RelationshipsTab'
import { StrengthMenu } from './components/StrengthMenu'
import { TokenButton, type TokenFx } from './components/TokenButton'
import { DiePickerPopover } from './dice/DiePickerPopover'
import { DiceModeToggle, type DiceMode } from './dice/DiceModeToggle'
import { DiceRollStack } from './dice/DiceRollStack'
import { PolyhedralDie } from './dice/PolyhedralDie'
import { rollExploding, type DiceRoll } from './dice/roll'
import {
  ConsentBlockIcon,
  SuburbanNightBackdrop,
  TabBackpackIcon,
  TabDetailsIcon,
  TabNotebookIcon,
  TabRelationshipsIcon,
  TabSheetIcon,
  TokenBlockIcon,
} from './icons/KobIcons'
import { changedSince, countFilled, createInitialEditorState, findAgeStrength, nextFill, sheetReducer } from './sheetReducer'
import { properName } from '../../lib/text'

type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error'
type ActiveTab = 'details' | 'backpack' | 'relationships' | 'notebook'
type MobileView = 'sheet' | ActiveTab

const ACTIVE_TABS: readonly ActiveTab[] = ['details', 'backpack', 'relationships', 'notebook']
const MOBILE_VIEWS: readonly MobileView[] = ['sheet', ...ACTIVE_TABS]

/** Fonte de dados do editor. Sem ela, é o editor do dono (rotas de /api/sheets). O mestre passa a dele. */
export interface SheetSource {
  sheetId: string
  get: () => Promise<SheetOut>
  update: (version: number, data: SheetData) => Promise<SheetOut>
  /** Presente só na edição pelo mestre: faixa no alto, sem trocar retrato, volta para a mesa ou para o escudo. */
  gm?: { campaignId: number; ownerUsername: string; backTo: string; backLabel: 'Mesa' | 'Escudo' }
  /** Ficha de convidado: tudo em memória, nenhuma chamada de gravação. */
  guest?: boolean
  /** Presets lidos pela própria fonte (o convidado reaproveita a leitura que monta a ficha inicial). */
  presets?: () => Promise<Presets | null>
  /** Mesa já lida por quem abriu a ficha: dispensa buscar a mesma mesa de novo. */
  campaign?: CampaignOut
}

export function SheetPage({ source }: { source?: SheetSource } = {}) {
  const params = useParams<{ id: string }>()
  const id = source ? source.sheetId : params.id
  const gm = source?.gm ?? null
  const guest = source?.guest === true
  const location = useLocation()
  const fromState = (location.state as { from?: unknown } | null)?.from
  // Origem enviada pela página da mesa; só caminho interno de mesa vale, senão volta ao anuário.
  const origin =
    typeof fromState === 'string' && fromState.startsWith('/campaigns/') && !/[\s?#\\]/.test(fromState) ? fromState : null
  const backTo = guest ? '/' : gm ? gm.backTo : (origin ?? '/')
  const backLabel = guest ? 'Início' : gm ? gm.backLabel : origin ? 'Mesa' : 'Anuário'
  const navigate = useNavigate()
  const { clearSession } = useAuth()

  const [state, dispatch] = useReducer(sheetReducer, undefined, createInitialEditorState)
  usePageTitle(state.data.identity.name || (guest ? 'Ficha de convidado' : 'Ficha'))
  const [presets, setPresets] = useState<Presets | null>(null)
  const [portraitUrl, setPortraitUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [sheetCampaign, setSheetCampaign] = useState<{ id: number; name: string } | null>(null)
  const [campaignSheets, setCampaignSheets] = useState<CampaignSheetOption[]>([])

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null)
  // A guia aberta (e a visão do celular) sobrevive a recarregar a página.
  const [activeTab, setActiveTab] = useSessionChoice<ActiveTab>(id ? `kob:sheet-tab:${id}` : null, ACTIVE_TABS, 'details')
  const [mobileView, setMobileView] = useSessionChoice<MobileView>(id ? `kob:sheet-view:${id}` : null, MOBILE_VIEWS, 'sheet')
  const [tokenFx, setTokenFx] = useState<Record<number, TokenFx>>({})
  const [savePulse, setSavePulse] = useState(0)

  const [exportOpen, setExportOpen] = useState(false)
  const [consentOpen, setConsentOpen] = useState(false)
  const [pickerAttr, setPickerAttr] = useState<AttributeId | null>(null)
  const [diceMode, setDiceMode] = useState<DiceMode>('edit')
  const [rolls, setRolls] = useState<DiceRoll[]>([])
  const [attrRollSeq, setAttrRollSeq] = useState<Partial<Record<AttributeId, number>>>({})
  const rollSeqRef = useRef(0)
  const [cropFile, setCropFile] = useState<File | null>(null)
  const [cropOpenSeq, setCropOpenSeq] = useState(0)
  const [uploadingPortrait, setUploadingPortrait] = useState(false)
  const [portraitError, setPortraitError] = useState<string | null>(null)

  const [draftNotice, setDraftNotice] = useState<string | null>(null)
  const [staleDraftPrompt, setStaleDraftPrompt] = useState<SheetDraft | null>(null)
  const [conflictVersion, setConflictVersion] = useState<number | null>(null)
  const [archetypeMenuOpen, setArchetypeMenuOpen] = useState(false)
  const [strengthMenuOpen, setStrengthMenuOpen] = useState(false)
  const [injuryModal, setInjuryModal] = useState<{ open: boolean; editing: Injury | null }>({
    open: false,
    editing: null,
  })
  const [consentAdjusted, setConsentAdjusted] = useState<string | null>(null)
  const [ageEditing, setAgeEditing] = useState(false)
  const [ageNotice, setAgeNotice] = useState<string | null>(null)
  const ageDebounce = useRef<number | null>(null)
  const ageNoticeTimer = useRef<number | null>(null)
  const ageDirtyWhileFocusedRef = useRef(false)
  const ageGroupBoxRef = useRef<HTMLDivElement | null>(null)
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)
  const [leaveSaving, setLeaveSaving] = useState(false)
  // Convidado: destino do aviso de saída (Início ou Criar conta) e confirmação de "Começar do zero".
  const [guestLeaveTo, setGuestLeaveTo] = useState<string>('/')
  const [guestResetOpen, setGuestResetOpen] = useState(false)
  // Convidado: o retrato fica só na memória (Blob + URL local, revogada ao trocar, remover e sair).
  const guestPortraitRef = useRef<{ blob: Blob; url: string } | null>(null)
  const [isMobileView, setIsMobileView] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 1023px)').matches : false,
  )

  const portraitInputRef = useRef<HTMLInputElement | null>(null)
  const exportMenuRef = useRef<HTMLDivElement | null>(null)
  const stateRef = useRef(state)
  stateRef.current = state
  const intimacyRules = presets?.intimacy_rules ?? DEFAULT_INTIMACY_RULES
  const rulesRef = useRef(intimacyRules)
  rulesRef.current = intimacyRules

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 1023px)')
    const onChange = (ev: MediaQueryListEvent) => setIsMobileView(ev.matches)
    setIsMobileView(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Load sheet and presets
  useEffect(() => {
    if (!id) return
    let cancelled = false

    async function load() {
      setLoading(true)
      setLoadError(null)
      try {
        const [sheetOut, presetsOut] = await Promise.all([
          source ? source.get() : api.sheets.get(id!),
          source?.presets ? source.presets() : api.presets.get().catch(() => null),
        ])
        if (cancelled) return

        const loadRules = presetsOut?.intimacy_rules ?? DEFAULT_INTIMACY_RULES
        const serverData = normalizeSheetData(sheetOut.data, loadRules)
        // Modo inicial decidido uma única vez ao terminar de abrir a ficha.
        const initDiceMode = (loadedData: SheetData) => {
          const allHaveDice = ATTRIBUTE_ORDER.every((attrId) => loadedData.attributes[attrId].die !== null)
          setDiceMode(allHaveDice ? 'roll' : 'edit')
          setRolls([])
          setAttrRollSeq({})
        }
        setPresets(presetsOut)
        setPortraitUrl(sheetOut.portrait_url)
        setSheetCampaign(
          sheetOut.campaign_id !== null
            ? { id: sheetOut.campaign_id, name: sheetOut.campaign_name ?? 'Mesa' }
            : null,
        )
        setCampaignSheets([])
        if (source?.guest) {
          // Convidado: sem mesa e sem rascunho local; a ficha inicial entra limpa.
          dispatch({ type: 'LOAD', data: serverData, version: sheetOut.version, dirty: false })
          initDiceMode(serverData)
          setSaveStatus('saved')
          return
        }
        if (sheetOut.campaign_id !== null) {
          const showCampaignSheets = (c: CampaignOut) =>
            setCampaignSheets(
              c.members.flatMap((m) =>
                m.sheet && m.sheet.id !== sheetOut.id ? [{ ...m.sheet, owner_username: m.username }] : [],
              ),
            )
          if (source?.campaign?.id === sheetOut.campaign_id) {
            showCampaignSheets(source.campaign)
          } else {
            api.campaigns
              .get(sheetOut.campaign_id)
              .then((c) => {
                if (!cancelled) showCampaignSheets(c)
              })
              .catch(() => undefined)
          }
        }

        const draft = loadDraft(id!)
        if (draft) {
          const normalizedDraft = normalizeSheetData(draft.data, loadRules)
          const differs = JSON.stringify(normalizedDraft) !== JSON.stringify(serverData)
          if (!differs) {
            clearDraft(id!)
            dispatch({ type: 'LOAD', data: serverData, version: sheetOut.version, dirty: false })
            initDiceMode(serverData)
            setSaveStatus('saved')
          } else if (draft.base_version === sheetOut.version) {
            dispatch({ type: 'LOAD', data: normalizedDraft, version: sheetOut.version, dirty: true })
            initDiceMode(normalizedDraft)
            setSaveStatus('dirty')
            setDraftNotice('Rascunho local restaurado')
          } else if (draft.base_version < sheetOut.version) {
            dispatch({ type: 'LOAD', data: serverData, version: sheetOut.version, dirty: false })
            initDiceMode(serverData)
            setSaveStatus('saved')
            setStaleDraftPrompt({ ...draft, data: normalizedDraft })
          } else {
            dispatch({ type: 'LOAD', data: serverData, version: sheetOut.version, dirty: false })
            initDiceMode(serverData)
            setSaveStatus('saved')
          }
        } else {
          dispatch({ type: 'LOAD', data: serverData, version: sheetOut.version, dirty: false })
          initDiceMode(serverData)
          setSaveStatus('saved')
        }
      } catch (err) {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 401 && !source?.guest) {
          clearSession()
          navigate('/login', { replace: true })
          return
        }
        setLoadError(
          err instanceof ApiError
            ? err.message
            : 'Não foi possível carregar esta ficha.',
        )
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [id, source, clearSession, navigate])

  useEffect(() => {
    if (state.dirty && saveStatus === 'saved') {
      setSaveStatus('dirty')
    }
  }, [state.dirty, saveStatus])

  // Debounced localStorage draft (~1s)
  useEffect(() => {
    // Convidado: nada vai para o localStorage.
    if (guest || !id || loading || !state.dirty) return
    const timer = window.setTimeout(() => {
      saveDraft(id, state.version, state.data)
    }, 950)
    return () => window.clearTimeout(timer)
  }, [guest, id, loading, state.dirty, state.version, state.data])

  // Convidado: revoga a URL local do retrato ao sair da página.
  useEffect(
    () => () => {
      if (guestPortraitRef.current) URL.revokeObjectURL(guestPortraitRef.current.url)
      guestPortraitRef.current = null
    },
    [],
  )

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (stateRef.current.dirty) {
        e.preventDefault()
      }
    }
    window.addEventListener('beforeunload', handler)
    return () => window.removeEventListener('beforeunload', handler)
  }, [])

  useEffect(() => {
    if (!exportOpen) return
    const onDocClick = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [exportOpen])

  /** `true` só quando tudo o que está na ficha foi salvo; com edição no meio do caminho, devolve `false`. */
  const handleSave = useCallback(
    async (overrideVersion?: number): Promise<boolean> => {
      // Convidado não salva: não há para onde mandar (nem servidor, nem rascunho local).
      if (!id || source?.guest) return false
      const targetVersion = overrideVersion ?? stateRef.current.version
      setSaveStatus('saving')
      setSaveErrorMsg(null)
      try {
        // Nunca envia intimidade fora da regra (o servidor responde 422).
        let toSave = stateRef.current.data
        const fixedIntimacy = sanitizeIntimacy(
          toSave.consent.intimacy,
          rulesRef.current,
          toSave.identity.age_group,
          toSave.identity.age,
        )
        if (fixedIntimacy.length !== toSave.consent.intimacy.length) {
          toSave = { ...toSave, consent: { ...toSave.consent, intimacy: fixedIntimacy } }
          dispatch({ type: 'UPDATE_CONSENT', patch: { intimacy: fixedIntimacy } })
        }
        // Salvar sem sair do campo do nome (Ctrl+S): o nome próprio é acertado aqui também.
        const fixedName = properName(toSave.identity.name)
        if (fixedName !== toSave.identity.name) {
          toSave = { ...toSave, identity: { ...toSave.identity, name: fixedName } }
          dispatch({ type: 'UPDATE_IDENTITY', patch: { name: fixedName } })
        }
        const updated = source
          ? await source.update(targetVersion, toSave)
          : await api.sheets.update(id, targetVersion, toSave)
        const normalized = normalizeSheetData(updated.data, rulesRef.current)
        const editedMeanwhile = changedSince(stateRef.current.data, toSave)
        dispatch({ type: 'MARK_SAVED', version: updated.version, data: normalized, sent: toSave })
        setDraftNotice(null)
        setConflictVersion(null)
        if (editedMeanwhile) {
          // O que foi escrito durante o salvamento continua na ficha, no rascunho local e por salvar.
          setSaveStatus('dirty')
          return false
        }
        clearDraft(id)
        setSaveStatus('saved')
        setSavePulse((n) => n + 1)
        return true
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearSession()
          navigate('/login', { replace: true })
          return false
        }
        if (err instanceof ApiError && err.status === 409 && err.code === 'version_conflict') {
          setConflictVersion(err.currentVersion ?? targetVersion + 1)
          setSaveStatus('error')
          setSaveErrorMsg(err.message)
          return false
        }
        setSaveStatus('error')
        setSaveErrorMsg(
          err instanceof ApiError ? err.message : 'Falha ao salvar a ficha.',
        )
        return false
      }
    },
    [id, source, clearSession, navigate],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        // Convidado: só impede o diálogo de salvar página do navegador.
        if (!guest) void handleSave()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSave, guest])

  const handleReloadFromServer = async () => {
    if (!id || guest) return
    try {
      const fresh = await (source ? source.get() : api.sheets.get(id))
      const normalized = normalizeSheetData(fresh.data, rulesRef.current)
      clearDraft(id)
      dispatch({ type: 'LOAD', data: normalized, version: fresh.version, dirty: false })
      setPortraitUrl(fresh.portrait_url)
      setConflictVersion(null)
      setDraftNotice(null)
      setSaveStatus('saved')
      setSaveErrorMsg(null)
    } catch (err) {
      setSaveErrorMsg(err instanceof ApiError ? err.message : 'Erro ao recarregar ficha.')
    }
  }

  // Idade ou faixa mudou: tira as opções de intimidade que deixaram de valer e avisa.
  // (Enquanto o campo de idade está sendo digitado, espera: "1" a caminho de "18" não pode apagar nada.)
  const { age: identityAge, age_group: identityAgeGroup } = state.data.identity
  const currentIntimacy = state.data.consent.intimacy
  useEffect(() => {
    if (ageEditing || loading) return
    const fixed = sanitizeIntimacy(currentIntimacy, intimacyRules, identityAgeGroup, identityAge)
    if (fixed.length === currentIntimacy.length) return
    const labels = (presets?.intimacy_options ?? DEFAULT_INTIMACY_OPTIONS)
      .filter((o) => currentIntimacy.includes(o.id) && !fixed.includes(o.id))
      .map((o) => o.label)
    dispatch({ type: 'UPDATE_CONSENT', patch: { intimacy: fixed } })
    setConsentAdjusted(
      `A idade ou a faixa mudou, então saiu da ficha: ${labels.join(', ')}. Essas opções não valem para a faixa atual.`,
    )
  }, [ageEditing, loading, currentIntimacy, intimacyRules, identityAgeGroup, identityAge, presets])

  const duplicateDice = useMemo(() => {
    const counts = new Map<DieType, number>()
    for (const attrId of ATTRIBUTE_ORDER) {
      const d = state.data.attributes[attrId].die
      if (d) counts.set(d, (counts.get(d) ?? 0) + 1)
    }
    const duplicated = new Set<AttributeId>()
    for (const attrId of ATTRIBUTE_ORDER) {
      const d = state.data.attributes[attrId].die
      if (d && (counts.get(d) ?? 0) > 1) {
        duplicated.add(attrId)
      }
    }
    return duplicated
  }, [state.data.attributes])

  const litTokensCount = useMemo(
    () => state.data.tokens.filter(Boolean).length,
    [state.data.tokens],
  )

  const penalties = useMemo(
    () => injuryPenalties(state.data.injuries),
    [state.data.injuries],
  )

  const intimacyOptions = presets?.intimacy_options ?? DEFAULT_INTIMACY_OPTIONS
  const intimacyEmptyLabel = presets?.intimacy_empty_label ?? DEFAULT_INTIMACY_EMPTY_LABEL

  const consentSummaryText = useMemo(
    () =>
      formatConsentSummary(
        state.data.consent.intimacy,
        intimacyOptions,
        intimacyEmptyLabel,
      ),
    [state.data.consent.intimacy, intimacyOptions, intimacyEmptyLabel],
  )

  const selectedAgeGroup = useMemo(() => {
    if (!presets || !state.data.identity.age_group) return null
    return presets.age_groups.find((g) => g.id === state.data.identity.age_group) ?? null
  }, [presets, state.data.identity.age_group])

  const selectedAgeGroupLabel =
    selectedAgeGroup?.label ??
    (state.data.identity.age_group ? AGE_GROUP_LABELS[state.data.identity.age_group] : null)

  // Ficha anterior à marca `age_group`: reconhece pelo nome o ponto forte que veio da idade e marca.
  const ageBonusGroup = state.data.identity.age_bonus_group
  useEffect(() => {
    if (!presets || !ageBonusGroup) return
    const found = findAgeStrength(state.data.strengths, ageBonusGroup, presets)
    if (found && found.age_group !== ageBonusGroup) dispatch({ type: 'TAG_AGE_STRENGTH', id: found.id, group: ageBonusGroup })
  }, [presets, ageBonusGroup, state.data.strengths])
  // Duas colunas encaixadas: cada cartão com a altura do próprio texto, sem vão embaixo dos curtos. A divisão só é
  // refeita quando a lista muda (não a cada letra digitada), para o campo em edição não trocar de coluna.
  const strengthIdsKey = state.data.strengths.map((st) => st.id).join('|')
  const strengthColumns = useMemo(() => {
    const cols: { st: (typeof state.data.strengths)[number]; i: number }[][] = [[], []]
    const height = [0, 0]
    state.data.strengths.forEach((st, i) => {
      // Na dúvida, esquerda: a direita só leva o cartão quando está claramente mais curta (mais de duas linhas).
      const c = height[0] - height[1] > 2 ? 1 : 0
      cols[c].push({ st, i })
      height[c] += 3 + Math.max(2, Math.ceil(st.description.length / 46))
    })
    return cols.map((col) => col.map((e) => e.i))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [strengthIdsKey])
  const chosenStrengths = state.data.strengths.filter((s) => !s.age_group).length
  // Passou de 2 escolhidos: o contador estremece uma vez (mesmo tremor da caixa da faixa de idade).
  const strengthCountRef = useRef<HTMLSpanElement | null>(null)
  const prevChosenStrengths = useRef(chosenStrengths)
  useEffect(() => {
    const el = strengthCountRef.current
    if (el && chosenStrengths > 2 && chosenStrengths > prevChosenStrengths.current) {
      el.classList.remove('kob-age-shake')
      void el.offsetWidth
      el.classList.add('kob-age-shake')
    }
    prevChosenStrengths.current = chosenStrengths
  }, [chosenStrengths])

  const ageBonusLocked =
    state.data.identity.age_group !== null &&
    state.data.identity.age_bonus_group === state.data.identity.age_group
  const ageBonusText = useMemo(() => {
    if (!selectedAgeGroup) return ''
    const parts = Object.entries(selectedAgeGroup.bonuses)
      .filter(([, v]) => v)
      .map(([k, v]) => `+${v} ${ATTRIBUTE_LABELS[k as AttributeId]}`)
    return `Bônus de ${selectedAgeGroup.label}: ${parts.join(', ')}`
  }, [selectedAgeGroup])

  const changeAgeGroup = (group: AgeGroupId | null, patch?: Partial<Identity>) => {
    if (presets) {
      dispatch({ type: 'CHANGE_AGE_GROUP', ageGroup: group, presets, patch })
    } else {
      dispatch({ type: 'UPDATE_IDENTITY', patch: { ...(patch ?? {}), age_group: group } })
    }
  }

  // Idade: inteiro de 1 a 120; 0 ou vazio = sem idade (age: null).
  // A faixa segue exclusivamente a idade pela ação CHANGE_AGE_GROUP (bônus troca num passo).
  // Botões e setas: imediato. Digitando: ao sair do campo, com Enter ou 800 ms depois da última tecla.
  const ageGroupFor = (age: number) =>
    presets?.age_groups.find((g) => age >= g.min_age && age <= g.max_age) ?? null

  const parseAgeInput = (raw: string): number | null => {
    const digits = raw.replace(/\D/g, '').slice(0, 3)
    if (digits === '') return null
    const parsed = Math.min(120, Number.parseInt(digits, 10))
    return parsed <= 0 ? null : parsed
  }

  const showAgeNotice = (age: number, label: string, min: number, max: number) => {
    if (ageNoticeTimer.current) window.clearTimeout(ageNoticeTimer.current)
    setAgeNotice(`${age} ${age === 1 ? 'ano' : 'anos'}: agora ${label} (${min} a ${max})`)
    ageNoticeTimer.current = window.setTimeout(() => setAgeNotice(null), 4000)
  }

  const clearAgeDebounce = () => {
    if (ageDebounce.current) window.clearTimeout(ageDebounce.current)
    ageDebounce.current = null
  }

  /** Estremece apenas a caixa da Faixa (250 ms) quando a mudança de idade altera a faixa. */
  const triggerAgeGroupShake = () => {
    const el = ageGroupBoxRef.current
    if (!el) return
    el.classList.remove('kob-age-shake')
    void el.offsetWidth
    el.classList.add('kob-age-shake')
  }

  /** Aplica a faixa da idade atual; `patch` leva a idade junto quando a troca é imediata. */
  const syncAgeGroup = (age: number | null, patch?: Partial<Identity>) => {
    clearAgeDebounce()
    const prevGroup = stateRef.current.data.identity.age_group
    if (age === null || age <= 0) {
      if (prevGroup !== null) {
        changeAgeGroup(null, patch)
        triggerAgeGroupShake()
      } else if (patch) {
        dispatch({ type: 'UPDATE_IDENTITY', patch })
      }
      return
    }
    const match = ageGroupFor(age)
    if (match && match.id !== prevGroup) {
      changeAgeGroup(match.id, patch)
      showAgeNotice(age, match.label, match.min_age, match.max_age)
      triggerAgeGroupShake()
    } else if (patch) {
      dispatch({ type: 'UPDATE_IDENTITY', patch })
    }
  }

  const handleAgeChange = (raw: string) => {
    const age = parseAgeInput(raw)
    ageDirtyWhileFocusedRef.current = true
    dispatch({ type: 'UPDATE_IDENTITY', patch: { age } })
    clearAgeDebounce()
    ageDebounce.current = window.setTimeout(() => {
      ageDirtyWhileFocusedRef.current = false
      syncAgeGroup(age, { age })
    }, 800)
  }

  const stepAge = (delta: number) => {
    const current = stateRef.current.data.identity.age ?? 0
    const nextNum = Math.max(0, Math.min(120, current + delta))
    const nextAge = nextNum === 0 ? null : nextNum
    if (nextAge === stateRef.current.data.identity.age) return
    ageDirtyWhileFocusedRef.current = false
    syncAgeGroup(nextAge, { age: nextAge })
  }

  const handleAgeKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      stepAge(1)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      stepAge(-1)
    } else if (e.key === 'Enter') {
      const age = parseAgeInput(e.currentTarget.value)
      ageDirtyWhileFocusedRef.current = false
      syncAgeGroup(age, { age })
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !/\d/.test(e.key)) {
      e.preventDefault()
    }
  }

  const handleAgePaste = (e: ReactClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text')
    e.preventDefault()
    const digits = text.replace(/\D/g, '')
    if (!/^\d{1,3}$/.test(text.trim()) || digits === '') return
    handleAgeChange(digits)
  }

  useEffect(
    () => () => {
      if (ageDebounce.current) window.clearTimeout(ageDebounce.current)
      if (ageNoticeTimer.current) window.clearTimeout(ageNoticeTimer.current)
    },
    [],
  )

  const handleAgeBlur = (e: ReactFocusEvent<HTMLInputElement>) => {
    setAgeEditing(false)
    if (!ageDirtyWhileFocusedRef.current && ageDebounce.current === null) return
    ageDirtyWhileFocusedRef.current = false
    const age = parseAgeInput(e.currentTarget.value)
    syncAgeGroup(age, { age })
  }

  const matchedArchetype = useMemo(() => {
    if (!presets) return null
    const typed = state.data.identity.archetype.trim().toLowerCase()
    if (!typed) return null
    return (
      presets.archetypes.find(
        (a) => a.name.toLowerCase() === typed || a.id.toLowerCase() === typed,
      ) ?? null
    )
  }, [presets, state.data.identity.archetype])

  const archetypeWillReplace =
    ATTRIBUTE_ORDER.some((k) => state.data.attributes[k].die !== null)

  const handlePortraitFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !id) return

    setPortraitError(null)
    setCropOpenSeq((n) => n + 1)
    setCropFile(file)
  }

  /** Convidado: troca (ou tira, com `null`) o retrato guardado na memória, revogando a URL anterior. */
  const setGuestPortrait = (blob: Blob | null) => {
    if (guestPortraitRef.current) URL.revokeObjectURL(guestPortraitRef.current.url)
    guestPortraitRef.current = blob ? { blob, url: URL.createObjectURL(blob) } : null
    setPortraitUrl(guestPortraitRef.current?.url ?? null)
  }

  const handleConfirmPortraitCrop = async (blob: Blob, filename: string) => {
    if (!id) return
    if (guest) {
      setPortraitError(null)
      setGuestPortrait(blob)
      setCropFile(null)
      return
    }
    setPortraitError(null)
    setUploadingPortrait(true)
    try {
      const res = await api.sheets.uploadPortrait(id, blob, filename)
      setPortraitUrl(res.portrait_url)
    } catch (err) {
      setPortraitError(
        err instanceof ApiError ? err.message : 'Erro ao enviar o retrato.',
      )
    } finally {
      setUploadingPortrait(false)
      setCropFile(null)
    }
  }

  const handleDeletePortrait = async () => {
    if (!id || !portraitUrl) return
    setPortraitError(null)
    if (guest) {
      setGuestPortrait(null)
      return
    }
    setUploadingPortrait(true)
    try {
      await api.sheets.deletePortrait(id)
      setPortraitUrl(null)
    } catch (err) {
      setPortraitError(
        err instanceof ApiError ? err.message : 'Erro ao remover o retrato.',
      )
    } finally {
      setUploadingPortrait(false)
    }
  }

  const handleExportJson = async () => {
    setExportOpen(false)
    // Convidado: o retrato sai do Blob guardado, sem `fetch` (a CSP barra `fetch` de `blob:`).
    const guestBlob = guest ? (guestPortraitRef.current?.blob ?? null) : null
    const portraitDataUrl = guest
      ? guestBlob
        ? await blobToDataUrl(guestBlob)
        : null
      : portraitUrl
        ? await fetchImageAsDataUrl(portraitUrl)
        : null
    const payload = buildExportPayload(state.data, portraitDataUrl)
    downloadJsonFile(payload, state.data.identity.name)
  }

  const [notebookPrinting, setNotebookPrinting] = useState(false)

  const handleNotebookExport = () => {
    setExportOpen(false)
    setNotebookPrinting(true)
  }

  useEffect(() => {
    if (!notebookPrinting) return
    const previousTitle = document.title
    const owner = state.data.identity.name.trim()
    document.title = owner ? `Caderno de ${owner}` : 'Caderno'
    const finish = () => {
      document.title = previousTitle
      setNotebookPrinting(false)
    }
    window.addEventListener('afterprint', finish, { once: true })
    // A visão de impressão fica escondida na tela, então as fontes dela não carregam sozinhas:
    // espera as da capa e as usadas no texto (com teto) antes de abrir a impressão.
    const families = new Set<string>()
    for (const m of JSON.stringify(state.data.notebook).matchAll(/"fontFamily":"([^"\\]+)"/g)) families.add(m[1])
    const wanted = [
      '900 20pt "Londrina Solid"',
      '400 14pt "Londrina Solid"',
      '400 12pt "DM Sans"',
      '600 12pt "DM Sans"',
      '700 12pt "DM Sans"',
      ...[...families].map((family) => `12pt ${family}`),
    ]
    const timers: number[] = []
    const wait = (ms: number) => new Promise<void>((resolve) => timers.push(window.setTimeout(resolve, ms)))
    const fontsReady = Promise.all(wanted.map((font) => document.fonts.load(font).catch(() => undefined)))
    let cancelled = false
    void Promise.race([Promise.all([fontsReady, wait(120)]), wait(1500)]).then(() => {
      if (!cancelled) window.print()
    })
    return () => {
      cancelled = true
      for (const id of timers) window.clearTimeout(id)
      window.removeEventListener('afterprint', finish)
      document.title = previousTitle
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notebookPrinting])

  const handlePrint = () => {
    setExportOpen(false)
    window.print()
  }

  const handleBackToList = () => {
    if (state.dirty) {
      setGuestLeaveTo(backTo)
      setLeaveConfirmOpen(true)
    } else {
      navigate(backTo)
    }
  }

  /** Convidado: "Começar do zero" troca a ficha por uma em branco e tira o retrato. */
  const handleGuestReset = () => {
    setGuestPortrait(null)
    setPortraitError(null)
    setTokenFx({})
    setDiceMode('edit')
    setRolls([])
    setAttrRollSeq({})
    dispatch({ type: 'LOAD', data: createBlankSheetData(), version: stateRef.current.version, dirty: false })
    setGuestResetOpen(false)
  }

  const handleAttrDieClick = (attrId: AttributeId, die: DieType | null, effectiveBonus: number) => {
    if (diceMode === 'edit' || die === null) {
      setPickerAttr(attrId)
      return
    }
    const faces = rollExploding(die)
    const nextRoll: DiceRoll = {
      id: ++rollSeqRef.current,
      attr: attrId,
      die,
      faces,
      bonus: effectiveBonus,
    }
    setRolls((prev) => [nextRoll, ...prev].slice(0, 3))
    setAttrRollSeq((prev) => ({ ...prev, [attrId]: (prev[attrId] ?? 0) + 1 }))
    // Ficha vinculada a uma mesa envia a rolagem em segundo plano sem bloquear nem exibir erro.
    if (!guest && sheetCampaign && id) {
      void api.campaigns
        .addRoll(sheetCampaign.id, {
          sheet_id: id,
          attr: attrId,
          die,
          faces,
          bonus: effectiveBonus,
        })
        .catch(() => undefined)
    }
  }

  const handleToggleToken = (idx: number) => {
    // Contador em sequência: só os tokens que mudam de estado fazem a entrada curta.
    const before = countFilled(stateRef.current.data.tokens)
    const after = nextFill(before, idx + 1)
    const lo = Math.min(before, after)
    const hi = Math.max(before, after)
    setTokenFx((prev) => {
      const next = { ...prev }
      for (let i = lo; i < hi; i++) next[i] = { n: (prev[i]?.n ?? 0) + 1 }
      return next
    })
    dispatch({ type: 'TOGGLE_TOKEN', index: idx })
  }

  const showLeftZone = !isMobileView || mobileView === 'sheet'
  const showPanel = !isMobileView || mobileView !== 'sheet'
  const panelTab: ActiveTab = isMobileView && mobileView !== 'sheet' ? mobileView : activeTab

  const saveStatusPill = (
    <span
      key={`status-${savePulse}`}
      data-testid="save-status"
      aria-live="polite"
      className={`text-xs font-bold px-2.5 py-1 rounded-full border ${savePulse > 0 && saveStatus === 'saved' ? 'kob-saved-blink' : ''} ${
        saveStatus === 'saved'
          ? 'border-[#3FB5A8] bg-[#133835] text-[#8CF0E5]'
          : saveStatus === 'dirty'
            ? 'border-[#F2C230] bg-[#3B2B0D] text-[#FFE07D]'
            : saveStatus === 'saving'
              ? 'border-[#A77BD9] bg-[#2D1A47] text-[#E4D6F8]'
              : 'border-[#EF5B5B] bg-[#3D151D] text-[#FFD6D6]'
      }`}
    >
      {saveStatus === 'saved' && 'Salvo'}
      {saveStatus === 'dirty' && 'Alterações não salvas'}
      {saveStatus === 'saving' && 'Salvando...'}
      {saveStatus === 'error' && 'Erro ao salvar'}
    </span>
  )

  if (loading) {
    return (
      <div className="min-h-screen bg-[#120822] text-[#F3EADB] flex items-center justify-center gap-3">
        <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
        <span className="text-base font-medium">Abrindo ficha...</span>
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col items-center justify-center p-6 text-center">
        <p className="font-display text-3xl uppercase mb-2">Ops! Ficha não encontrada</p>
        <p className="text-base text-[#C7AFE8] mb-5">{loadError}</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="min-h-[44px] px-5 py-2 rounded-lg border-2 border-line bg-[#F2C230] text-ink font-display text-lg uppercase cursor-pointer"
        >
          Voltar para meu anuário
        </button>
      </div>
    )
  }

  return (
    <>
      <div className="relative min-h-screen tall:h-[calc(100vh-var(--api-banner-h,0px))] tall:overflow-hidden bg-[#120822] text-[#F3EADB] flex flex-col print:hidden">
        <SuburbanNightBackdrop variant="sheet" />

        {/* Barra de Topo Flutuante Arredondada */}
        <header className="kob-nav-pill relative max-lg:sticky max-lg:top-2.5 z-30 shrink-0 mt-2.5 mx-auto w-[calc(100%-1.5rem)] max-w-[1416px] h-12 pl-1.5 pr-1.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0 xl:max-w-[calc(50%-6.5rem)]">
            <button
              type="button"
              onClick={handleBackToList}
              data-testid="sheet-back"
              data-back-to={backTo}
              aria-label={guest ? 'Voltar para o início' : backLabel === 'Escudo' ? 'Voltar para o escudo' : backLabel === 'Mesa' ? 'Voltar para a mesa' : 'Voltar para o anuário'}
              className="min-h-[44px] lg:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full border-2 border-[#6B3FA0] bg-[#1B0F2E] hover:bg-[#38205C] text-xs font-bold text-[#F3EADB] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">{backLabel}</span>
            </button>

            <div className="min-w-0 flex items-baseline gap-2">
              <span className="font-display text-xl uppercase tracking-wide text-[#FFFDF7] truncate">
                {state.data.identity.name.trim() || 'Nova Ficha'}
              </span>
            </div>
            {sheetCampaign && (
              <Link
                to={`/campaigns/${sheetCampaign.id}`}
                data-testid="sheet-campaign-badge"
                className="min-h-[44px] lg:min-h-[28px] max-w-[7rem] sm:max-w-[12rem] inline-flex items-center px-2.5 rounded-full border-2 border-line bg-[#3FB5A8] text-xs font-bold text-ink focus-visible:outline-2 focus-visible:outline-[#F2C230]"
              >
                <span className="truncate">{sheetCampaign.name}</span>
              </Link>
            )}
          </div>

          <span
            data-testid="sheet-bar-title"
            className="hidden xl:block absolute left-1/2 -translate-x-1/2 pointer-events-none font-brush text-2xl leading-none text-[#E5348B] whitespace-nowrap"
          >
            Kids on Bikes
          </span>

          <div className="flex items-center gap-2 shrink-0">
            {guest && (
              <span
                data-testid="guest-badge"
                title="Nada do que fizer aqui fica guardado"
                className="min-h-[28px] inline-flex items-center px-3 py-1 rounded-full border-2 border-line bg-[#3FB5A8] text-xs font-bold uppercase tracking-wider text-ink"
              >
                Convidado
              </span>
            )}

            {!isMobileView && !guest && saveStatusPill}

            {!isMobileView && !guest && (
              <button
                type="button"
                data-testid="sheet-save"
                disabled={saveStatus === 'saving'}
                onClick={() => void handleSave()}
                title="Salvar ficha (Ctrl+S)"
                className="inline-flex min-h-[36px] items-center gap-1.5 px-4 py-1 rounded-full border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 font-display text-base uppercase tracking-wider text-ink shadow-[2px_2px_0_#11081F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
              >
                {saveStatus === 'saving' ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="w-4 h-4" aria-hidden="true" />
                )}
                <span>Salvar</span>
              </button>
            )}

            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                data-testid="sheet-export"
                aria-expanded={exportOpen}
                aria-haspopup="menu"
                onClick={() => setExportOpen((prev) => !prev)}
                className="min-h-[44px] lg:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full border-2 border-[#6B3FA0] bg-[#1B0F2E] hover:bg-[#38205C] text-xs font-bold text-[#F3EADB] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
              >
                <Download className="w-4 h-4 text-[#3FB5A8]" aria-hidden="true" />
                <span className="hidden sm:inline">Exportar</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#C7AFE8]" aria-hidden="true" />
              </button>

              {exportOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-52 kob-paper-sheet rounded-xl py-1.5 z-40"
                >
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="export-json"
                    onClick={() => void handleExportJson()}
                    className="w-full min-h-[44px] px-3.5 py-2 text-left text-[15px] font-bold flex items-center gap-2.5 hover:bg-well cursor-pointer"
                  >
                    <FileJson className="w-4 h-4 text-teal" aria-hidden="true" />
                    <span>Baixar JSON</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="export-print"
                    onClick={handlePrint}
                    className="w-full min-h-[44px] px-3.5 py-2 text-left text-[15px] font-bold flex items-center gap-2.5 hover:bg-well cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-berry" aria-hidden="true" />
                    <span>Imprimir / PDF</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {guest && (
          <div
            data-testid="guest-banner"
            className="relative z-20 shrink-0 mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-[1416px] rounded-lg border-2 border-[#3FB5A8] bg-[#133835] px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#FFFDF7] flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
          >
            <div className="min-w-0">
              <p>
                Você está testando como convidado. Nada do que fizer aqui fica guardado: ao fechar ou recarregar a
                página, a ficha some.
              </p>
              <p className="font-medium text-[#C9F2EC]">
                Baixe o JSON e use Importar JSON no anuário depois de criar a conta.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Link
                to="/login"
                data-testid="guest-register"
                onClick={(e) => {
                  if (!state.dirty) return
                  e.preventDefault()
                  setGuestLeaveTo('/login')
                  setLeaveConfirmOpen(true)
                }}
                className="min-h-[44px] lg:min-h-0 inline-flex items-center underline font-bold text-[#F2C230] hover:text-white focus-visible:outline-2 focus-visible:outline-[#F2C230]"
              >
                Criar conta
              </Link>
              <button
                type="button"
                data-testid="guest-export"
                onClick={() => void handleExportJson()}
                className="min-h-[44px] lg:min-h-0 inline-flex items-center underline font-bold text-[#F2C230] hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
              >
                Baixar JSON
              </button>
              <button
                type="button"
                data-testid="guest-reset"
                onClick={() => setGuestResetOpen(true)}
                className="min-h-[44px] lg:min-h-0 inline-flex items-center underline font-bold text-[#F2C230] hover:text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
              >
                Começar do zero
              </button>
            </div>
          </div>
        )}

        {gm && (
          <div
            data-testid="gm-edit-banner"
            className="relative z-20 shrink-0 mx-auto mt-2 w-[calc(100%-1.5rem)] max-w-[1416px] rounded-lg border-2 border-[#F2C230] bg-[#2D200B] px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#FFFDF7] flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
          >
            <span>Você está editando a ficha de {gm.ownerUsername} como mestre.</span>
            <Link
              to={gm.backTo}
              data-testid="gm-edit-back"
              className="underline font-bold text-[#F2C230] hover:text-white focus-visible:outline-2 focus-visible:outline-[#F2C230]"
            >
              {gm.backLabel === 'Escudo' ? 'Voltar para o escudo' : 'Voltar para a mesa'}
            </Link>
          </div>
        )}

        {/* Avisos flutuantes de rascunho / erro */}
        {(draftNotice || staleDraftPrompt || (saveErrorMsg && !conflictVersion)) && (
          <div className="relative z-20 shrink-0 px-3 sm:px-5 pt-1.5 space-y-1 max-w-[1440px] w-full mx-auto">
            {draftNotice && (
              <div className="rounded-lg border-2 border-[#F2C230] bg-[#2D200B] px-3 py-1 text-xs font-medium text-[#FFFDF7] flex items-center justify-between gap-2">
                <span>{draftNotice} — salve para gravar no servidor.</span>
                <button
                  type="button"
                  onClick={() => {
                    if (id && !guest) clearDraft(id)
                    setDraftNotice(null)
                    void handleReloadFromServer()
                  }}
                  className="underline font-bold text-[#F2C230] hover:text-white cursor-pointer"
                >
                  Descartar e recarregar
                </button>
              </div>
            )}

            {staleDraftPrompt && (
              <div className="rounded-lg border-2 border-[#F2C230] bg-[#2D200B] px-3 py-1 text-xs font-medium text-[#FFFDF7] flex flex-wrap items-center justify-between gap-2">
                <span>
                  Há um rascunho local de versão anterior (v{staleDraftPrompt.base_version}). Usar rascunho?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      dispatch({
                        type: 'LOAD',
                        data: staleDraftPrompt.data,
                        version: state.version,
                        dirty: true,
                      })
                      setStaleDraftPrompt(null)
                      setDraftNotice('Rascunho local aplicado')
                    }}
                    className="px-2.5 py-1 rounded bg-[#F2C230] text-ink font-bold cursor-pointer"
                  >
                    Usar rascunho
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (id && !guest) clearDraft(id)
                      setStaleDraftPrompt(null)
                    }}
                    className="px-2.5 py-1 rounded border border-[#C7AFE8] text-[#F3EADB] cursor-pointer"
                  >
                    Descartar
                  </button>
                </div>
              </div>
            )}

            {saveErrorMsg && !conflictVersion && (
              <div
                role="alert"
                className="rounded-lg border-2 border-[#EF5B5B] bg-[#3D151D] px-3 py-1 text-xs font-bold text-[#FFD6D6]"
              >
                {saveErrorMsg}
              </div>
            )}
          </div>
        )}

        {/* Duas Zonas Principais (60% Ficha Principal | 40% Painel de Abas) */}
        <main className="relative flex-1 min-h-0 max-w-[1440px] w-full mx-auto px-3 pt-2 pb-[calc(11rem+env(safe-area-inset-bottom,0px))] lg:pb-2.5 grid grid-cols-1 xl:grid-cols-[1.46fr_1fr] gap-3">
          {/* ZONA ESQUERDA (~60%): Identidade → Atributos → Tokens & Bike → Pontos Fortes */}
          {showLeftZone && (
          <div
            data-testid="sheet-left-zone"
            className={`flex flex-col gap-2.5 tall:gap-2 min-h-0 tall:overflow-y-auto tall:overflow-x-hidden tall:pt-3 tall:-mt-3 tall:pr-2 tall:-mr-2 tall:pb-2 tall:-mb-2 ${isMobileView ? 'kob-view-in' : ''}`}
          >
            {/* 1. IDENTIDADE & RETRATO GRANDE + CONSENTIMENTO */}
            <section className="relative kob-paper-sheet rounded-xl px-3.5 py-2.5 tall:py-2">
              <div
                className="kob-tape hidden sm:block absolute -top-2.5 left-12 w-20 h-5 -rotate-2 rounded-[2px]"
                aria-hidden="true"
              />
              <div className="flex flex-col sm:flex-row gap-3 sm:gap-3.5 items-center sm:items-start">
                {/* Moldura Polaroid Grande (~148x174 no desktop) */}
                <div className="flex flex-col items-center shrink-0">
                  <input
                    ref={portraitInputRef}
                    data-testid="portrait-input"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePortraitFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingPortrait || gm !== null}
                    onClick={() => portraitInputRef.current?.click()}
                    aria-label="Enviar retrato do personagem"
                    className="group w-[124px] h-[140px] sm:w-[144px] sm:h-[160px] xl:w-[154px] xl:h-[170px] tall:w-[136px] tall:h-[152px] bg-card p-2 pb-6 border-2 border-line shadow-[3px_3px_0_#17111F] -rotate-[1.5deg] hover:rotate-0 transition-transform relative flex items-center justify-center overflow-hidden cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B]"
                  >
                    {portraitUrl ? (
                      <img
                        src={portraitUrl}
                        alt={`Retrato de ${state.data.identity.name || 'personagem'}`}
                        className="w-full h-full object-cover bg-[#26153F]"
                      />
                    ) : (
                      <div className="w-full h-full bg-well flex flex-col items-center justify-center text-subtle gap-1.5">
                        <Camera className="w-7 h-7 text-grape" aria-hidden="true" />
                        <span className="text-xs font-bold">Colar foto</span>
                      </div>
                    )}
                    {uploadingPortrait && (
                      <div className="absolute inset-0 bg-[#17111F]/60 flex items-center justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
                      </div>
                    )}
                  </button>
                  {portraitUrl && !gm && (
                    <button
                      type="button"
                      onClick={() => void handleDeletePortrait()}
                      className="mt-1 text-xs font-bold text-cherry hover:underline cursor-pointer"
                    >
                      Remover foto
                    </button>
                  )}
                  {portraitError && (
                    <p className="mt-0.5 text-xs font-semibold text-cherry max-w-[140px] text-center">
                      {portraitError}
                    </p>
                  )}
                </div>

                {/* Campos de Identidade sem cara de formulário */}
                <div className="flex-1 min-w-0 w-full space-y-3 tall:space-y-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap-reverse items-center justify-between gap-x-3 gap-y-1 min-w-0">
                      <label
                        htmlFor="identity-name"
                        className="block text-xs font-bold uppercase tracking-wider text-subtle whitespace-nowrap shrink-0"
                      >
                        Nome do Personagem
                      </label>
                      {selectedAgeGroup &&
                        (ageBonusLocked ? (
                          <span
                            data-testid="age-bonus-status"
                            title={ageBonusText}
                            className="h-6 min-w-0 max-w-full inline-flex items-center gap-1.5 px-2.5 rounded-md border-2 border-dashed border-[#3A8F86] bg-mint text-xs font-bold leading-none text-pine whitespace-nowrap"
                          >
                            <svg viewBox="0 0 16 16" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
                              <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
                              <path
                                d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="1.6"
                              />
                            </svg>
                            <span className="min-w-0 truncate">{ageBonusText}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            data-testid="age-bonus-apply"
                            title={ageBonusText}
                            onClick={() => presets && dispatch({ type: 'APPLY_AGE_BONUS', presets })}
                            className="h-6 min-w-0 max-w-full inline-flex items-center px-2.5 rounded-md border-2 border-line bg-[#3FB5A8] hover:bg-[#2F9E91] text-xs font-bold leading-none text-ink whitespace-nowrap cursor-pointer"
                          >
                            <span className="min-w-0 truncate">
                              Aplicar bônus ({selectedAgeGroup.label})
                            </span>
                          </button>
                        ))}
                    </div>
                    <input
                      id="identity-name"
                      data-testid="identity-name"
                      type="text"
                      maxLength={80}
                      value={state.data.identity.name}
                      onChange={(e) =>
                        dispatch({ type: 'UPDATE_IDENTITY', patch: { name: e.target.value } })
                      }
                      onBlur={(e) => {
                        // Nome próprio: "eTHAN" vira "Ethan" (o campo mostra tudo em maiúsculas; o que muda é o valor guardado).
                        const fixed = properName(e.target.value)
                        if (fixed !== e.target.value) dispatch({ type: 'UPDATE_IDENTITY', patch: { name: fixed } })
                      }}
                      placeholder="Ex: Michael Wheeler"
                      className="kob-ink-field mt-0.5 w-full px-1.5 py-0.5 font-display text-[32px] sm:text-[34px] uppercase tracking-wide leading-[1.05] text-ink"
                    />
                  </div>

                  {/* Linha com Tropo, Idade e Faixa: rótulos na mesma linha de base, Idade e Faixa em par de caixas */}
                  <div className="grid grid-cols-2 lg:grid-cols-[minmax(0,1fr)_128px_136px] gap-x-3 gap-y-2.5 items-start">
                    <div className="col-span-2 lg:col-span-1 min-w-0 flex flex-col">
                      <label
                        htmlFor="archetype-input"
                        className="block text-xs font-bold uppercase tracking-wider leading-4 text-subtle mb-1 truncate"
                      >
                        Tropo
                      </label>
                      <div className="h-[38px] max-lg:h-[50px] flex items-center gap-1.5 min-w-0">
                        <input
                          id="archetype-input"
                          data-testid="archetype-input"
                          autoComplete="off"
                          type="text"
                          maxLength={60}
                          value={state.data.identity.archetype}
                          onChange={(e) =>
                            dispatch({
                              type: 'UPDATE_IDENTITY',
                              patch: { archetype: e.target.value },
                            })
                          }
                          placeholder="Escreva ou use a Lista"
                          className="kob-ink-field flex-1 min-w-0 h-full px-1.5 py-0.5 text-[15px] font-bold text-ink"
                        />
                        <button
                          type="button"
                          data-testid="archetype-list"
                          aria-haspopup="dialog"
                          onClick={() => setArchetypeMenuOpen(true)}
                          title="Ver a lista de tropos do livro"
                          className="h-[36px] max-lg:h-[44px] px-2.5 py-0.5 rounded-md border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] text-[15px] font-bold text-ink shrink-0 cursor-pointer shadow-[2px_2px_0_#17111F]"
                        >
                          Lista
                        </button>
                      </div>
                    </div>

                    <div className="min-w-0 flex flex-col">
                      <label
                        htmlFor="identity-age"
                        className="block text-xs font-bold uppercase tracking-wider leading-4 text-subtle mb-1 truncate"
                      >
                        Idade
                      </label>
                      <div
                        data-testid="identity-age-box"
                        className="kob-identity-box px-0.5 flex items-center gap-0.5 min-w-0"
                      >
                        <button
                          type="button"
                          data-testid="identity-age-minus"
                          aria-label="Diminuir idade"
                          disabled={(state.data.identity.age ?? 0) <= 0}
                          onClick={() => stepAge(-1)}
                          className="kob-age-step"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <input
                          id="identity-age"
                          data-testid="identity-age"
                          type="text"
                          inputMode="numeric"
                          autoComplete="off"
                          maxLength={3}
                          value={state.data.identity.age ?? ''}
                          onChange={(e) => handleAgeChange(e.target.value)}
                          onKeyDown={handleAgeKeyDown}
                          onFocus={() => setAgeEditing(true)}
                          onPaste={handleAgePaste}
                          onBlur={handleAgeBlur}
                          placeholder="0"
                          className="flex-1 w-full min-w-0 h-full bg-transparent border-0 px-0.5 py-0 text-[15px] font-bold text-ink placeholder:text-faint placeholder:font-bold text-center focus:outline-none"
                        />
                        <button
                          type="button"
                          data-testid="identity-age-plus"
                          aria-label="Aumentar idade"
                          disabled={(state.data.identity.age ?? 0) >= 120}
                          onClick={() => stepAge(1)}
                          className="kob-age-step"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <span data-testid="age-group-notice" aria-live="polite" className="sr-only">
                        {ageNotice ?? ''}
                      </span>
                    </div>

                    <div className="min-w-0 flex flex-col">
                      <span
                        id="identity-age-group-label"
                        className="block text-xs font-bold uppercase tracking-wider leading-4 text-subtle mb-1 truncate"
                      >
                        Faixa
                      </span>
                      <div
                        id="identity-age-group"
                        ref={ageGroupBoxRef}
                        data-testid="identity-age-group"
                        data-value={state.data.identity.age_group ?? ''}
                        aria-labelledby="identity-age-group-label"
                        onAnimationEnd={() => ageGroupBoxRef.current?.classList.remove('kob-age-shake')}
                        title="A faixa acompanha automaticamente a idade."
                        className="kob-identity-box px-2.5 flex items-center justify-center min-w-0 text-[15px] font-bold select-none"
                      >
                        {/* A cor fica no texto, não na caixa: a classe da caixa não pode mudar entre renders,
                            senão o React apaga o `kob-age-shake` posto à mão na primeira troca de faixa. */}
                        <span className={`truncate ${selectedAgeGroupLabel ? 'text-ink' : 'text-faint'}`}>
                          {selectedAgeGroupLabel ?? '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Consentimento separado por respiro limpo (sem linha tracejada), botão Editar colado ao resumo */}
                  <div className="pt-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 min-w-0">
                      <div className="inline-flex items-center gap-1.5 shrink-0">
                        <ConsentBlockIcon className="w-5 h-5 shrink-0" />
                        <span className="text-xs font-bold uppercase tracking-wider text-subtle shrink-0">
                          Consentimento:
                        </span>
                      </div>
                      <span
                        data-testid="consent-summary"
                        className="min-w-0 max-w-full text-[15px] font-bold text-ink break-words leading-snug"
                        title={consentSummaryText}
                      >
                        {consentSummaryText}
                      </span>

                      <button
                        type="button"
                        data-testid="consent-open"
                        aria-label="Editar consentimento"
                        title="Editar consentimento"
                        onClick={() => {
                          setConsentAdjusted(null)
                          setConsentOpen(true)
                        }}
                        className="h-[30px] w-[30px] max-lg:h-11 max-lg:w-11 shrink-0 inline-flex items-center justify-center rounded-md border-2 border-line bg-sheet hover:bg-[#F2C230] text-ink cursor-pointer p-0 focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {consentAdjusted && (
                    <p
                      role="status"
                      data-testid="consent-adjusted"
                      className="flex items-start justify-between gap-2 rounded-lg border-2 border-[#C98A2C] bg-honey px-3 py-1.5 text-[15px] font-semibold text-amber-deep leading-snug"
                    >
                      <span>{consentAdjusted}</span>
                      <button
                        type="button"
                        onClick={() => setConsentAdjusted(null)}
                        className="underline font-bold shrink-0 cursor-pointer"
                      >
                        Entendi
                      </button>
                    </p>
                  )}
                </div>
              </div>
            </section>

            {/* 2. OS SEIS ATRIBUTOS — DADOS 3D COMO PROTAGONISTAS (>=88px desktop, >=72px mobile) */}
            <section aria-label="Atributos">
              <DiceModeToggle
                mode={diceMode}
                onChange={setDiceMode}
                linkedToCampaign={!guest && sheetCampaign !== null}
              />
              <div className="grid grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-2">
                {ATTRIBUTE_ORDER.map((attrId) => {
                  const attr = state.data.attributes[attrId]
                  const penalty = penalties[attrId]
                  const effectiveBonus = attr.bonus - penalty
                  const isDup = duplicateDice.has(attrId)
                  return (
                    <div
                      key={attrId}
                      data-testid={`attr-${attrId}`}
                      className={`relative rounded-xl px-1 sm:px-2 py-1.5 sm:py-2 tall:py-1 flex flex-col items-center border-[2.5px] transition-colors ${
                        isDup
                          ? 'bg-cream text-ink border-[#C97A10] shadow-[3px_3px_0_#8F5305]'
                          : 'kob-paper-sheet'
                      }`}
                    >
                      {/* Nome do atributo >= 16px (18px Londrina Solid) */}
                      <div className="w-full flex items-center justify-center gap-1 min-w-0">
                        <span className="font-display text-[16px] sm:text-[18px] uppercase tracking-wide sm:tracking-wider text-ink leading-none truncate">
                          {ATTRIBUTE_LABELS[attrId]}
                        </span>
                        {isDup && (
                          <span
                            data-testid="dice-duplicate-warning"
                            title="Dado repetido com outro atributo"
                            className="inline-flex items-center shrink-0 text-amber-ink"
                          >
                            <AlertTriangle className="w-4 h-4 fill-[#F2C230] text-ink" aria-hidden="true" />
                            <span className="sr-only">Dado repetido com outro atributo</span>
                          </span>
                        )}
                      </div>

                      {/* Botão do Dado Visual (>=88px no desktop, >=72px no celular) */}
                      <AttrDieButton
                        attrId={attrId}
                        die={attr.die}
                        mode={diceMode}
                        rollSeq={attrRollSeq[attrId] ?? 0}
                        onActivate={() => handleAttrDieClick(attrId, attr.die, effectiveBonus)}
                      />

                      {/* Bônus com botões - / + (alteram a base) e total efetivo com desvantagens */}
                      <div className="w-full mt-1 tall:mt-0.5 flex items-center justify-center gap-0.5 sm:gap-1">
                        <button
                          type="button"
                          aria-label={`Diminuir bônus de ${ATTRIBUTE_LABELS[attrId]}`}
                          disabled={attr.bonus <= -5}
                          onClick={() =>
                            dispatch({
                              type: 'SET_ATTRIBUTE_BONUS',
                              id: attrId,
                              bonus: attr.bonus - 1,
                            })
                          }
                          className="w-8 sm:w-9 lg:w-6 h-6 rounded-md border border-line bg-well hover:bg-[#F2C230] disabled:opacity-35 inline-flex items-center justify-center text-ink cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <AttrBonus
                          attrId={attrId}
                          baseBonus={attr.bonus}
                          penalty={penalty}
                          effective={effectiveBonus}
                        />
                        <button
                          type="button"
                          aria-label={`Aumentar bônus de ${ATTRIBUTE_LABELS[attrId]}`}
                          disabled={attr.bonus >= 5}
                          onClick={() =>
                            dispatch({
                              type: 'SET_ATTRIBUTE_BONUS',
                              id: attrId,
                              bonus: attr.bonus + 1,
                            })
                          }
                          className="w-8 sm:w-9 lg:w-6 h-6 rounded-md border border-line bg-well hover:bg-[#F2C230] disabled:opacity-35 inline-flex items-center justify-center text-ink cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* 3. TOKENS (FARÓIS >=60px em 1440) & FERIMENTOS LADO A LADO */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(380px,0.92fr)_minmax(0,1.08fr)] gap-2.5 items-start lg:items-stretch">
              {/* Bloco de Tokens */}
              <section
                title="Fichas de Adversidade (FA)"
                aria-label="Fichas de Adversidade (FA)"
                className="kob-paper-sheet rounded-xl px-3 py-2.5 flex flex-col min-h-0 min-w-0"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5 min-w-0">
                  <div className="flex items-baseline gap-2 min-w-0 overflow-hidden">
                    <TokenBlockIcon className="w-6 h-6 shrink-0 self-center" />
                    <span className="font-display text-xl uppercase tracking-wider text-ink leading-none shrink-0">
                      TOKEN
                    </span>
                    <span
                      data-testid="token-subtitle"
                      className="font-brush text-[19px] font-normal text-[#E5348B] leading-none truncate"
                    >
                      Ficha de Adversidade
                    </span>
                  </div>
                  <span
                    data-testid="tokens-count"
                    aria-label={`${litTokensCount} de 5 tokens acesos`}
                    className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-well border border-line/50 text-ink shrink-0"
                  >
                    {litTokensCount}/5
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1.5 sm:gap-2 items-center justify-items-center py-1 min-w-0">
                  {state.data.tokens.map((lit, idx) => (
                    <TokenButton
                      key={idx}
                      index={idx}
                      lit={lit}
                      fx={tokenFx[idx]}
                      onToggle={() => handleToggleToken(idx)}
                    />
                  ))}
                </div>
              </section>

              {/* Bloco de Ferimentos */}
              <InjuriesCard
                injuries={state.data.injuries}
                onAdd={() => setInjuryModal({ open: true, editing: null })}
                onEdit={(injury) => setInjuryModal({ open: true, editing: injury })}
                onRemove={(injuryId) => dispatch({ type: 'REMOVE_INJURY', id: injuryId })}
              />
            </div>

            {/* 4. PONTOS FORTES (Cartões de leitura editáveis no lugar, rolagem interna) */}
            <section className="flex-1 min-h-[155px] tall:min-h-[150px] kob-paper-sheet rounded-xl px-3.5 py-2.5 tall:py-2 flex flex-col overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 tall:mb-1.5 shrink-0">
                <h2 className="font-display text-xl uppercase tracking-wide text-ink leading-none">
                  Pontos Fortes{' '}
                  <span
                    ref={strengthCountRef}
                    onAnimationEnd={() => strengthCountRef.current?.classList.remove('kob-age-shake')}
                    className="inline-flex items-center gap-1 align-bottom"
                  >
                    <span data-testid="strength-count">({chosenStrengths}/2)</span>
                    {chosenStrengths > 2 && (
                      <span
                        data-testid="strength-over-warning"
                        title="Mais de 2 pontos fortes escolhidos (o da idade não conta)"
                        className="inline-flex items-center shrink-0"
                      >
                        <AlertTriangle className="w-4 h-4 fill-[#F2C230] text-ink" aria-hidden="true" />
                        <span className="sr-only">Mais de 2 pontos fortes escolhidos (o da idade não conta)</span>
                      </span>
                    )}
                  </span>
                </h2>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="strength-add"
                    aria-haspopup="dialog"
                    disabled={state.data.strengths.length >= 12}
                    onClick={() => setStrengthMenuOpen(true)}
                    className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 rounded-lg border-2 border-line bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-50 text-[15px] font-bold text-ink shadow-[2px_2px_0_#17111F] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Adicionar ponto forte</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 tall:overflow-y-auto pr-1 flex flex-col gap-2 md:grid md:grid-cols-2 md:items-start">
                {state.data.strengths.length === 0 ? (
                  <p className="col-span-full text-[15px] text-subtle italic py-2">
                    Nenhum ponto forte registrado ainda. Use “Adicionar ponto forte” ou aplique um tropo.
                  </p>
                ) : (
                  strengthColumns.map((col, c) => (
                  <div key={c} className="contents md:flex md:flex-col md:gap-2">
                  {col.map((idx) => {
                    const strength = state.data.strengths[idx]
                    if (!strength) return null
                    return (
                    <div
                      key={strength.id}
                      style={{ order: idx }}
                      data-testid="strength-item"
                      className="kob-slide-in rounded-lg border-2 border-line/25 bg-sheet px-2.5 py-2 tall:py-1.5 flex flex-col justify-start"
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          maxLength={60}
                          aria-label={`Nome do ponto forte ${idx + 1}`}
                          value={strength.name}
                          onChange={(e) =>
                            dispatch({
                              type: 'UPDATE_STRENGTH',
                              id: strength.id,
                              patch: { name: e.target.value },
                            })
                          }
                          placeholder="Nome do ponto forte..."
                          className="kob-ink-field flex-1 min-w-0 px-1 py-0.5 font-display text-lg tracking-wide text-ink"
                        />
                        {strength.age_group && (
                          <span
                            data-testid="strength-age-tag"
                            title="Veio com a idade: não conta nos 2 pontos fortes"
                            className="shrink-0 h-6 inline-flex items-center gap-1 rounded-md border-2 border-dashed border-[#3A8F86] bg-mint px-2 text-xs font-bold leading-none text-pine whitespace-nowrap"
                          >
                            <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" aria-hidden="true">
                              <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
                              <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
                            </svg>
                            {AGE_GROUP_LABELS[strength.age_group]}
                          </span>
                        )}
                        {/* O ponto forte da idade não se apaga: ele sai sozinho quando a faixa muda. */}
                        {!strength.age_group && (
                          <button
                            type="button"
                            data-testid="strength-remove"
                            aria-label={`Remover ponto forte ${strength.name || idx + 1}`}
                            onClick={() =>
                              dispatch({ type: 'REMOVE_STRENGTH', id: strength.id })
                            }
                            className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded text-cherry hover:bg-blush cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <AutoTextarea
                        minRows={2}
                        maxLength={500}
                        aria-label={`Descrição do ponto forte ${idx + 1}`}
                        value={strength.description}
                        onValueChange={(v) =>
                          dispatch({
                            type: 'UPDATE_STRENGTH',
                            id: strength.id,
                            patch: { description: v },
                          })
                        }
                        placeholder="Efeito mecânico na mesa..."
                        className="kob-ink-field w-full px-1 py-0.5 text-[15px] text-ink-soft leading-snug"
                      />
                    </div>
                    )
                  })}
                  </div>
                  ))
                )}
              </div>
            </section>
          </div>
          )}

          {/* ZONA DIREITA (~40%): Painel de Abas Ilustrado (no celular, só o conteúdo da vista escolhida) */}
          {showPanel && (
            <section
              id="sheet-tabs"
              className={`kob-paper-sheet rounded-xl flex flex-col min-h-[480px] xl:min-h-0 ${isMobileView ? 'overflow-clip' : 'overflow-hidden'} short:sticky short:top-2.5 short:self-start short:w-full short:h-[calc(100vh-1.25rem)] ${
                isMobileView ? 'kob-view-in min-h-[60vh]' : ''
              }`}
            >
              {!isMobileView && (
                <div
                  role="tablist"
                  aria-label="Seções secundárias da ficha"
                  className="shrink-0 grid grid-cols-4 bg-[#26153F] border-b-[2.5px] border-line"
                >
                  {(
                    [
                      ['details', 'Detalhes', 'tab-details', TabDetailsIcon],
                      ['backpack', 'Mochila', 'tab-backpack', TabBackpackIcon],
                      ['relationships', 'Relações', 'tab-relationships', TabRelationshipsIcon],
                      ['notebook', 'Caderno', 'tab-notebook', TabNotebookIcon],
                    ] as const
                  ).map(([key, label, testId, IconComp]) => {
                    const active = activeTab === key
                    return (
                      <button
                        key={key}
                        type="button"
                        role="tab"
                        data-testid={testId}
                        aria-selected={active}
                        onClick={() => setActiveTab(key)}
                        className={`min-h-[54px] px-1.5 py-2 flex flex-col sm:flex-row items-center justify-center gap-1.5 border-r last:border-r-0 border-line transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F2C230] ${
                          active
                            ? 'bg-paper text-ink shadow-[inset_0_4px_0_#E5348B]'
                            : 'text-[#E4D6F8] hover:bg-[#372059] hover:text-[#FFFDF7]'
                        }`}
                      >
                        <IconComp className="w-6 h-6 shrink-0" />
                        <span className="font-display text-base sm:text-lg uppercase tracking-wide leading-none">
                          {label}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )}

              <div
                role={isMobileView ? undefined : 'tabpanel'}
                className={`flex-1 min-h-0 p-3.5 sm:p-4 ${isMobileView ? '' : 'overflow-y-auto'}`}
              >
                <div key={panelTab} className={`h-full ${isMobileView ? '' : 'kob-view-in'}`}>
                  {panelTab === 'details' && (
                    <DetailsTab
                      details={state.data.details}
                      bike={state.data.bike}
                      bikeColors={presets?.bike_colors ?? []}
                      bikeUpgrades={presets?.bike_upgrades ?? []}
                      draftSections={presets?.draft_sections ?? []}
                      presetsLoaded={Boolean(presets)}
                      questionPresets={presets?.questions ?? []}
                      archetypes={presets?.archetypes ?? []}
                      archetypeName={state.data.identity.archetype}
                      onUpdateBike={(patch) => dispatch({ type: 'UPDATE_BIKE', patch })}
                      onChange={(patch) => dispatch({ type: 'UPDATE_DETAILS', patch })}
                      onAddQuestion={(question) => dispatch({ type: 'ADD_QUESTION', question })}
                      onUpdateQuestion={(qid, patch) =>
                        dispatch({ type: 'UPDATE_QUESTION', id: qid, patch })
                      }
                      onRemoveQuestion={(qid) => dispatch({ type: 'REMOVE_QUESTION', id: qid })}
                    />
                  )}

                  {panelTab === 'backpack' && (
                    <BackpackTab
                      items={state.data.backpack}
                      quickItems={presets?.items ?? []}
                      onQuickAdd={(name) => dispatch({ type: 'ADD_QUICK_BACKPACK_ITEM', name })}
                      onAddCustom={(item) => dispatch({ type: 'ADD_BACKPACK_ITEM', item })}
                      onUpdate={(itemId, patch) =>
                        dispatch({ type: 'UPDATE_BACKPACK_ITEM', id: itemId, patch })
                      }
                      onRemove={(itemId) => dispatch({ type: 'REMOVE_BACKPACK_ITEM', id: itemId })}
                      onMove={(itemId, toIndex) => dispatch({ type: 'MOVE_BACKPACK_ITEM', id: itemId, toIndex })}
                      onSort={(by) => dispatch({ type: 'SORT_BACKPACK', by })}
                      money={state.data.money ?? 0}
                      onMoney={(money) => dispatch({ type: 'SET_MONEY', money })}
                      sheetId={guest ? undefined : id}
                    />
                  )}

                  {panelTab === 'relationships' && (
                    <RelationshipsTab
                      relationships={state.data.relationships}
                      questionPresets={presets?.relationship_questions ?? []}
                      onAdd={(relationship) => dispatch({ type: 'ADD_RELATIONSHIP', relationship })}
                      onUpdate={(relId, patch) =>
                        dispatch({ type: 'UPDATE_RELATIONSHIP', id: relId, patch })
                      }
                      onRemove={(relId) => dispatch({ type: 'REMOVE_RELATIONSHIP', id: relId })}
                      onMove={(relId, toIndex) => dispatch({ type: 'MOVE_RELATIONSHIP', id: relId, toIndex })}
                      onSort={(by) => dispatch({ type: 'SORT_RELATIONSHIPS', by })}
                      campaignSheets={campaignSheets}
                      sheetId={guest ? undefined : id}
                    />
                  )}

                  {panelTab === 'notebook' && (
                    <NotebookTab
                      notebook={state.data.notebook}
                      onChange={(notebook) => dispatch({ type: 'SET_NOTEBOOK', notebook })}
                      onExport={handleNotebookExport}
                      pageKey={id ? `kob:notebook-page:${id}` : null}
                    />
                  )}
                </div>
              </div>
            </section>
          )}
        </main>

        {/* Celular (< 1024px): Salvar flutuante + barra inferior com cinco destinos */}
        {isMobileView && (
          <>
            {!guest && (
            <div
              className="fixed right-3 z-30 flex flex-col items-end gap-1.5 print:hidden"
              style={{ bottom: 'calc(5.25rem + env(safe-area-inset-bottom, 0px))' }}
            >
              {saveStatusPill}
              <button
                type="button"
                data-testid="sheet-save"
                data-state={saveStatus}
                disabled={saveStatus === 'saving'}
                onClick={() => void handleSave()}
                aria-label="Salvar ficha"
                className={`h-[52px] inline-flex items-center justify-center gap-2 ${
                  saveStatus === 'saved' ? 'w-[52px]' : 'pl-4 pr-5'
                } rounded-full border-[2.5px] border-line font-display text-xl uppercase tracking-wider text-ink shadow-[3px_3px_0_#11081F] cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] disabled:opacity-80 ${
                  saveStatus === 'error'
                    ? 'bg-[#EF5B5B]'
                    : saveStatus === 'dirty'
                      ? 'bg-[#F2C230] ring-4 ring-[#E5348B]/70'
                      : saveStatus === 'saved'
                        ? 'bg-paper'
                        : 'bg-[#F2C230]'
                }`}
              >
                {saveStatus === 'saving' ? (
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                ) : saveStatus === 'saved' ? (
                  <Check className="w-5 h-5" aria-hidden="true" />
                ) : saveStatus === 'error' ? (
                  <AlertTriangle className="w-5 h-5" aria-hidden="true" />
                ) : (
                  <Save className="w-5 h-5" aria-hidden="true" />
                )}
                {saveStatus !== 'saved' && <span>Salvar</span>}
              </button>
            </div>
            )}

            <nav
              aria-label="Seções da ficha"
              className="fixed bottom-0 inset-x-0 z-30 grid grid-cols-5 bg-[#26153F] border-t-[3px] border-[#11081F] kob-safe-bottom print:hidden"
            >
              {(
                [
                  ['sheet', 'Ficha', TabSheetIcon],
                  ['details', 'Detalhes', TabDetailsIcon],
                  ['backpack', 'Mochila', TabBackpackIcon],
                  ['relationships', 'Relações', TabRelationshipsIcon],
                  ['notebook', 'Caderno', TabNotebookIcon],
                ] as const
              ).map(([key, label, IconComp]) => {
                const active = mobileView === key
                return (
                  <button
                    key={key}
                    type="button"
                    data-testid={`mobile-nav-${key}`}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      setMobileView(key)
                      if (key !== 'sheet') setActiveTab(key)
                      window.scrollTo({ top: 0 })
                    }}
                    className={`h-[60px] min-w-0 px-0.5 pt-1.5 pb-1 flex flex-col items-center justify-center gap-0.5 text-[13px] leading-none font-bold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F2C230] ${
                      active
                        ? 'bg-paper text-ink shadow-[inset_0_4px_0_#E5348B]'
                        : 'text-[#E4D6F8] active:bg-[#372059]'
                    }`}
                  >
                    <IconComp className={`w-7 h-7 shrink-0 transition-transform ${active ? '-translate-y-px scale-110' : ''}`} />
                    <span className="truncate max-w-full">{label}</span>
                  </button>
                )
              })}
            </nav>
          </>
        )}
      </div>

      {/* Pilha flutuante das três últimas rolagens */}
      <DiceRollStack
        rolls={rolls}
        onClose={(rollId) => setRolls((prev) => prev.filter((item) => item.id !== rollId))}
      />

      {/* Seletor Visual dos 6 Dados */}
      {pickerAttr && (
        <DiePickerPopover
          attributeId={pickerAttr}
          hint={presets?.attributes.find((a) => a.id === pickerAttr)?.hint}
          attributes={state.data.attributes}
          onSelect={(die) => {
            setAttrRollSeq((prev) => ({ ...prev, [pickerAttr]: 0 }))
            dispatch({ type: 'SET_ATTRIBUTE_DIE', id: pickerAttr, die })
          }}
          onClose={() => setPickerAttr(null)}
        />
      )}

      {/* Painel de Consentimento v1.1 */}
      {consentOpen && (
        <ConsentModal
          consent={state.data.consent}
          intimacyOptions={intimacyOptions}
          emptyLabel={intimacyEmptyLabel}
          rules={intimacyRules}
          ageGroup={state.data.identity.age_group}
          age={state.data.identity.age}
          onChange={(patch) => dispatch({ type: 'UPDATE_CONSENT', patch })}
          onClose={() => setConsentOpen(false)}
        />
      )}

      {/* Menu de tropos (prévia + Aplicar) */}
      {archetypeMenuOpen && (
        <ArchetypeMenu
          presets={presets}
          initialId={matchedArchetype?.id ?? null}
          ageGroup={state.data.identity.age_group}
          willReplace={archetypeWillReplace}
          onClose={() => setArchetypeMenuOpen(false)}
          onApply={(archetype, selection) => {
            setAttrRollSeq({})
            if (presets) dispatch({ type: 'APPLY_ARCHETYPE', archetype, presets, selection })
            setArchetypeMenuOpen(false)
          }}
        />
      )}

      {/* Menu de pontos fortes */}
      {strengthMenuOpen && (
        <StrengthMenu
          strengths={presets?.strengths ?? []}
          ownedNames={state.data.strengths.map((st) => st.name)}
          onClose={() => setStrengthMenuOpen(false)}
          onPick={(preset) => {
            dispatch({
              type: 'ADD_STRENGTH',
              strength: {
                id: crypto.randomUUID(),
                name: preset?.name ?? '',
                description: preset?.description ?? '',
              },
            })
            setStrengthMenuOpen(false)
          }}
        />
      )}

      {/* Diálogo de ferimento (adicionar ou editar) */}
      {injuryModal.open && (
        <InjuryDialog
          initial={injuryModal.editing}
          onClose={() => setInjuryModal({ open: false, editing: null })}
          onSave={(draft) => {
            if (injuryModal.editing) {
              dispatch({
                type: 'UPDATE_INJURY',
                id: injuryModal.editing.id,
                patch: draft,
              })
            } else {
              dispatch({
                type: 'ADD_INJURY',
                injury: {
                  id: crypto.randomUUID(),
                  ...draft,
                },
              })
            }
            setInjuryModal({ open: false, editing: null })
          }}
        />
      )}

      {/* Diálogo de Conflito 409 */}
      {conflictVersion !== null && (
        <ConfirmDialog
          titleId="conflict-dialog-title"
          title={`Conflito de versão (v${conflictVersion})`}
          testId="conflict-dialog"
          alert
          actions={[
            {
              label: "Recarregar do servidor",
              tone: "neutral",
              icon: <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />,
              onClick: () => void handleReloadFromServer(),
            },
            {
              label: "Sobrescrever com minhas alterações",
              tone: "danger",
              icon: <Save className="w-4 h-4 shrink-0" aria-hidden="true" />,
              onClick: () => void handleSave(conflictVersion),
            },
          ]}
        >
          Esta ficha foi salva em outro lugar enquanto você editava (versão atual no servidor: v{conflictVersion}). Escolha como continuar:
        </ConfirmDialog>
      )}

      {/* Convidado: sair perde a ficha (não há o que salvar) */}
      {leaveConfirmOpen && guest && (
        <ConfirmDialog
          titleId="leave-confirm-title"
          title="Sair da ficha de convidado?"
          testId="unsaved-dialog"
          actions={[
            { label: 'Continuar na ficha', tone: 'neutral', onClick: () => setLeaveConfirmOpen(false) },
            { label: 'Sair', tone: 'danger', testId: 'guest-leave', onClick: () => navigate(guestLeaveTo) },
          ]}
        >
          O que você fez aqui será perdido.
        </ConfirmDialog>
      )}

      {/* Convidado: começar do zero */}
      {guestResetOpen && (
        <ConfirmDialog
          titleId="guest-reset-title"
          title="Começar do zero?"
          testId="guest-reset-dialog"
          actions={[
            { label: 'Cancelar', tone: 'neutral', onClick: () => setGuestResetOpen(false) },
            {
              label: 'Começar do zero',
              tone: 'danger',
              testId: 'guest-reset-confirm',
              icon: <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />,
              onClick: handleGuestReset,
            },
          ]}
        >
          A ficha volta em branco e o retrato sai.
        </ConfirmDialog>
      )}

      {/* Confirmação ao Sair sem Salvar */}
      {leaveConfirmOpen && !guest && (
        <ConfirmDialog
          titleId="leave-confirm-title"
          title="Alterações não salvas"
          testId="unsaved-dialog"
          actions={[
            { label: "Continuar editando", tone: "neutral", disabled: leaveSaving, onClick: () => setLeaveConfirmOpen(false) },
            { label: "Sair sem salvar", tone: "danger", disabled: leaveSaving, onClick: () => navigate(backTo) },
            {
              label: leaveSaving ? "Salvando..." : "Salvar e sair",
              tone: "primary",
              testId: "unsaved-save",
              disabled: leaveSaving,
              icon: <Save className="w-4 h-4 shrink-0" aria-hidden="true" />,
              // Se o salvamento falhar (ou algo mudar durante ele), o aviso fecha e o erro (ou o conflito de versão) aparece na ficha.
              onClick: () => {
                setLeaveSaving(true)
                void handleSave().then((ok) => {
                  setLeaveSaving(false)
                  if (ok) navigate(backTo)
                  else setLeaveConfirmOpen(false)
                })
              },
            },
          ]}
        >
          Você tem alterações ainda não salvas no servidor. Deseja sair mesmo assim?
        </ConfirmDialog>
      )}

      {/* Recorte do Retrato */}
      {cropFile && (
        <PortraitCropDialog
          key={cropOpenSeq}
          file={cropFile}
          onCancel={() => setCropFile(null)}
          onConfirm={handleConfirmPortraitCrop}
        />
      )}

      {/* Visão exclusiva para Impressão A4 */}
      {notebookPrinting ? (
        <NotebookPrintView
          notebook={state.data.notebook}
          characterName={state.data.identity.name}
          archetype={state.data.identity.archetype}
          campaignName={sheetCampaign?.name ?? null}
          portraitUrl={portraitUrl}
        />
      ) : (
        <PrintSheetView
          data={state.data}
          portraitUrl={portraitUrl}
          intimacyOptions={intimacyOptions}
          intimacyEmptyLabel={intimacyEmptyLabel}
        />
      )}
    </>
  )
}

/** Botão do dado do atributo: o dado novo entra quicando/girando; balança ao rolar e sobe de leve no hover. */
function AttrDieButton({
  attrId,
  die,
  mode,
  rollSeq,
  onActivate,
}: {
  attrId: AttributeId
  die: DieType | null
  mode: DiceMode
  rollSeq: number
  onActivate: () => void
}) {
  const bump = useBump(die)
  const label = ATTRIBUTE_LABELS[attrId]
  const ariaLabel =
    mode === 'roll' && die !== null
      ? `Rolar ${die} de ${label}`
      : `Dado de ${label}: ${die ?? 'sem dado'}. Clique para trocar`

  return (
    <button
      type="button"
      data-testid={`attr-${attrId}-die`}
      data-die={die ?? ''}
      aria-label={ariaLabel}
      onClick={onActivate}
      className="kob-die-btn group relative my-0.5 tall:my-0 flex flex-col items-center justify-center rounded-lg cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B]"
    >
      {/* Em edição o dado treme de leve, cada um num tempo; para ao passar o mouse ou ao receber foco */}
      <span
        className={`block ${mode === 'edit' ? 'kob-die-jiggle' : ''}`}
        style={{ animationDelay: `${ATTRIBUTE_ORDER.indexOf(attrId) * -110}ms` }}
      >
        <span key={bump} className={`block ${bump > 0 ? 'kob-die-in' : ''}`}>
          <span key={rollSeq} className={`block ${rollSeq > 0 ? 'kob-die-rolling' : ''}`}>
            <PolyhedralDie
              die={die}
              className="w-[72px] h-[72px] sm:w-[76px] sm:h-[76px] xl:w-[88px] xl:h-[88px]"
            />
          </span>
        </span>
      </span>
      <span className="mt-0.5 px-2 py-0.5 rounded-full bg-[#26153F] text-[#FFFDF7] text-xs font-bold leading-none">
        {die ?? 'escolher'}
      </span>
    </button>
  )
}

/** Selo do modificador efetivo do atributo: dá um pulso quando muda e mostra penalidade de desvantagens. */
function AttrBonus({
  attrId,
  baseBonus,
  penalty,
  effective,
}: {
  attrId: AttributeId
  baseBonus: number
  penalty: number
  effective: number
}) {
  const bump = useBump(`${effective}:${penalty}`)
  const effectiveText = effective > 0 ? `+${effective}` : `${effective}`
  const baseText = baseBonus > 0 ? `+${baseBonus}` : `${baseBonus}`
  const hasPenalty = penalty > 0
  const injuryTitle = `Base ${baseText}, desvantagens −${penalty}`

  return (
    <span
      key={bump}
      data-testid={`attr-${attrId}-bonus`}
      title={hasPenalty ? injuryTitle : undefined}
      className={`min-w-[28px] sm:min-w-[30px] inline-flex items-center justify-center gap-0.5 text-center text-[15px] font-bold px-1 sm:px-1.5 py-0.5 rounded ${
        bump > 0 ? 'kob-bump' : ''
      } ${
        hasPenalty
          ? 'bg-blush text-cherry border border-[#B8282E]'
          : effective !== 0
            ? 'bg-[#F2C230] text-ink border border-line'
            : 'text-muted'
      }`}
    >
      <span data-testid={`attr-total-${attrId}`} data-value={String(effective)}>
        {effectiveText}
      </span>
      {hasPenalty && (
        <span
          data-testid={`attr-injury-${attrId}`}
          data-value={String(-penalty)}
          title={injuryTitle}
          aria-label={injuryTitle}
          className="inline-flex items-center text-cherry shrink-0"
        >
          <Bandage className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      )}
    </span>
  )
}
