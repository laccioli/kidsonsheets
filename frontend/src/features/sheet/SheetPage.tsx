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
import { useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  ChevronDown,
  Download,
  FileJson,
  Info,
  Loader2,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { AutoTextarea } from '../../components/AutoTextarea'
import { api, ApiError } from '../../lib/api'
import { clearDraft, loadDraft, saveDraft, type SheetDraft } from '../../lib/draft'
import { DEFAULT_INTIMACY_RULES, sanitizeIntimacy } from '../../lib/intimacy'
import { buildExportPayload, downloadJsonFile, normalizeSheetData } from '../../lib/export'
import { fetchImageAsDataUrl, resizePortraitFile } from '../../lib/image'
import { useBump } from '../../lib/motion'
import type { Presets } from '../../types/presets'
import {
  AGE_GROUP_LABELS,
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  DEFAULT_INTIMACY_EMPTY_LABEL,
  DEFAULT_INTIMACY_OPTIONS,
  formatConsentSummary,
  type AgeGroupId,
  type AttributeId,
  type DieType,
  type Identity,
} from '../../types/sheet'
import { useAuth } from '../auth/AuthContext'
import { ArchetypeMenu } from './components/ArchetypeMenu'
import { ConfirmDialog } from './components/ConfirmDialog'
import { BackpackTab } from './components/BackpackTab'
import { BikeDescription } from './components/BikeDescription'
import { BikeInfoPanel } from './components/BikeInfoPanel'
import { ConsentModal } from './components/ConsentModal'
import { DetailsTab } from './components/DetailsTab'
import { NotebookTab } from './components/NotebookTab'
import { PrintSheetView } from './components/PrintSheetView'
import { RelationshipsTab } from './components/RelationshipsTab'
import { StrengthMenu } from './components/StrengthMenu'
import { TokenButton, type TokenFx } from './components/TokenButton'
import { DiePickerPopover } from './dice/DiePickerPopover'
import { PolyhedralDie } from './dice/PolyhedralDie'
import {
  BikeBlockIcon,
  ConsentBlockIcon,
  SuburbanNightBackdrop,
  TabBackpackIcon,
  TabDetailsIcon,
  TabNotebookIcon,
  TabRelationshipsIcon,
  TabSheetIcon,
  TokenBlockIcon,
} from './icons/KobIcons'
import { countFilled, createInitialEditorState, nextFill, sheetReducer } from './sheetReducer'

type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error'
type ActiveTab = 'details' | 'backpack' | 'relationships' | 'notebook'
type MobileView = 'sheet' | ActiveTab

export function SheetPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { clearSession } = useAuth()

  const [state, dispatch] = useReducer(sheetReducer, undefined, createInitialEditorState)
  const [presets, setPresets] = useState<Presets | null>(null)
  const [portraitUrl, setPortraitUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [saveErrorMsg, setSaveErrorMsg] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<ActiveTab>('details')
  const [mobileView, setMobileView] = useState<MobileView>('sheet')
  const [tokenFx, setTokenFx] = useState<Record<number, TokenFx>>({})
  const [savePulse, setSavePulse] = useState(0)

  const [exportOpen, setExportOpen] = useState(false)
  const [consentOpen, setConsentOpen] = useState(false)
  const [pickerAttr, setPickerAttr] = useState<AttributeId | null>(null)
  const [uploadingPortrait, setUploadingPortrait] = useState(false)
  const [portraitError, setPortraitError] = useState<string | null>(null)

  const [draftNotice, setDraftNotice] = useState<string | null>(null)
  const [staleDraftPrompt, setStaleDraftPrompt] = useState<SheetDraft | null>(null)
  const [conflictVersion, setConflictVersion] = useState<number | null>(null)
  const [archetypeMenuOpen, setArchetypeMenuOpen] = useState(false)
  const [strengthMenuOpen, setStrengthMenuOpen] = useState(false)
  const [bikeInfoOpen, setBikeInfoOpen] = useState(false)
  const [bikeInfoFocus, setBikeInfoFocus] = useState<'color' | 'upgrade' | null>(null)
  const [consentAdjusted, setConsentAdjusted] = useState<string | null>(null)
  const [ageEditing, setAgeEditing] = useState(false)
  const [ageNotice, setAgeNotice] = useState<string | null>(null)
  const ageDebounce = useRef<number | null>(null)
  const ageNoticeTimer = useRef<number | null>(null)
  const ageDirtyWhileFocusedRef = useRef(false)
  const ageGroupBoxRef = useRef<HTMLDivElement | null>(null)
  const [bikeExpanded, setBikeExpanded] = useState(false)
  const [bikeDescFocused, setBikeDescFocused] = useState(false)
  const bikeDescRef = useRef<HTMLTextAreaElement | null>(null)
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)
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
          api.sheets.get(id!),
          api.presets.get().catch(() => null),
        ])
        if (cancelled) return

        const loadRules = presetsOut?.intimacy_rules ?? DEFAULT_INTIMACY_RULES
        const serverData = normalizeSheetData(sheetOut.data, loadRules)
        setPresets(presetsOut)
        setPortraitUrl(sheetOut.portrait_url)

        const draft = loadDraft(id!)
        if (draft) {
          const normalizedDraft = normalizeSheetData(draft.data, loadRules)
          const differs = JSON.stringify(normalizedDraft) !== JSON.stringify(serverData)
          if (!differs) {
            clearDraft(id!)
            dispatch({ type: 'LOAD', data: serverData, version: sheetOut.version, dirty: false })
            setSaveStatus('saved')
          } else if (draft.base_version === sheetOut.version) {
            dispatch({ type: 'LOAD', data: normalizedDraft, version: sheetOut.version, dirty: true })
            setSaveStatus('dirty')
            setDraftNotice('Rascunho local restaurado')
          } else if (draft.base_version < sheetOut.version) {
            dispatch({ type: 'LOAD', data: serverData, version: sheetOut.version, dirty: false })
            setSaveStatus('saved')
            setStaleDraftPrompt({ ...draft, data: normalizedDraft })
          } else {
            dispatch({ type: 'LOAD', data: serverData, version: sheetOut.version, dirty: false })
            setSaveStatus('saved')
          }
        } else {
          dispatch({ type: 'LOAD', data: serverData, version: sheetOut.version, dirty: false })
          setSaveStatus('saved')
        }
      } catch (err) {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 401) {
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
  }, [id, clearSession, navigate])

  useEffect(() => {
    if (state.dirty && saveStatus === 'saved') {
      setSaveStatus('dirty')
    }
  }, [state.dirty, saveStatus])

  // Debounced localStorage draft (~1s)
  useEffect(() => {
    if (!id || loading || !state.dirty) return
    const timer = window.setTimeout(() => {
      saveDraft(id, state.version, state.data)
    }, 950)
    return () => window.clearTimeout(timer)
  }, [id, loading, state.dirty, state.version, state.data])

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

  const handleSave = useCallback(
    async (overrideVersion?: number) => {
      if (!id) return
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
        const updated = await api.sheets.update(id, targetVersion, toSave)
        const normalized = normalizeSheetData(updated.data, rulesRef.current)
        dispatch({ type: 'MARK_SAVED', version: updated.version, data: normalized })
        clearDraft(id)
        setDraftNotice(null)
        setConflictVersion(null)
        setSaveStatus('saved')
        setSavePulse((n) => n + 1)
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearSession()
          navigate('/login', { replace: true })
          return
        }
        if (err instanceof ApiError && err.status === 409 && err.code === 'version_conflict') {
          setConflictVersion(err.currentVersion ?? targetVersion + 1)
          setSaveStatus('error')
          setSaveErrorMsg(err.message)
          return
        }
        setSaveStatus('error')
        setSaveErrorMsg(
          err instanceof ApiError ? err.message : 'Falha ao salvar a ficha.',
        )
      }
    },
    [id, clearSession, navigate],
  )

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        void handleSave()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [handleSave])

  const handleReloadFromServer = async () => {
    if (!id) return
    try {
      const fresh = await api.sheets.get(id)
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

  const consentHasAny = useMemo(
    () =>
      state.data.consent.intimacy.length > 0 ||
      state.data.consent.notes.trim().length > 0,
    [state.data.consent],
  )

  const selectedAgeGroup = useMemo(() => {
    if (!presets || !state.data.identity.age_group) return null
    return presets.age_groups.find((g) => g.id === state.data.identity.age_group) ?? null
  }, [presets, state.data.identity.age_group])

  const selectedAgeGroupLabel =
    selectedAgeGroup?.label ??
    (state.data.identity.age_group ? AGE_GROUP_LABELS[state.data.identity.age_group] : null)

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

  const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const bikeColorOffList =
    !!presets &&
    state.data.bike.color.trim() !== '' &&
    !presets.bike_colors.some((o) => sameName(o.name, state.data.bike.color))
  const bikeUpgradeOffList =
    !!presets &&
    state.data.bike.upgrade.trim() !== '' &&
    !presets.bike_upgrades.some((o) => sameName(o.name, state.data.bike.upgrade))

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

  const handlePortraitFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file || !id) return

    setPortraitError(null)
    setUploadingPortrait(true)
    try {
      const { blob, filename } = await resizePortraitFile(file)
      const res = await api.sheets.uploadPortrait(id, blob, filename)
      setPortraitUrl(res.portrait_url)
    } catch (err) {
      setPortraitError(
        err instanceof ApiError ? err.message : 'Erro ao enviar o retrato.',
      )
    } finally {
      setUploadingPortrait(false)
    }
  }

  const handleDeletePortrait = async () => {
    if (!id || !portraitUrl) return
    setPortraitError(null)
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
    const portraitDataUrl = portraitUrl ? await fetchImageAsDataUrl(portraitUrl) : null
    const payload = buildExportPayload(state.data, portraitDataUrl)
    downloadJsonFile(payload, state.data.identity.name)
  }

  const handlePrint = () => {
    setExportOpen(false)
    window.print()
  }

  const handleBackToList = () => {
    if (state.dirty) {
      setLeaveConfirmOpen(true)
    } else {
      navigate('/')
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

  const handleToggleBikeCard = () => {
    setBikeExpanded((prev) => {
      const next = !prev
      if (!next && bikeDescFocused) {
        bikeDescRef.current?.blur()
      }
      return next
    })
  }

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
          className="min-h-[44px] px-5 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] text-[#17111F] font-display text-lg uppercase cursor-pointer"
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

        {/* Barra de Topo Compacta */}
        <header className="relative max-lg:sticky max-lg:top-0 z-30 shrink-0 h-12 border-b-2 border-[#11081F] bg-[#26153F]/95 px-3 sm:px-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleBackToList}
              aria-label="Voltar para Meu anuário"
              className="min-h-[44px] lg:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border-2 border-[#6B3FA0] bg-[#1B0F2E] hover:bg-[#38205C] text-xs font-bold text-[#F3EADB] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Meu anuário</span>
            </button>

            <div className="min-w-0 flex items-baseline gap-2">
              <span className="font-display text-xl uppercase tracking-wide text-[#FFFDF7] truncate">
                {state.data.identity.name.trim() || 'Nova Ficha'}
              </span>
              <span className="hidden md:inline font-brush text-base text-[#E5348B]">
                Kids on Bikes · v{state.version}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isMobileView && saveStatusPill}

            {!isMobileView && (
              <button
                type="button"
                data-testid="sheet-save"
                disabled={saveStatus === 'saving'}
                onClick={() => void handleSave()}
                title="Salvar ficha (Ctrl+S)"
                className="inline-flex min-h-[36px] items-center gap-1.5 px-4 py-1 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 font-display text-base uppercase tracking-wider text-[#17111F] shadow-[2px_2px_0_#11081F] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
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
                className="min-h-[44px] lg:min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border-2 border-[#6B3FA0] bg-[#1B0F2E] hover:bg-[#38205C] text-xs font-bold text-[#F3EADB] cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F2C230]"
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
                    className="w-full min-h-[44px] px-3.5 py-2 text-left text-[15px] font-bold flex items-center gap-2.5 hover:bg-[#EAE0CE] cursor-pointer"
                  >
                    <FileJson className="w-4 h-4 text-[#166960]" aria-hidden="true" />
                    <span>Baixar JSON</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="export-print"
                    onClick={handlePrint}
                    className="w-full min-h-[44px] px-3.5 py-2 text-left text-[15px] font-bold flex items-center gap-2.5 hover:bg-[#EAE0CE] cursor-pointer"
                  >
                    <Printer className="w-4 h-4 text-[#B51766]" aria-hidden="true" />
                    <span>Imprimir / PDF</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Avisos flutuantes de rascunho / erro */}
        {(draftNotice || staleDraftPrompt || (saveErrorMsg && !conflictVersion)) && (
          <div className="relative z-20 shrink-0 px-3 sm:px-5 pt-1.5 space-y-1 max-w-[1440px] w-full mx-auto">
            {draftNotice && (
              <div className="rounded-lg border-2 border-[#F2C230] bg-[#2D200B] px-3 py-1 text-xs font-medium text-[#FFFDF7] flex items-center justify-between gap-2">
                <span>{draftNotice} — salve para gravar no servidor.</span>
                <button
                  type="button"
                  onClick={() => {
                    if (id) clearDraft(id)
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
                    className="px-2.5 py-1 rounded bg-[#F2C230] text-[#17111F] font-bold cursor-pointer"
                  >
                    Usar rascunho
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (id) clearDraft(id)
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
        <main className="relative flex-1 min-h-0 max-w-[1440px] w-full mx-auto px-3 py-2.5 pb-[calc(11rem+env(safe-area-inset-bottom,0px))] lg:pb-2.5 grid grid-cols-1 xl:grid-cols-[1.46fr_1fr] gap-3">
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
              <div className="flex flex-col min-[400px]:flex-row gap-3 sm:gap-3.5 items-center min-[400px]:items-start">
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
                    disabled={uploadingPortrait}
                    onClick={() => portraitInputRef.current?.click()}
                    aria-label="Enviar retrato do personagem"
                    className="group w-[100px] h-[120px] max-[399px]:w-[120px] max-[399px]:h-[140px] sm:w-[136px] sm:h-[160px] xl:w-[146px] xl:h-[170px] tall:w-[130px] tall:h-[152px] bg-[#FFFDF7] p-2 pb-6 border-2 border-[#17111F] shadow-[3px_3px_0_#17111F] -rotate-[1.5deg] hover:rotate-0 transition-transform relative flex items-center justify-center overflow-hidden cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B]"
                  >
                    {portraitUrl ? (
                      <img
                        src={portraitUrl}
                        alt={`Retrato de ${state.data.identity.name || 'personagem'}`}
                        className="w-full h-full object-cover bg-[#26153F]"
                      />
                    ) : (
                      <div className="w-full h-full bg-[#EAE0CE] flex flex-col items-center justify-center text-[#5E4E70] gap-1.5">
                        <Camera className="w-7 h-7 text-[#6B3FA0]" aria-hidden="true" />
                        <span className="text-xs font-bold">Colar foto</span>
                      </div>
                    )}
                    {uploadingPortrait && (
                      <div className="absolute inset-0 bg-[#17111F]/60 flex items-center justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
                      </div>
                    )}
                  </button>
                  {portraitUrl && (
                    <button
                      type="button"
                      onClick={() => void handleDeletePortrait()}
                      className="mt-1 text-xs font-bold text-[#B8282E] hover:underline cursor-pointer"
                    >
                      Remover foto
                    </button>
                  )}
                  {portraitError && (
                    <p className="mt-0.5 text-xs font-semibold text-[#B8282E] max-w-[140px] text-center">
                      {portraitError}
                    </p>
                  )}
                </div>

                {/* Campos de Identidade sem cara de formulário */}
                <div className="flex-1 min-w-0 w-full space-y-3 tall:space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <label
                        htmlFor="identity-name"
                        className="block text-xs font-bold uppercase tracking-wider text-[#5E4E70]"
                      >
                        Nome do Personagem
                      </label>
                      <input
                        id="identity-name"
                        data-testid="identity-name"
                        type="text"
                        maxLength={80}
                        value={state.data.identity.name}
                        onChange={(e) =>
                          dispatch({ type: 'UPDATE_IDENTITY', patch: { name: e.target.value } })
                        }
                        placeholder="Ex: Michael Wheeler"
                        className="kob-ink-field w-full px-1.5 py-0.5 font-display text-[32px] sm:text-[34px] uppercase tracking-wide leading-[1.05] text-[#17111F]"
                      />
                    </div>
                    <span
                      className="hidden sm:inline-block font-brush text-xl text-[#E5348B] -rotate-3 shrink-0 pt-1"
                      aria-hidden="true"
                    >
                      2ª Edição
                    </span>
                  </div>

                  {/* Linha com Tropo, Idade e Faixa: rótulos na mesma linha de base, Idade e Faixa em par de caixas */}
                  <div className="grid grid-cols-2 lg:grid-cols-[minmax(0,1fr)_128px_136px] gap-x-3 gap-y-2.5 items-start">
                    <div className="col-span-2 lg:col-span-1 min-w-0 flex flex-col">
                      <label
                        htmlFor="archetype-input"
                        className="block text-xs font-bold uppercase tracking-wider leading-4 text-[#5E4E70] mb-1 truncate"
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
                          className="kob-ink-field flex-1 min-w-0 h-full px-1.5 py-0.5 text-[15px] font-bold text-[#17111F]"
                        />
                        <button
                          type="button"
                          data-testid="archetype-list"
                          aria-haspopup="dialog"
                          onClick={() => setArchetypeMenuOpen(true)}
                          title="Ver a lista de tropos do livro"
                          className="h-[36px] max-lg:h-[44px] px-2.5 py-0.5 rounded-md border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] text-[15px] font-bold text-[#17111F] shrink-0 cursor-pointer shadow-[2px_2px_0_#17111F]"
                        >
                          Lista
                        </button>
                      </div>
                    </div>

                    <div className="min-w-0 flex flex-col">
                      <label
                        htmlFor="identity-age"
                        className="block text-xs font-bold uppercase tracking-wider leading-4 text-[#5E4E70] mb-1 truncate"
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
                          className="flex-1 w-full min-w-0 h-full bg-transparent border-0 px-0.5 py-0 text-[15px] font-bold text-[#17111F] placeholder:text-[#6E5D80] placeholder:font-bold text-center focus:outline-none"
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
                        className="block text-xs font-bold uppercase tracking-wider leading-4 text-[#5E4E70] mb-1 truncate"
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
                        <span className={`truncate ${selectedAgeGroupLabel ? 'text-[#17111F]' : 'text-[#6E5D80]'}`}>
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
                        <span className="text-xs font-bold uppercase tracking-wider text-[#5E4E70] shrink-0">
                          Consentimento:
                        </span>
                      </div>
                      <span
                        data-testid="consent-summary"
                        className="min-w-0 max-w-full text-[15px] font-bold text-[#17111F] break-words leading-snug"
                        title={consentSummaryText}
                      >
                        {consentSummaryText}
                      </span>

                      <button
                        type="button"
                        data-testid="consent-open"
                        aria-label="Editar consentimento"
                        onClick={() => {
                          setConsentAdjusted(null)
                          setConsentOpen(true)
                        }}
                        className={`min-h-[30px] tall:min-h-[28px] inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border-2 border-[#17111F] text-xs font-bold cursor-pointer shrink-0 shadow-[2px_2px_0_#17111F] ${
                          consentHasAny
                            ? 'bg-[#E5348B] text-[#FFFDF7]'
                            : 'bg-[#FAF5EC] hover:bg-[#EAE0CE] text-[#17111F]'
                        }`}
                      >
                        <span>Editar</span>
                      </button>
                    </div>

                    {selectedAgeGroup && (
                      <div className="mt-1 tall:mt-0.5 flex flex-wrap items-center gap-2 min-w-0 max-w-full">
                        {ageBonusLocked ? (
                          <span
                            data-testid="age-bonus-status"
                            title={ageBonusText}
                            className="min-h-[24px] tall:min-h-[22px] max-w-full min-w-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border-2 border-dashed border-[#3A8F86] bg-[#E3F3EF] text-xs font-bold text-[#0F4D46]"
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
                            <span className="min-w-0 break-words">{ageBonusText}</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            data-testid="age-bonus-apply"
                            title={ageBonusText}
                            onClick={() => presets && dispatch({ type: 'APPLY_AGE_BONUS', presets })}
                            className="min-h-[32px] tall:min-h-[26px] px-2.5 py-0.5 rounded-md border-2 border-[#17111F] bg-[#3FB5A8] hover:bg-[#2F9E91] text-xs font-bold text-[#17111F] cursor-pointer"
                          >
                            Aplicar bônus ({selectedAgeGroup.label})
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  {consentAdjusted && (
                    <p
                      role="status"
                      data-testid="consent-adjusted"
                      className="flex items-start justify-between gap-2 rounded-lg border-2 border-[#C98A2C] bg-[#FDE8B8] px-3 py-1.5 text-[15px] font-semibold text-[#6B3E04] leading-snug"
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
              <div className="grid grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-2">
                {ATTRIBUTE_ORDER.map((attrId) => {
                  const attr = state.data.attributes[attrId]
                  const isDup = duplicateDice.has(attrId)
                  const bonusText = attr.bonus > 0 ? `+${attr.bonus}` : `${attr.bonus}`
                  return (
                    <div
                      key={attrId}
                      data-testid={`attr-${attrId}`}
                      className={`relative rounded-xl px-1 sm:px-2 py-1.5 sm:py-2 tall:py-1 flex flex-col items-center border-[2.5px] transition-colors ${
                        isDup
                          ? 'bg-[#FDF1D6] text-[#17111F] border-[#C97A10] shadow-[3px_3px_0_#8F5305]'
                          : 'kob-paper-sheet'
                      }`}
                    >
                      {/* Nome do atributo >= 16px (18px Londrina Solid) */}
                      <div className="w-full flex items-center justify-center gap-1 min-w-0">
                        <span className="font-display text-[16px] sm:text-[18px] uppercase tracking-wide sm:tracking-wider text-[#17111F] leading-none truncate">
                          {ATTRIBUTE_LABELS[attrId]}
                        </span>
                        {isDup && (
                          <span
                            data-testid="dice-duplicate-warning"
                            title="Dado repetido com outro atributo"
                            className="inline-flex items-center shrink-0 text-[#9E5B04]"
                          >
                            <AlertTriangle className="w-4 h-4 fill-[#F2C230] text-[#17111F]" aria-hidden="true" />
                            <span className="sr-only">Dado repetido com outro atributo</span>
                          </span>
                        )}
                      </div>

                      {/* Botão do Dado Visual (>=88px no desktop, >=72px no celular) */}
                      <AttrDieButton
                        attrId={attrId}
                        die={attr.die}
                        onOpen={() => setPickerAttr(attrId)}
                      />

                      {/* Bônus com botões - / + e selo attr-{id}-bonus */}
                      <div className="w-full mt-1 tall:mt-0.5 flex items-center justify-center gap-0.5 sm:gap-1.5">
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
                          className="w-8 sm:w-9 lg:w-6 h-6 rounded-md border border-[#17111F] bg-[#EAE0CE] hover:bg-[#F2C230] disabled:opacity-35 inline-flex items-center justify-center text-[#17111F] cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <AttrBonus attrId={attrId} bonus={attr.bonus} text={bonusText} />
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
                          className="w-8 sm:w-9 lg:w-6 h-6 rounded-md border border-[#17111F] bg-[#EAE0CE] hover:bg-[#F2C230] disabled:opacity-35 inline-flex items-center justify-center text-[#17111F] cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </section>

            {/* 3. TOKENS (FARÓIS >=60px em 1440) & BICICLETA BMX LADO A LADO */}
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(380px,0.92fr)_minmax(0,1.08fr)] gap-2.5 items-start">
              {/* Bloco de Tokens: altura própria, não acompanha a bicicleta */}
              <section
                title="Fichas de Adversidade (FA)"
                aria-label="Fichas de Adversidade (FA)"
                className="kob-paper-sheet rounded-xl px-3 py-2.5 flex flex-col min-h-0 min-w-0"
              >
                <div className="flex items-center justify-between gap-2 mb-1.5 min-w-0">
                  <div className="flex items-baseline gap-2 min-w-0 overflow-hidden">
                    <TokenBlockIcon className="w-6 h-6 shrink-0 self-center" />
                    <span className="font-display text-xl uppercase tracking-wider text-[#17111F] leading-none shrink-0">
                      TOKEN
                    </span>
                    <span data-testid="token-subtitle" className="text-xs font-semibold text-[#5E4E70] leading-none truncate">
                      Ficha de Adversidade
                    </span>
                  </div>
                  <span
                    data-testid="tokens-count"
                    aria-label={`${litTokensCount} de 5 tokens acesos`}
                    className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#EAE0CE] border border-[#17111F]/50 text-[#17111F] shrink-0"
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

              {/* Bloco da Bicicleta BMX */}
              <section
                data-expanded={bikeExpanded ? 'true' : 'false'}
                className={`rounded-xl px-3 py-2.5 border-[2.5px] transition-colors flex flex-col min-w-0 ${
                  state.data.bike.damaged
                    ? 'bg-[#FDECEB] text-[#17111F] border-[#B8282E] shadow-[4px_4px_0_#7A181D]'
                    : 'kob-paper-sheet'
                }`}
              >
                <div className="flex items-center gap-1.5 sm:gap-2 mb-1 shrink-0 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <BikeBlockIcon damaged={state.data.bike.damaged} className="w-9 h-7 shrink-0" />
                    <span className="font-display text-xl uppercase tracking-wide text-[#17111F] leading-none truncate">
                      Bicicleta
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid="bike-info"
                    aria-haspopup="dialog"
                    aria-label="Informações da bicicleta: efeito de cor e melhoria"
                    title="Efeito mecânico da cor e da melhoria"
                    onClick={() => {
                      setBikeInfoFocus(null)
                      setBikeInfoOpen(true)
                    }}
                    className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded-full border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] text-[#17111F] cursor-pointer shrink-0 shadow-[2px_2px_0_#17111F] focus-visible:outline-3 focus-visible:outline-[#E5348B]"
                  >
                    <Info className="w-4 h-4" aria-hidden="true" />
                  </button>

                  <div className="ml-auto flex items-center gap-1.5 shrink-0">
                    <label className="inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-0 text-xs font-bold cursor-pointer select-none">
                      <input
                        data-testid="bike-damaged"
                        type="checkbox"
                        checked={state.data.bike.damaged}
                        onChange={(e) =>
                          dispatch({
                            type: 'UPDATE_BIKE',
                            patch: { damaged: e.target.checked },
                          })
                        }
                        className="w-4 h-4 accent-[#B8282E]"
                      />
                      <span className={state.data.bike.damaged ? 'text-[#B8282E]' : 'text-[#4A3B5C]'}>
                        Danificada
                      </span>
                    </label>

                    <button
                      type="button"
                      data-testid="bike-description-toggle"
                      aria-expanded={bikeExpanded}
                      aria-label={bikeExpanded ? 'Recolher detalhes da bicicleta' : 'Expandir detalhes da bicicleta'}
                      title={bikeExpanded ? 'Recolher detalhes da bicicleta' : 'Expandir detalhes da bicicleta'}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={handleToggleBikeCard}
                      className="h-[30px] w-[30px] max-lg:h-11 max-lg:w-11 shrink-0 inline-flex items-center justify-center rounded-md border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] text-[#17111F] cursor-pointer p-0 focus-visible:outline-2 focus-visible:outline-[#E5348B]"
                    >
                      <ChevronDown
                        className={`w-4 h-4 kob-chevron ${bikeExpanded ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 shrink-0 min-w-0">
                  <BikePicker
                    kind="color"
                    label="Cor"
                    emptyLabel="Escolher cor"
                    value={state.data.bike.color}
                    effect={state.data.bike.color_effect}
                    offList={bikeColorOffList}
                    accent="text-[#B51766]"
                    expanded={bikeExpanded}
                    onOpen={() => setBikeInfoFocus('color')}
                    onClear={() => dispatch({ type: 'UPDATE_BIKE', patch: { color: '', color_effect: '' } })}
                  />
                  <BikePicker
                    kind="upgrade"
                    label="Melhoria"
                    emptyLabel="Escolher melhoria"
                    value={state.data.bike.upgrade}
                    effect={state.data.bike.upgrade_effect}
                    offList={bikeUpgradeOffList}
                    accent="text-[#166960]"
                    expanded={bikeExpanded}
                    onOpen={() => setBikeInfoFocus('upgrade')}
                    onClear={() => dispatch({ type: 'UPDATE_BIKE', patch: { upgrade: '', upgrade_effect: '' } })}
                  />
                </div>

                <div className="mt-1.5 min-w-0">
                  <BikeDescription
                    value={state.data.bike.description}
                    onValueChange={(v) => dispatch({ type: 'UPDATE_BIKE', patch: { description: v } })}
                    expanded={bikeExpanded}
                    focused={bikeDescFocused}
                    onFocusedChange={setBikeDescFocused}
                    fieldRef={bikeDescRef}
                  />
                </div>

                {state.data.bike.damaged && (
                  <AutoTextarea
                    singleLine
                    maxLength={300}
                    aria-label="O que está quebrado na bicicleta"
                    value={state.data.bike.damage_notes}
                    onValueChange={(v) =>
                      dispatch({
                        type: 'UPDATE_BIKE',
                        patch: { damage_notes: v },
                      })
                    }
                    placeholder="O que quebrou? (ex: corrente solta, aro torto)"
                    className="mt-1.5 w-full rounded-md border border-[#B8282E] bg-[#FFFDF7] px-2 py-1 text-[15px] font-medium text-[#7A181D] placeholder:text-[#B86E72] focus:outline-none"
                  />
                )}
              </section>
            </div>

            {/* 4. PONTOS FORTES (Cartões de leitura editáveis no lugar, rolagem interna) */}
            <section className="flex-1 min-h-[155px] tall:min-h-[150px] kob-paper-sheet rounded-xl px-3.5 py-2.5 tall:py-2 flex flex-col overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2 tall:mb-1.5 shrink-0">
                <h2 className="font-display text-xl uppercase tracking-wide text-[#17111F] leading-none">
                  Pontos Fortes ({state.data.strengths.length}/12)
                </h2>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="strength-add"
                    aria-haspopup="dialog"
                    disabled={state.data.strengths.length >= 12}
                    onClick={() => setStrengthMenuOpen(true)}
                    className="min-h-[34px] inline-flex items-center gap-1 px-3 py-1 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-50 text-[15px] font-bold text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Adicionar ponto forte</span>
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 tall:overflow-y-auto pr-1 grid grid-cols-1 md:grid-cols-2 gap-2 content-start">
                {state.data.strengths.length === 0 ? (
                  <p className="col-span-full text-[15px] text-[#5E4E70] italic py-2">
                    Nenhum ponto forte registrado ainda. Use “Adicionar ponto forte” ou aplique um tropo.
                  </p>
                ) : (
                  state.data.strengths.map((strength, idx) => (
                    <div
                      key={strength.id}
                      data-testid="strength-item"
                      className="kob-slide-in rounded-lg border-2 border-[#17111F]/25 bg-[#FAF5EC] px-2.5 py-2 tall:py-1.5 flex flex-col justify-start"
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
                          className="kob-ink-field flex-1 min-w-0 px-1 py-0.5 font-display text-lg tracking-wide text-[#17111F]"
                        />
                        <button
                          type="button"
                          aria-label={`Remover ponto forte ${strength.name || idx + 1}`}
                          onClick={() =>
                            dispatch({ type: 'REMOVE_STRENGTH', id: strength.id })
                          }
                          className="min-h-[30px] min-w-[30px] inline-flex items-center justify-center rounded text-[#B8282E] hover:bg-[#FDECEB] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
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
                        className="kob-ink-field w-full px-1 py-0.5 text-[15px] text-[#322640] leading-snug"
                      />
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
              className={`kob-paper-sheet rounded-xl flex flex-col min-h-[480px] xl:min-h-0 overflow-hidden ${
                isMobileView ? 'kob-view-in min-h-[60vh]' : ''
              }`}
            >
              {!isMobileView && (
                <div
                  role="tablist"
                  aria-label="Seções secundárias da ficha"
                  className="shrink-0 grid grid-cols-4 bg-[#26153F] border-b-[2.5px] border-[#17111F]"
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
                        className={`min-h-[54px] px-1.5 py-2 flex flex-col sm:flex-row items-center justify-center gap-1.5 border-r last:border-r-0 border-[#17111F] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F2C230] ${
                          active
                            ? 'bg-[#F3EADB] text-[#17111F] shadow-[inset_0_4px_0_#E5348B]'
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
                className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4"
              >
                <div key={panelTab} className={`h-full ${isMobileView ? '' : 'kob-view-in'}`}>
                  {panelTab === 'details' && (
                    <DetailsTab
                      details={state.data.details}
                      questionPresets={presets?.questions ?? []}
                      archetypes={presets?.archetypes ?? []}
                      archetypeName={state.data.identity.archetype}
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
                    />
                  )}

                  {panelTab === 'notebook' && (
                    <NotebookTab
                      notebook={state.data.notebook}
                      onChange={(notebook) => dispatch({ type: 'SET_NOTEBOOK', notebook })}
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
                } rounded-full border-[2.5px] border-[#17111F] font-display text-xl uppercase tracking-wider text-[#17111F] shadow-[3px_3px_0_#11081F] cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] disabled:opacity-80 ${
                  saveStatus === 'error'
                    ? 'bg-[#EF5B5B]'
                    : saveStatus === 'dirty'
                      ? 'bg-[#F2C230] ring-4 ring-[#E5348B]/70'
                      : saveStatus === 'saved'
                        ? 'bg-[#F3EADB]'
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
                        ? 'bg-[#F3EADB] text-[#17111F] shadow-[inset_0_4px_0_#E5348B]'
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

      {/* Seletor Visual dos 6 Dados */}
      {pickerAttr && (
        <DiePickerPopover
          attributeId={pickerAttr}
          hint={presets?.attributes.find((a) => a.id === pickerAttr)?.hint}
          attributes={state.data.attributes}
          onSelect={(die) =>
            dispatch({ type: 'SET_ATTRIBUTE_DIE', id: pickerAttr, die })
          }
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

      {/* Informações da bicicleta (efeito mecânico) */}
      {(bikeInfoOpen || bikeInfoFocus !== null) && (
        <BikeInfoPanel
          focus={bikeInfoFocus}
          bike={state.data.bike}
          colors={presets?.bike_colors ?? []}
          upgrades={presets?.bike_upgrades ?? []}
          draftSections={presets?.draft_sections ?? []}
          onChange={(patch) => dispatch({ type: 'UPDATE_BIKE', patch })}
          onClose={() => {
            setBikeInfoOpen(false)
            setBikeInfoFocus(null)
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

      {/* Confirmação ao Sair sem Salvar */}
      {leaveConfirmOpen && (
        <ConfirmDialog
          titleId="leave-confirm-title"
          title="Alterações não salvas"
          testId="unsaved-dialog"
          actions={[
            { label: "Continuar editando", tone: "neutral", onClick: () => setLeaveConfirmOpen(false) },
            { label: "Sair sem salvar", tone: "danger", onClick: () => navigate("/") },
          ]}
        >
          Você tem alterações ainda não salvas no servidor. Deseja sair mesmo assim?
        </ConfirmDialog>
      )}

      {/* Visão exclusiva para Impressão A4 */}
      <PrintSheetView
        data={state.data}
        portraitUrl={portraitUrl}
        intimacyOptions={intimacyOptions}
        intimacyEmptyLabel={intimacyEmptyLabel}
      />
    </>
  )
}

/** Botão do dado do atributo: o dado novo entra quicando/girando; balança de leve no hover. */
function AttrDieButton({
  attrId,
  die,
  onOpen,
}: {
  attrId: AttributeId
  die: DieType | null
  onOpen: () => void
}) {
  const bump = useBump(die)
  return (
    <button
      type="button"
      data-testid={`attr-${attrId}-die`}
      data-die={die ?? ''}
      aria-label={`Dado de ${ATTRIBUTE_LABELS[attrId]}: ${die ?? 'sem dado'}. Clique para trocar`}
      onClick={onOpen}
      className="kob-die-btn group relative my-0.5 tall:my-0 flex flex-col items-center justify-center rounded-lg cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B]"
    >
      <span key={bump} className={`block ${bump > 0 ? 'kob-die-in' : ''}`}>
        <PolyhedralDie
          die={die}
          className="w-[72px] h-[72px] sm:w-[76px] sm:h-[76px] xl:w-[88px] xl:h-[88px]"
        />
      </span>
      <span className="mt-0.5 px-2 py-0.5 rounded-full bg-[#26153F] text-[#FFFDF7] text-xs font-bold leading-none">
        {die ?? 'escolher'}
      </span>
    </button>
  )
}

/** Seletor fixo da bicicleta: mostra a escolha (ou o convite) e abre o painel; o X remove. */
function BikePicker({
  kind,
  label,
  emptyLabel,
  value,
  effect,
  offList,
  accent,
  expanded,
  onOpen,
  onClear,
}: {
  kind: 'color' | 'upgrade'
  label: string
  emptyLabel: string
  value: string
  effect: string
  offList: boolean
  accent: string
  expanded: boolean
  onOpen: () => void
  onClear: () => void
}) {
  const has = value.trim().length > 0
  // "{apelido}: {efeito}": o apelido fica em destaque; texto antigo sem apelido vira "Efeito:".
  const sep = effect.indexOf(": ")
  const effectHead = sep > 0 && sep <= 24 ? effect.slice(0, sep + 1) : "Efeito:"
  const effectRest = sep > 0 && sep <= 24 ? effect.slice(sep + 2) : effect
  return (
    <div className="min-w-0">
      <span className="block text-xs font-bold text-[#5E4E70]">{label}</span>
      <div className="flex items-stretch gap-1">
        <button
          type="button"
          data-testid={`bike-${kind}`}
          data-empty={has ? 'false' : 'true'}
          aria-haspopup="dialog"
          aria-label={has ? `${label}: ${value.trim()}. Trocar` : emptyLabel}
          title={has ? value.trim() : emptyLabel}
          onClick={onOpen}
          className={`kob-ink-field flex-1 min-w-0 min-h-[30px] inline-flex items-center justify-between gap-1 px-1.5 py-0.5 text-left text-[15px] leading-tight cursor-pointer ${
            has ? 'font-semibold text-[#17111F]' : 'font-normal text-[#6E5D80]'
          }`}
        >
          <span className={expanded ? 'min-w-0 break-words whitespace-normal' : 'min-w-0 truncate'}>
            {has ? value.trim() : emptyLabel}
          </span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[#6B3FA0]" aria-hidden="true" />
        </button>
        {has && (
          <button
            type="button"
            data-testid={`bike-${kind}-clear`}
            aria-label={`Remover ${label.toLowerCase()}`}
            title={`Remover ${label.toLowerCase()}`}
            onClick={onClear}
            className="h-[30px] w-[30px] shrink-0 self-start inline-flex items-center justify-center rounded-md border border-[#17111F]/40 bg-[#EAE0CE] hover:bg-[#F2C230] text-[#17111F] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
      {offList && has && (
        <span className="mt-0.5 ml-1.5 inline-block rounded border border-dashed border-[#8A4F08] px-1 text-[12px] font-bold leading-4 text-[#8A4F08]">
          fora da lista
        </span>
      )}
      {effect.trim() && (
        <p
          data-testid={`bike-${kind}-effect-line`}
          title={effect}
          className={`mt-0.5 px-1.5 text-[13px] leading-snug text-[#322640] ${
            expanded ? 'break-words' : 'line-clamp-2'
          }`}
        >
          <strong className={accent}>{effectHead}</strong> {effectRest}
        </p>
      )}
    </div>
  )
}

/** Selo do bônus do atributo: dá um pulso quando o valor muda. */
function AttrBonus({ attrId, bonus, text }: { attrId: AttributeId; bonus: number; text: string }) {
  const bump = useBump(bonus)
  return (
    <span
      key={bump}
      data-testid={`attr-${attrId}-bonus`}
      className={`min-w-[28px] sm:min-w-[30px] text-center text-[15px] font-bold px-1 sm:px-1.5 py-0.5 rounded ${bump > 0 ? 'kob-bump' : ''} ${
        bonus !== 0 ? 'bg-[#F2C230] text-[#17111F] border border-[#17111F]' : 'text-[#4A3B5C]'
      }`}
    >
      {text}
    </span>
  )
}
