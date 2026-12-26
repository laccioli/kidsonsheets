import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Loader2, Maximize, Minus, Plus, type LucideIcon } from 'lucide-react'
import '@fontsource/bitter/400.css'
import '@fontsource/bitter/400-italic.css'
import '@fontsource/bitter/700-italic.css'
import '@fontsource/dm-sans/500-italic.css'
import '@fontsource/dm-sans/700-italic.css'
import '@fontsource/ibm-plex-mono/400-italic.css'
import '@fontsource/ibm-plex-mono/700.css'
import '@fontsource/ibm-plex-mono/700-italic.css'
import { AppNav } from '../../components/AppNav'
import { ThemeSwitch } from '../../components/ThemeSwitch'
import { api, ApiError } from '../../lib/api'
import { usePageTitle } from '../../lib/title'
import type { BoardFrame, BoardKind, BoardLettering } from '../../types/board'
import { useAuth } from '../auth/AuthContext'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'
import { BoardCanvas } from './BoardCanvas'
import { BoardCropDialog } from './BoardCropDialog'
import { isBoardPhoto, PHOTO_TYPE_ERROR, readBoardPhoto, shrinkBoardPhoto } from './boardImage'
import { ARROWS, DESKTOP, isCommand, LETTERING_KEYS } from './boardKeys'
import { hasText, KIND_WIDTH, nextTilt } from './boardKinds'
import { BoardMotion, type Point } from './boardMotion'
import { BoardGroupBar, BoardLinkBar, BoardSelectionBar } from './BoardSelectionBar'
import { BoardShortcuts } from './BoardShortcuts'
import { BoardToolbar } from './BoardToolbar'
import {
  caretRect,
  inBoardField,
  isTyping,
  readFont,
  readSign,
  saveFont,
  saveSign,
  type BoardWriter,
  type WritingStart,
} from './boardWriting'
import type { BoardGestureHandlers, BoardLinking } from './useBoardGestures'
import { useBoardIntake } from './useBoardIntake'
import { useBoardLive } from './useBoardLive'
import { useBoardNudge } from './useBoardNudge'
import { useBoardSync, type BoardPiece } from './useBoardSync'

const NAME_RETRY_MS = 5_000
/** 44rem: abaixo disso a barra da peça fica encaixada na base. */
const WIDE = '(min-width: 44rem)'
/** Fotos coladas ou arrastadas de uma vez, e o quanto cada uma desvia da anterior. */
const PHOTOS_AT_ONCE = 6
const FAN_PX = 34
const PHOTO_LIMIT = `Até ${PHOTOS_AT_ONCE} fotos por vez.`
/** Quanto a cópia desce e vai para a direita do original. */
const COPY_PX = 24
const LIMIT = 6000
const NOTE_MAX = 600
/** Passo das setas, em px do quadro; o segundo é com `Shift`. */
const NUDGE_PX = 10
const NUDGE_FAR_PX = 50

const TOP_BUTTON =
  'min-h-[44px] min-w-[44px] min-[70rem]:min-h-[36px] min-[70rem]:min-w-[36px] inline-flex items-center justify-center gap-2 text-sm font-bold text-ink hover:bg-well cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-grape'
const TOP_BOX = 'rounded-lg border-2 border-line bg-paper text-ink shadow-[3px_3px_0_#11081F]'

type Selection = { type: 'pieces'; uids: number[] } | { type: 'thread'; uid: number }

/** Duplicação em curso: o desvio, as cópias já feitas e as peças que ficaram marcadas. */
interface CopyRun {
  dx: number
  dy: number
  copies: number[]
  shown: number[]
}

/** Coordenada dentro dos limites do quadro. */
function onBoard(value: number): number {
  return Math.min(LIMIT, Math.max(-LIMIT, Math.round(value)))
}

/** Texto de fora vira corpo de nota: só texto puro, até o limite dela. */
function noteBody(text: string): string {
  return [...text.trim().slice(0, NOTE_MAX * 4).replace(/\r\n?/g, '\n')].slice(0, NOTE_MAX).join('').trimEnd()
}

function shell(children: ReactNode, withNav = true) {
  return (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col">
      <SuburbanNightBackdrop variant="list" />
      {withNav && <AppNav active="campaigns" />}
      <main className="relative z-10 flex-1 flex flex-col max-w-[1464px] w-full mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>
    </div>
  )
}

function NotFound() {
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
        <h1 className="font-display text-3xl uppercase tracking-wide text-ink">Mesa não encontrada</h1>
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

export function BoardPage() {
  const { id: idParam } = useParams<{ id: string }>()
  const campaignId = Number(idParam)
  if (!Number.isInteger(campaignId) || campaignId <= 0) return <NotFound />
  return <BoardView key={campaignId} campaignId={campaignId} />
}

function BoardView({ campaignId }: { campaignId: number }) {
  const { clearSession } = useAuth()
  const navigate = useNavigate()
  usePageTitle('Quadro de investigação')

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

  const { sync, state } = useBoardSync(campaignId, handleAuthError)
  const [motion] = useState(() => new BoardMotion())
  const nudge = useBoardNudge(motion, sync)
  const [name, setName] = useState('')

  const [selected, setSelected] = useState<Selection | null>(null)
  /** Peça em que se está escrevendo e onde o cursor entrou. */
  const [editing, setEditing] = useState<{ uid: number; start: WritingStart } | null>(null)
  const [linking, setLinking] = useState<BoardLinking | null>(null)
  /** Botão "Mão". */
  const [handOn, setHandOn] = useState(false)
  /** Peças na mão do ponteiro: podem não ser as selecionadas. */
  const [dragged, setDragged] = useState<number[]>([])
  /** Envios de foto em curso. */
  const [sending, setSending] = useState(0)
  /** Lista de atalhos aberta. */
  const [helping, setHelping] = useState(false)
  /** Foto com o diálogo de recorte aberto. */
  const [cropping, setCropping] = useState<number | null>(null)
  const pageRef = useRef<HTMLDivElement | null>(null)
  const photoRef = useRef<HTMLInputElement | null>(null)

  const { pieces, threads, canEdit, notice } = state
  const ready = state.status === 'ready'
  const live = useBoardLive(campaignId, ready, sync, motion)
  const pieceBy = (uid: number | null | undefined) => pieces.find((p) => p.uid === uid) ?? null
  const panning = canEdit && handOn
  // Com a "Mão" nada fica selecionado: a foto que terminar de subir nesse meio só aparece marcada depois.
  const selectable = canEdit && !panning
  const selectedPieces =
    selectable && selected?.type === 'pieces' ? pieces.filter((p) => selected.uids.includes(p.uid)) : []
  const selection = selectedPieces.map((p) => p.uid)
  const selectedPiece = selectedPieces.length === 1 ? selectedPieces[0] : null
  const selectedThread =
    selectable && selected?.type === 'thread' ? (threads.find((t) => t.uid === selected.uid) ?? null) : null
  // Peça apagada por outra pessoa ou mesa arquivada no meio: a escrita acaba sozinha.
  const edited = canEdit ? pieceBy(editing?.uid) : null
  const writing = edited && hasText(edited) ? edited.uid : null
  // Foto apagada por outra pessoa com o recorte aberto: o diálogo fecha sozinho.
  const cropped = canEdit ? pieceBy(cropping) : null
  // Origem apagada por outra pessoa no meio da ligação: volta a pedir a origem.
  const link = canEdit && linking ? { ...linking, from: pieceBy(linking.from)?.uid ?? null } : null
  const linkFrom = link?.from ?? null
  /** Ligado pelo botão "Conectar": continua ligado depois de cada linha. */
  const connecting = link !== null && !link.once

  // Conta aos outros em que peças se está mexendo. Peça recém-criada só entra com o id do servidor.
  useEffect(() => {
    const busy = writing !== null ? [writing] : canEdit ? [...selection, ...dragged] : []
    const items = pieces.filter((piece) => piece.id > 0 && busy.includes(piece.uid)).map((piece) => piece.id)
    live.hold(items, writing !== null)
  })

  // O nome da mesa é só enfeite da página: se falhar, tenta de novo sem travar o quadro.
  useEffect(() => {
    let cancelled = false
    let timer = 0
    const load = () => {
      api.campaigns
        .get(campaignId)
        .then((campaign) => {
          if (!cancelled) setName(campaign.name)
        })
        .catch((err: unknown) => {
          if (cancelled || handleAuthError(err)) return
          if (err instanceof ApiError && err.status === 404) return
          timer = window.setTimeout(load, NAME_RETRY_MS)
        })
    }
    load()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [campaignId, handleAuthError])

  // Peça em escrita não recebe mudança de fora até terminar; a saída, por qualquer caminho, grava.
  useEffect(() => {
    if (writing === null) return
    sync.beginWriting(writing)
    return () => sync.endWriting(writing)
  }, [sync, writing])

  // Etiqueta do barbante: grava ao tirar a seleção.
  const threadUid = selectedThread?.uid ?? null
  useEffect(() => {
    if (threadUid === null) return
    return () => sync.flushLink(threadUid)
  }, [sync, threadUid])

  // Teclado do celular: ele cobre a base da janela sem mudar a altura dela.
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport || !ready) return
    const update = () => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop
      const height = viewport.scale > 1.01 || covered < 80 ? 0 : Math.round(covered)
      pageRef.current?.style.setProperty('--kob-board-kb', `${height}px`)
      motion.setKeyboard(height)
      if (height === 0 && window.scrollY > 0) window.scrollTo(0, 0)
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [motion, ready])

  /** Peça à vista entre as barras e acima do teclado; `closer` aproxima se estiver miúda. */
  const keepInView = useCallback(
    (uid: number, closer: boolean) => {
      const piece = motion.element(uid)
      const page = pageRef.current?.getBoundingClientRect()
      const bar = pageRef.current?.querySelector('.kob-board-dock')?.getBoundingClientRect()
      if (!piece || !page) return
      const viewport = window.visualViewport
      const zoomed = !viewport || viewport.scale > 1.01
      // No iPhone o teclado também empurra a janela para cima.
      const above = zoomed ? 0 : Math.max(0, viewport.offsetTop - page.top)
      const covered = zoomed ? 0 : page.bottom - viewport.offsetTop - viewport.height
      const wide = window.matchMedia(WIDE).matches
      motion.reveal(
        uid,
        {
          top: Math.max(wide ? 86 + (bar?.height ?? 0) : 72, above + 12),
          left: 16,
          right: 16,
          bottom: !wide && bar ? page.bottom - bar.top + 12 : covered > 80 ? covered + 12 : 92,
        },
        { closer, caret: () => caretRect(piece) },
      )
    },
    [motion],
  )

  // Durante a escrita a peça fica à vista também enquanto o papel cresce e o teclado abre.
  useEffect(() => {
    const piece = writing === null ? null : motion.element(writing)
    if (writing === null || !piece) return
    const viewport = window.visualViewport
    const follow = () => keepInView(writing, false)
    keepInView(writing, true)
    const observer = new ResizeObserver(follow)
    observer.observe(piece)
    piece.addEventListener('input', follow)
    piece.addEventListener('keyup', follow)
    viewport?.addEventListener('resize', follow)
    viewport?.addEventListener('scroll', follow)
    return () => {
      observer.disconnect()
      piece.removeEventListener('input', follow)
      piece.removeEventListener('keyup', follow)
      viewport?.removeEventListener('resize', follow)
      viewport?.removeEventListener('scroll', follow)
    }
  }, [motion, writing, keepInView])

  const writer = useMemo<BoardWriter>(
    () => ({
      type: (uid, patch) => sync.typeItem(uid, patch),
      done: (uid) => {
        setEditing(null)
        motion.element(uid)?.focus({ preventScroll: true })
      },
      leave: (uid) => setEditing((current) => (current?.uid === uid ? null : current)),
    }),
    [sync, motion],
  )

  // Sem origem não há barbante solto, seja qual for o motivo (peça apagada, mesa arquivada).
  useLayoutEffect(() => {
    if (linkFrom === null) motion.setTether(null)
  }, [motion, linkFrom])

  const stopLinking = () => {
    setLinking(null)
    motion.setTether(null)
  }

  const startLinking = (from: number | null, once: boolean) => {
    setSelected(null)
    setEditing(null)
    setHandOn(false)
    setLinking({ from, once })
  }

  /** Fim de uma ligação, feita ou não: com o "Conectar" ligado, volta a esperar a origem. */
  const endLink = () => {
    setLinking(connecting ? { from: null, once: false } : null)
    motion.setTether(null)
  }

  /** `Esc` ou toque no fundo: primeiro desfaz a ligação em curso; sem nenhuma, sai do modo. */
  const backOut = () => {
    if (linkFrom !== null || motion.tetherFrom !== null) endLink()
    else stopLinking()
  }

  const clear = () => {
    setSelected(null)
    setEditing(null)
  }

  const pickForLink = (uid: number) => {
    if (linkFrom === null) {
      setLinking({ from: uid, once: !connecting })
    } else if (linkFrom !== uid) {
      sync.addLink(linkFrom, uid)
      endLink()
    } else if (connecting) {
      endLink()
    }
  }

  /** Selecionar pede o ponteiro: a "Mão" desliga. */
  const choose = (uids: number[]) => {
    setHandOn(false)
    setSelected(uids.length > 0 ? { type: 'pieces', uids } : null)
  }
  const pick = (uid: number) => choose([uid])

  const write = (uid: number, start: WritingStart = 'first') => {
    pick(uid)
    // Peça recém-criada ainda não está em `pieces`: essa tem sempre onde escrever.
    const piece = pieceBy(uid)
    setEditing(piece && !hasText(piece) ? null : { uid, start })
  }

  const removePieces = (uids: number[]) => {
    uids.forEach((uid) => sync.removeItem(uid))
    clear()
  }

  const cutThread = (uid: number) => {
    sync.removeLink(uid)
    clear()
  }

  /** Em volta de `at` ou, sem ele, no centro da janela, com um desvio para duas peças não empilharem. */
  const spot = (kind: BoardKind, at: Point | null = null) => {
    const w = KIND_WIDTH[kind]
    const center = at ?? motion.center()
    const around = (value: number) => onBoard(at ? value : value + (Math.random() - 0.5) * 56)
    return {
      x: around(center.x - w / 2),
      y: around(center.y - w / 2),
      w,
      rotation: Math.round((Math.random() * 8 - 4) * 10) / 10,
    }
  }

  const addNote = () => {
    stopLinking()
    write(sync.addItem({ kind: 'note', color: 'yellow', signed: readSign(), font: readFont(), ...spot('note') }))
  }

  const addText = () => {
    stopLinking()
    // A etiqueta não pode ficar vazia: nasce com um texto já selecionado, para digitar por cima.
    write(sync.addItem({ kind: 'text', title: 'Texto', font: readFont(), ...spot('text') }), 'all')
  }

  const toggleConnect = () => (connecting ? stopLinking() : startLinking(null, false))

  /** De volta ao ponteiro: sem "Mão" e sem "Conectar". */
  const backToPointer = () => {
    stopLinking()
    setHandOn(false)
  }

  const toggleHand = () => {
    backToPointer()
    if (panning) return
    clear()
    setHandOn(true)
  }

  /** Letra da peça; a fonte escolhida passa a ser a das próximas. */
  const restyle = (uid: number, patch: Partial<BoardLettering>) => {
    if (patch.font !== undefined) saveFont(patch.font)
    sync.updateItem(uid, patch)
  }

  const reframe = (uid: number, frame: BoardFrame) => {
    // A moldura simples tira a legenda da tela: quem estava escrevendo nela termina aqui.
    if (frame === 'plain') setEditing(null)
    sync.updateItem(uid, { frame })
  }

  const openCrop = (uid: number) => {
    setEditing(null)
    setCropping(uid)
  }

  /** Envia uma por vez; mais de uma abre em leque a partir do mesmo ponto. */
  const addPhotos = async (files: File[], at: Point | null = null) => {
    const base = spot('photo', at)
    setHandOn(false)
    setSending((count) => count + 1)
    try {
      for (const [i, file] of files.entries()) {
        let photo: Blob
        try {
          photo = await shrinkBoardPhoto(file)
        } catch (err) {
          sync.notify(err instanceof Error ? err.message : 'Não foi possível ler a imagem selecionada.')
          continue
        }
        const place = { ...base, x: onBoard(base.x + i * FAN_PX), y: onBoard(base.y + i * FAN_PX) }
        const uid = await sync.addPhoto(photo, place)
        // Limite do quadro ou falha de envio: as próximas dariam no mesmo aviso.
        if (uid === null) return
        setSelected((current) => current ?? { type: 'pieces', uids: [uid] })
      }
    } finally {
      setSending((count) => count - 1)
    }
  }

  /** Copia as fotos com arquivo próprio: excluir uma peça apaga a imagem dela no servidor. */
  const copyPhotos = async (photos: BoardPiece[], { dx, dy, copies, shown }: CopyRun) => {
    let marked = shown
    let made = copies
    setSending((count) => count + 1)
    try {
      for (const photo of photos) {
        let image: Blob
        try {
          image = await shrinkBoardPhoto(await readBoardPhoto(photo.image_url))
        } catch (err) {
          sync.notify(err instanceof Error ? err.message : 'Não foi possível copiar a foto.')
          continue
        }
        const { x, y, w, rotation, frame, crop, title, font, bold, italic, underline, signed } = photo
        const uid = await sync.addPhoto(image, { x: x + dx, y: y + dy, w, rotation, frame, crop })
        if (uid === null) continue
        // A rota da foto recebe imagem, lugar, moldura e recorte: legenda, letra e autor vão em seguida.
        if (title || font || bold || italic || underline || signed) {
          sync.updateItem(uid, { title, font, bold, italic, underline, signed })
        }
        const before = marked.join(',')
        const next = [...made, uid]
        made = next
        marked = next
        // Quem já escolheu outra peça, ou está escrevendo, não perde o lugar.
        if (isTyping(document.activeElement)) continue
        setSelected((current) =>
          current?.type === 'pieces' && current.uids.join(',') === before ? { type: 'pieces', uids: next } : current,
        )
      }
    } finally {
      setSending((count) => count - 1)
    }
  }

  /** Copia as peças selecionadas, sem as linhas, e deixa as cópias selecionadas. */
  const duplicate = () => {
    // Da de baixo para a de cima: a ordem entre as cópias fica a mesma.
    const originals = sync
      .getState()
      .pieces.filter((piece) => selection.includes(piece.uid))
      .sort((a, b) => a.z - b.z)
    const photos = originals.filter((piece) => piece.kind === 'photo')
    // Fotos ainda subindo: outra cópia cairia no mesmo lugar.
    if (originals.length === 0 || (photos.length > 0 && sending > 0)) return
    // No limite do quadro o grupo todo desvia menos: a arrumação não muda.
    const dx = Math.min(COPY_PX, LIMIT - Math.max(...originals.map((piece) => piece.x)))
    const dy = Math.min(COPY_PX, LIMIT - Math.max(...originals.map((piece) => piece.y)))
    const copies = originals.flatMap(({ kind, x, y, w, rotation, color, title, body, signed, ...rest }) => {
      if (kind === 'photo') return []
      const { font, bold, italic, underline } = rest
      const place = { x: x + dx, y: y + dy, w, rotation }
      const look = { font, bold, italic, underline, ...(color ? { color } : {}) }
      return [sync.addItem({ kind, title, body, signed, ...look, ...place })]
    })
    // O `Enter` seguinte é da cópia, não do original que ainda tem o foco.
    const active = document.activeElement
    if (active instanceof HTMLElement && active.dataset.piece) active.blur()
    const shown = copies.length > 0 ? copies : photos.map((photo) => photo.uid)
    choose(shown)
    if (photos.length > PHOTOS_AT_ONCE) sync.notify(PHOTO_LIMIT)
    if (photos.length > 0) void copyPhotos(photos.slice(0, PHOTOS_AT_ONCE), { dx, dy, copies, shown })
  }

  // Colar e arrastar para dentro do quadro.
  useBoardIntake(pageRef, {
    enabled: ready && canEdit && !cropped,
    onFiles: (files, at) => {
      const photos = files.filter(isBoardPhoto)
      if (photos.length < files.length) sync.notify(PHOTO_TYPE_ERROR)
      else if (photos.length > PHOTOS_AT_ONCE) sync.notify(PHOTO_LIMIT)
      if (photos.length === 0) return
      stopLinking()
      void addPhotos(photos.slice(0, PHOTOS_AT_ONCE), at && motion.worldAt(at.x, at.y))
    },
    onText: (text, at) => {
      const body = noteBody(text)
      if (!body) return
      stopLinking()
      setEditing(null)
      const place = spot('note', at && motion.worldAt(at.x, at.y))
      pick(sync.addItem({ kind: 'note', color: 'yellow', signed: readSign(), font: readFont(), body, ...place }))
    },
  })

  const handlers: BoardGestureHandlers = {
    canEdit,
    linking: link,
    panning,
    writing,
    selection,
    onTapPiece: (uid, { twice, onBody, shift }) => {
      if (!canEdit) return
      if (link) {
        pickForLink(uid)
      } else if (twice) {
        write(uid, onBody ? 'body' : 'first')
      } else {
        setEditing(null)
        if (!shift) pick(uid)
        else if (selection.includes(uid)) choose(selection.filter((other) => other !== uid))
        else choose([...selection, uid])
      }
    },
    onSpacePiece: (uid) => {
      if (!canEdit || panning) return
      if (link) pickForLink(uid)
      else pick(uid)
    },
    onMarquee: (uids, add) => {
      setEditing(null)
      choose(add ? [...new Set([...selection, ...uids])] : uids)
    },
    onTapThread: (uid) => {
      if (!canEdit) return
      setEditing(null)
      setSelected({ type: 'thread', uid })
    },
    onTapGround: () => {
      if (link) backOut()
      else clear()
    },
    onDragStart: (uids) => {
      setDragged(uids)
      uids.forEach((uid) => sync.hold(uid))
      if (uids.length === 1) sync.raise(uids[0])
    },
    onDragEnd: (moves) => {
      setDragged([])
      // Em grupo ninguém vem para a frente: a ordem entre as peças continua a mesma.
      const front = moves.length === 1 ? { front: true } : {}
      for (const { uid, spot: place } of moves) {
        if (place) sync.updateItem(uid, { x: place.x, y: place.y, ...front })
        sync.release(uid)
      }
    },
    onResizeStart: (uid) => sync.hold(uid),
    onResizeEnd: (uid, w) => {
      if (w !== null) sync.updateItem(uid, { w })
      sync.release(uid)
    },
    onScaleStart: (uids) => uids.forEach((uid) => sync.hold(uid)),
    onScaleEnd: (moves) => {
      for (const { uid, spot: place } of moves) {
        if (place) sync.updateItem(uid, { x: place.x, y: place.y, w: place.w })
        sync.release(uid)
      }
    },
    onLinkStart: (uid) => startLinking(uid, !connecting),
    onLinkDrop: (uid) => {
      // `Esc` no meio do arrasto recolhe o barbante: aí soltar não liga nada.
      const from = motion.tetherFrom
      if (from !== null && uid !== null) sync.addLink(from, uid)
      endLink()
    },
  }

  /** `Ctrl` + tecla. Só o que é do quadro tira a tecla do navegador. */
  const onCommand = (e: KeyboardEvent) => {
    if (!canEdit) return
    const key = e.key.toLowerCase()
    const typing = isTyping(e.target)
    if (key === 'a' && !typing) {
      e.preventDefault()
      stopLinking()
      setEditing(null)
      choose(pieces.map((piece) => piece.uid))
      return
    }
    if (key === 'd') {
      if (typing || writing !== null || selection.length === 0) return
      e.preventDefault()
      if (!e.repeat) duplicate()
      return
    }
    const style = LETTERING_KEYS[key]
    if (!style || (typing && !inBoardField(e.target))) return
    const piece = writing === null ? selectedPiece : pieceBy(writing)
    if (!piece) return
    e.preventDefault()
    if (!e.repeat && hasText(piece)) restyle(piece.uid, { [style]: !piece[style] })
  }

  /** Teclas que só mudam a vista: valem também no quadro só de leitura. */
  const onViewKey = (e: KeyboardEvent): boolean => {
    if (e.key === '+' || e.key === '=') motion.zoomStep(1.3)
    else if (e.key === '-') motion.zoomStep(1 / 1.3)
    else if (e.key === '0') motion.fit()
    else if (e.key === '?' && window.matchMedia(DESKTOP).matches) {
      if (!e.repeat) setHelping((open) => !open)
    } else return false
    return true
  }

  /** Uma letra, sem `Shift`: cria peça ou troca de modo. */
  const onLetterKey = (e: KeyboardEvent): boolean => {
    if (e.shiftKey || e.repeat) return false
    const key = e.key.toLowerCase()
    if (key === 'n') addNote()
    else if (key === 't') addText()
    else if (key === 'c') toggleConnect()
    else if (key === 'h') toggleHand()
    else if (key === 'v') backToPointer()
    else if (key === 'f') {
      if (sending === 0) photoRef.current?.click()
    } else return false
    return true
  }

  const onKey = useRef<(e: KeyboardEvent) => void>(() => undefined)
  useLayoutEffect(() => {
    onKey.current = (e) => {
      // Com o recorte aberto, as teclas são dele, também sem foco em nada.
      if (!ready || cropped || e.defaultPrevented || e.isComposing) return
      const arrow = ARROWS[e.key]
      // Outra tecla no meio das setas: grava antes o que elas moveram.
      if (!arrow && e.key !== 'Shift') nudge.settle()
      if (e.key === 'Escape') {
        if (!canEdit) return
        if (link) backOut()
        else if (writing !== null) writer.done(writing)
        else clear()
        return
      }
      const target = e.target instanceof HTMLElement ? e.target : null
      const loose = target === null || target === document.body
      // Foco em algo fora do quadro (uma janela por cima, por exemplo): as teclas são de lá.
      if (!loose && !pageRef.current?.contains(target)) return
      if (isCommand(e)) {
        onCommand(e)
        return
      }
      // Lista de fontes aberta: letras, setas e `Delete` não mexem no quadro.
      if (isTyping(target) || target?.closest('[role="listbox"]')) return
      // Em alguns teclados o "?" sai com `AltGr`.
      const altered = (e.ctrlKey || e.metaKey || e.altKey) && !(e.key === '?' && e.getModifierState('AltGraph'))
      if (altered) return
      if (onViewKey(e)) {
        e.preventDefault()
        return
      }
      if (!canEdit) return
      // Sem foco em botão nenhum, o `Enter` é da peça selecionada.
      const focused = Number(target?.dataset.piece) || (loose && !link && selectedPiece?.uid)
      if (e.key === 'Enter' && focused) {
        e.preventDefault()
        if (link) pickForLink(focused)
        else write(focused)
        return
      }
      if (writing !== null) return
      if (arrow) {
        if (link || selection.length === 0) return
        const step = e.shiftKey ? NUDGE_FAR_PX : NUDGE_PX
        nudge.by(selection, arrow[0] * step, arrow[1] * step)
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selection.length > 0) removePieces(selection)
        else if (selectedThread) cutThread(selectedThread.uid)
        else return
      } else if (!onLetterKey(e)) return
      e.preventDefault()
    }
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKey.current(e)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  if (state.status === 'missing') return <NotFound />

  if (state.status === 'loading') {
    return shell(
      <div className="py-16 flex items-center justify-center gap-3 text-[#C7AFE8]">
        <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
        <span className="text-base font-medium">Carregando quadro...</span>
      </div>,
      false,
    )
  }

  if (!ready) {
    return shell(
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-lg border-2 border-[#EF5B5B] bg-[#3B1528] px-4 py-3 text-[15px] font-medium text-[#FDECEB]"
      >
        <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-[#EF5B5B]" aria-hidden="true" />
        <span>{state.error}</span>
      </div>,
    )
  }

  const zoomButton = (label: string, testId: string, Icon: LucideIcon, onClick: () => void) => (
    <button type="button" data-testid={testId} aria-label={label} title={label} onClick={onClick} className={TOP_BUTTON}>
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
    </button>
  )

  return (
    <div ref={pageRef} className="kob-board-page" data-testid="board-page">
      <h1 className="sr-only">Quadro de investigação</h1>

      <BoardCanvas
        motion={motion}
        live={live}
        pieces={pieces}
        threads={threads}
        selectedPieces={link ? (link.from === null ? [] : [link.from]) : selection}
        selectedThread={selectedThread?.uid ?? null}
        writingStart={editing?.start ?? null}
        writer={writer}
        handlers={handlers}
      />

      {pieces.length === 0 && (
        <div className="kob-board-empty" data-testid="board-empty">
          <p>O quadro está vazio. Prenda a primeira pista.</p>
        </div>
      )}

      {/* A lista de atalhos abre por cima das outras barras */}
      <div className={`kob-board-top ${helping ? 'z-10' : ''}`}>
        <Link
          to={`/campaigns/${campaignId}`}
          data-testid="board-back"
          aria-label="Voltar à mesa"
          className={`${TOP_BUTTON} ${TOP_BOX} shrink-0 min-[44rem]:px-3`}
        >
          <ArrowLeft className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden min-[44rem]:inline whitespace-nowrap">Voltar à mesa</span>
        </Link>
        {name && (
          <p
            data-testid="board-campaign-name"
            className="kob-tape m-0 min-w-0 -rotate-1 truncate rounded-[2px] px-2.5 min-[44rem]:px-4 py-1 font-display text-xl min-[44rem]:text-2xl uppercase tracking-wide leading-tight text-[#17111F]"
          >
            {name}
          </p>
        )}
        <div className={`${TOP_BOX} ml-auto flex shrink-0 overflow-hidden`}>
          {zoomButton('Afastar', 'board-zoom-out', Minus, () => motion.zoomStep(1 / 1.3))}
          {zoomButton('Aproximar', 'board-zoom-in', Plus, () => motion.zoomStep(1.3))}
          {zoomButton('Enquadrar tudo', 'board-fit', Maximize, () => motion.fit())}
        </div>
        <BoardShortcuts open={helping} canEdit={canEdit} onOpen={setHelping} />
        <ThemeSwitch className="pointer-events-auto" />
      </div>

      <div className="kob-board-notes">
        {!canEdit && (
          <p data-testid="board-archived" className={`${TOP_BOX} m-0 px-3 py-1.5 text-sm font-bold`}>
            Mesa arquivada: quadro só para leitura
          </p>
        )}
        {link && (
          <div
            role="status"
            data-testid="board-link-hint"
            className={`${TOP_BOX} flex items-center gap-2 py-1 pl-3 pr-1 text-sm font-bold`}
          >
            <span>{link.from === null ? 'Toque na peça de origem' : 'Toque na peça para ligar'}</span>
            <button
              type="button"
              data-testid="board-link-cancel"
              onClick={stopLinking}
              className={`${TOP_BUTTON} rounded-md px-2.5 text-cherry`}
            >
              Cancelar
            </button>
          </div>
        )}
        {notice && (
          <p
            role="alert"
            data-testid="board-notice"
            className="m-0 rounded-lg border-2 border-[#EF5B5B] bg-[#3B1528] px-3 py-2 text-sm font-semibold text-[#FDECEB] shadow-[3px_3px_0_#11081F]"
          >
            {notice}
          </p>
        )}
      </div>

      {canEdit && (
        <div className="kob-board-bottom">
          <BoardToolbar
            panning={panning}
            linking={connecting}
            sending={sending > 0}
            photoRef={photoRef}
            onHand={toggleHand}
            onNote={addNote}
            onPhoto={(file) => {
              stopLinking()
              void addPhotos([file])
            }}
            onText={addText}
            onLink={toggleConnect}
          />
        </div>
      )}

      {selectedPiece && !link && (
        <BoardSelectionBar
          key={selectedPiece.uid}
          piece={selectedPiece}
          motion={motion}
          writing={selectedPiece.uid === writing}
          onEdit={() => write(selectedPiece.uid)}
          onLink={() => startLinking(selectedPiece.uid, true)}
          onSign={(signed) => {
            saveSign(signed)
            sync.updateItem(selectedPiece.uid, { signed })
          }}
          onTilt={() => sync.updateItem(selectedPiece.uid, { rotation: nextTilt(selectedPiece.rotation) })}
          onDelete={() => removePieces([selectedPiece.uid])}
          onColor={(color) => sync.updateItem(selectedPiece.uid, { color })}
          onStyle={(patch) => restyle(selectedPiece.uid, patch)}
          onFrame={(frame) => reframe(selectedPiece.uid, frame)}
          onCrop={() => openCrop(selectedPiece.uid)}
          onGrow={() => keepInView(selectedPiece.uid, false)}
        />
      )}

      {selection.length > 1 && !link && (
        <BoardGroupBar uids={selection} motion={motion} onDelete={() => removePieces(selection)} />
      )}

      {selectedThread && !link && (
        <BoardLinkBar
          key={selectedThread.uid}
          thread={selectedThread}
          motion={motion}
          onLabel={(label) => sync.typeLink(selectedThread.uid, label)}
          onDone={clear}
          onCut={() => cutThread(selectedThread.uid)}
        />
      )}

      {cropped?.image_url && (
        <BoardCropDialog
          // A barra de seleção, irmã deste diálogo, já usa o uid puro como chave.
          key={`crop-${cropped.uid}`}
          url={cropped.image_url}
          crop={cropped.crop}
          onClose={() => setCropping(null)}
          onCrop={(crop) => {
            sync.updateItem(cropped.uid, { crop })
            setCropping(null)
          }}
        />
      )}
    </div>
  )
}
