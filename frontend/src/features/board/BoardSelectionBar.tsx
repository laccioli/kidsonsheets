import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type SVGProps } from 'react'
import {
  Bold,
  ChevronDown,
  Crop,
  Italic,
  Pencil,
  RotateCw,
  Scissors,
  Spline,
  Tag,
  Trash2,
  Underline,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import type { BoardFont, BoardFrame, BoardLettering, BoardNoteColor } from '../../types/board'
import type { BoardMotion } from './boardMotion'
import { FONTS, fontOf, hasText, NOTE_COLORS } from './boardKinds'
import type { BoardPiece, BoardThread } from './useBoardSync'

const BAR =
  'items-center justify-center gap-1 rounded-xl border-[2.5px] border-line bg-paper p-1 text-ink shadow-[4px_4px_0_#11081F]'
const SHAPE =
  'min-h-[44px] min-[70rem]:min-h-[36px] inline-flex items-center justify-center rounded-lg font-bold text-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-grape'
const ACTION = 'gap-1 min-[44rem]:gap-1.5 px-2 min-[44rem]:px-2.5 text-sm'
/** Em tela estreita o nome vai embaixo do ícone, como na barra de adicionar: os seis cabem numa linha. */
const STACKED =
  'max-[44rem]:min-w-[44px] max-[44rem]:flex-col max-[44rem]:px-1 max-[44rem]:text-xs max-[44rem]:leading-none'
const ON = 'bg-[#F2C230] hover:bg-[#F7CF52]'
const OFF = 'hover:bg-well'
/** Botão quadrado, da altura dos outros. */
const SQUARE = 'min-w-[44px] min-[70rem]:min-w-[36px]'
/** Seletor e lista têm a mesma largura, com qualquer fonte. */
const FONT_WIDTH = 'w-[8.5rem]'
/** Cabe "Moldura branca" com o ícone e a seta. */
const FRAME_WIDTH = 'w-[11rem]'

function Action({
  label,
  testId,
  Icon,
  danger = false,
  stacked = false,
  pressed,
  className = '',
  onClick,
}: {
  label: string
  testId: string
  Icon: LucideIcon
  danger?: boolean
  stacked?: boolean
  /** Botão-chave: ligado fica amarelo, como os outros do quadro. */
  pressed?: boolean
  className?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={pressed}
      onClick={onClick}
      className={`${SHAPE} ${ACTION} ${stacked ? STACKED : ''} ${pressed ? ON : OFF} ${className}`}
    >
      <Icon className={`w-4 h-4 shrink-0 ${danger ? 'text-cherry' : ''}`} aria-hidden="true" />
      <span className="whitespace-nowrap">{label}</span>
    </button>
  )
}

/** Cinco bolinhas de cor da nota. */
function BoardColors({
  value,
  onPick,
}: {
  value: string
  onPick: (color: BoardNoteColor) => void
}) {
  return (
    <div role="group" aria-label="Cor da nota" className="flex items-center justify-center">
      {NOTE_COLORS.map((color) => (
        <button
          key={color.id}
          type="button"
          data-testid="board-color"
          data-color={color.id}
          aria-label={color.label}
          aria-pressed={value === color.id}
          onClick={() => onPick(color.id)}
          className="kob-board-swatch"
        >
          <span style={{ backgroundColor: color.hex }} />
        </button>
      ))}
    </div>
  )
}

/** Traço dos ícones do site, para os dois desenhos de moldura. */
const FRAME_STROKE = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

/** Polaroid: papel em pé, janela quadrada no alto e a faixa larga embaixo. */
function PolaroidIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...FRAME_STROKE} {...props}>
      <rect x="4" y="2" width="16" height="20" rx="2" />
      <rect x="7" y="5" width="10" height="10" rx="0.5" />
    </svg>
  )
}

/** Moldura branca: a mesma margem nos quatro lados. */
function PlainFrameIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...FRAME_STROKE} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <rect x="7" y="8" width="10" height="8" rx="0.5" />
    </svg>
  )
}

const FRAMES: ReadonlyArray<{ id: BoardFrame; label: string; Icon: ComponentType<SVGProps<SVGSVGElement>> }> = [
  { id: '', label: 'Polaroid', Icon: PolaroidIcon },
  { id: 'plain', label: 'Moldura branca', Icon: PlainFrameIcon },
]

/** Seletor da moldura da foto, no desenho do seletor de fonte: a lista abre para cima da barra. */
function BoardFramePicker({ frame, onFrame }: { frame: BoardFrame; onFrame: (frame: BoardFrame) => void }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const selectRef = useRef<HTMLButtonElement | null>(null)
  const listRef = useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = useState(false)
  const current = FRAMES.find((option) => option.id === frame) ?? FRAMES[0]

  useLayoutEffect(() => {
    const list = listRef.current
    const bar = ref.current?.closest('[role="toolbar"]')
    if (!open || !list || !bar) return
    // Sem lugar acima da barra, a lista desce.
    const top = Math.max(
      window.visualViewport?.offsetTop ?? 0,
      bar.closest('.kob-board-page')?.getBoundingClientRect().top ?? 0,
    )
    list.dataset.side = bar.getBoundingClientRect().top - top - 14 < list.offsetHeight ? 'down' : 'up'
    if (ref.current?.contains(document.activeElement)) {
      list.querySelector<HTMLElement>('[aria-selected="true"]')?.focus({ preventScroll: true })
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node) || !ref.current?.contains(e.target)) setOpen(false)
    }
    // Na captura: o `Esc` fecha só a lista, sem chegar à seleção.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      e.preventDefault()
      e.stopPropagation()
      if (ref.current?.contains(document.activeElement)) selectRef.current?.focus()
      setOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open])

  return (
    <div ref={ref} className="relative">
      <button
        ref={selectRef}
        type="button"
        data-testid="board-frame-select"
        aria-label={`Moldura: ${current.label}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`${SHAPE} ${FRAME_WIDTH} gap-1.5 bg-card px-2.5 text-sm ${OFF}`}
      >
        <current.Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-left whitespace-nowrap">{current.label}</span>
        <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
      </button>
      {open && (
        <div
          ref={listRef}
          role="listbox"
          aria-label="Moldura"
          className={`kob-board-fonts z-10 ${BAR}`}
          // Alinhada com a borda de fora da barra (4 px de respiro + 2,5 px de traço).
          style={{ left: -6.5 }}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
            e.preventDefault()
            const options = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]')]
            const at = options.findIndex((option) => option === document.activeElement)
            options[at + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
          }}
        >
          {FRAMES.map(({ id, label, Icon }) => {
            const chosen = current.id === id
            return (
              <button
                key={label}
                type="button"
                role="option"
                tabIndex={-1}
                data-testid="board-frame"
                data-value={id}
                aria-selected={chosen}
                onClick={() => {
                  if (!chosen) onFrame(id)
                  if (ref.current?.contains(document.activeElement)) selectRef.current?.focus()
                  setOpen(false)
                }}
                className={`${SHAPE} ${FRAME_WIDTH} gap-1.5 px-2.5 text-sm ${chosen ? ON : OFF}`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="flex-1 text-left whitespace-nowrap">{label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

/** Moldura e recorte da foto. */
function BoardPhotoTools({
  frame,
  onFrame,
  onCrop,
}: {
  frame: BoardFrame
  onFrame: (frame: BoardFrame) => void
  onCrop: () => void
}) {
  return (
    <div className="flex items-center justify-center gap-1">
      <BoardFramePicker frame={frame} onFrame={onFrame} />
      <Action stacked label="Recortar" testId="board-crop" Icon={Crop} onClick={onCrop} />
    </div>
  )
}

/** Lista de fontes, para cima do painel; sem lugar ali, para baixo. O que não couber rola por dentro. */
function BoardFontList({ current, onPick }: { current: BoardFont; onPick: (font: BoardFont) => void }) {
  const ref = useRef<HTMLDivElement | null>(null)
  useLayoutEffect(() => {
    const list = ref.current
    const panel = list?.closest('[data-style-panel]')
    if (!list || !panel) return
    const box = panel.getBoundingClientRect()
    const viewport = window.visualViewport
    const top = Math.max(viewport?.offsetTop ?? 0, panel.closest('.kob-board-page')?.getBoundingClientRect().top ?? 0)
    const bottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight
    // 14 px: a distância até o painel e uma folga na borda da janela.
    const above = box.top - top - 14
    const below = bottom - box.bottom - 14
    const down = above < list.offsetHeight && below > above
    list.dataset.side = down ? 'down' : 'up'
    list.style.maxHeight = `${Math.max(96, Math.floor(down ? below : above))}px`

    const option = list.querySelector<HTMLElement>('[aria-selected="true"]')
    if (option) list.scrollTop = option.offsetTop - list.clientHeight / 2
    // Aberta de dentro do painel, a lista recebe o foco; durante a escrita ele fica no campo.
    if (panel.contains(document.activeElement)) option?.focus({ preventScroll: true })
  }, [])

  return (
    <div
      ref={ref}
      role="listbox"
      aria-label="Fonte"
      className={`kob-board-fonts ${BAR}`}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
        e.preventDefault()
        const options = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="option"]')]
        const at = options.findIndex((option) => option === document.activeElement)
        options[at + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
      }}
    >
      {FONTS.map(({ id, label }) => {
        const chosen = current === id
        return (
          <button
            key={label}
            type="button"
            role="option"
            tabIndex={-1}
            data-testid="board-font"
            data-value={id}
            aria-selected={chosen}
            onClick={() => onPick(id)}
            className={`${SHAPE} ${FONT_WIDTH} px-2.5 ${chosen ? ON : OFF}`}
          >
            <span className="kob-board-text flex-1 text-left text-base" data-font={id || undefined}>
              {label}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/** Letra da peça numa linha: seletor de fonte, negrito, itálico e sublinhado. */
function BoardStylePanel({
  piece,
  listing,
  onList,
  onStyle,
}: {
  piece: BoardPiece
  listing: boolean
  onList: (open: boolean) => void
  onStyle: (patch: Partial<BoardLettering>) => void
}) {
  const selectRef = useRef<HTMLButtonElement | null>(null)
  const font = fontOf(piece.font)
  const toggle = (key: 'bold' | 'italic' | 'underline', label: string, Icon: LucideIcon) => (
    <button
      type="button"
      data-testid={`board-${key}`}
      aria-label={label}
      title={label}
      aria-pressed={piece[key]}
      onClick={() => onStyle({ [key]: !piece[key] })}
      className={`${SHAPE} ${SQUARE} ${piece[key] ? ON : OFF}`}
    >
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
    </button>
  )
  return (
    <div
      role="group"
      aria-label="Letra"
      data-style-panel
      data-testid="board-style-panel"
      className={`pointer-events-auto relative z-10 flex ${BAR}`}
    >
      <div data-font-picker>
        <button
          ref={selectRef}
          type="button"
          data-testid="board-font-select"
          aria-label={`Fonte: ${font.label}`}
          aria-haspopup="listbox"
          aria-expanded={listing}
          onClick={() => onList(!listing)}
          className={`${SHAPE} ${FONT_WIDTH} gap-1 bg-card px-2.5 ${OFF}`}
        >
          <span className="kob-board-text flex-1 text-left text-base" data-font={font.id || undefined}>
            {font.label}
          </span>
          <ChevronDown className="w-4 h-4 shrink-0" aria-hidden="true" />
        </button>
        {listing && (
          <BoardFontList
            current={font.id}
            onPick={(id) => {
              onStyle({ font: id })
              // O foco só volta ao seletor se estava na lista: durante a escrita ele é do campo.
              if (document.activeElement?.closest('[data-font-picker]')) selectRef.current?.focus()
              onList(false)
            }}
          />
        )}
      </div>
      {toggle('bold', 'Negrito', Bold)}
      {toggle('italic', 'Itálico', Italic)}
      {toggle('underline', 'Sublinhado', Underline)}
    </div>
  )
}

interface BoardSelectionBarProps {
  piece: BoardPiece
  motion: BoardMotion
  /** Peça em escrita: os botões não podem tirar o cursor do campo. */
  writing: boolean
  onEdit: () => void
  onLink: () => void
  onSign: (signed: boolean) => void
  onTilt: () => void
  onDelete: () => void
  onColor: (color: BoardNoteColor) => void
  onStyle: (patch: Partial<BoardLettering>) => void
  onFrame: (frame: BoardFrame) => void
  onCrop: () => void
  /** O painel da letra abriu: a peça precisa continuar à vista. */
  onGrow: () => void
}

/** Ações da peça selecionada: flutua acima dela; no celular, encaixa acima da barra de adicionar. */
export function BoardSelectionBar({
  piece,
  motion,
  writing,
  onEdit,
  onLink,
  onSign,
  onTilt,
  onDelete,
  onColor,
  onStyle,
  onFrame,
  onCrop,
  onGrow,
}: BoardSelectionBarProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const styleRef = useRef<HTMLButtonElement | null>(null)
  /** Painel da letra: fechado, aberto, ou aberto com a lista de fontes. */
  const [style, setStyle] = useState<'closed' | 'open' | 'fonts'>('closed')
  const { uid, kind } = piece
  /** Sem texto à mostra não há o que editar nem que letra mudar. */
  const worded = hasText(piece)
  const styling = worded && style !== 'closed'
  // `writing` tira o "Editar", `styling` põe o painel e `worded` tira os dois: a barra muda de tamanho
  // e é medida de novo.
  useLayoutEffect(
    () => (ref.current ? motion.attachFloat('piece', [uid], ref.current) : undefined),
    [motion, uid, kind, writing, styling, worded],
  )

  const grow = useRef(onGrow)
  useLayoutEffect(() => {
    grow.current = onGrow
  })
  useEffect(() => {
    if (styling) grow.current()
  }, [styling])

  useEffect(() => {
    if (style === 'closed') return
    const onDown = (e: PointerEvent) => {
      const target = e.target instanceof Element ? e.target : null
      if (!target || !ref.current?.contains(target)) setStyle('closed')
      else if (!target.closest('[data-font-picker]')) setStyle('open')
    }
    // Na captura: cada `Esc` fecha uma camada (lista, painel) antes de chegar à escrita e à seleção.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      e.preventDefault()
      const listing = style === 'fonts'
      if (ref.current?.contains(document.activeElement)) {
        const back = listing ? ref.current.querySelector<HTMLElement>('[aria-haspopup]') : styleRef.current
        back?.focus()
      }
      setStyle(listing ? 'open' : 'closed')
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [style])

  return (
    <div
      ref={ref}
      data-writing={writing}
      onMouseDown={writing ? (e) => e.preventDefault() : undefined}
      className="kob-board-float kob-board-dock pointer-events-none flex flex-col items-center gap-2"
    >
      {styling && (
        <BoardStylePanel
          piece={piece}
          listing={style === 'fonts'}
          onList={(open) => setStyle(open ? 'fonts' : 'open')}
          onStyle={onStyle}
        />
      )}
      <div
        role="toolbar"
        aria-label="Peça selecionada"
        data-testid="board-selection"
        className={`pointer-events-auto flex flex-wrap ${BAR}`}
      >
        {kind === 'note' && <BoardColors value={piece.color} onPick={onColor} />}
        {kind === 'photo' && (
          <BoardPhotoTools
            frame={piece.frame}
            onFrame={(frame) => {
              setStyle('closed')
              onFrame(frame)
            }}
            onCrop={() => {
              setStyle('closed')
              onCrop()
            }}
          />
        )}
        <div className="flex flex-wrap items-center justify-center">
          {/* Só em tela de toque: com mouse, escreve-se com dois cliques ou `Enter` */}
          {worded && !writing && (
            <Action
              stacked
              label="Editar"
              testId="board-edit"
              Icon={Pencil}
              className="kob-board-edit"
              onClick={onEdit}
            />
          )}
          {worded && (
            <button
              ref={styleRef}
              type="button"
              data-testid="board-style"
              aria-label="Letra"
              title="Letra"
              aria-expanded={styling}
              onClick={() => setStyle(styling ? 'closed' : 'open')}
              className={`${SHAPE} ${SQUARE} text-lg leading-none ${styling ? ON : OFF}`}
            >
              A
            </button>
          )}
          <Action stacked label="Ligar" testId="board-link-from" Icon={Spline} onClick={onLink} />
          {kind === 'note' && (
            <Action
              stacked
              label="Autor"
              testId="board-author"
              Icon={UserRound}
              pressed={piece.signed}
              onClick={() => onSign(!piece.signed)}
            />
          )}
          <Action stacked label="Inclinar" testId="board-tilt" Icon={RotateCw} onClick={onTilt} />
          <Action stacked label="Excluir" testId="board-delete" Icon={Trash2} danger onClick={onDelete} />
        </div>
      </div>
    </div>
  )
}

/** Ações de várias peças selecionadas, acima do conjunto. */
export function BoardGroupBar({
  uids,
  motion,
  onDelete,
}: {
  uids: number[]
  motion: BoardMotion
  onDelete: () => void
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  const group = uids.join(',')
  useLayoutEffect(
    () => (ref.current ? motion.attachFloat('piece', group.split(',').map(Number), ref.current) : undefined),
    [motion, group],
  )
  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Peças selecionadas"
      data-testid="board-selection"
      className={`kob-board-float kob-board-dock flex ${BAR}`}
    >
      <Action label="Excluir" testId="board-delete" Icon={Trash2} danger onClick={onDelete} />
    </div>
  )
}

interface BoardLinkBarProps {
  thread: BoardThread
  motion: BoardMotion
  onLabel: (label: string) => void
  onDone: () => void
  onCut: () => void
}

/** Ações do barbante selecionado, penduradas no meio dele. */
export function BoardLinkBar({ thread, motion, onLabel, onDone, onCut }: BoardLinkBarProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [writing, setWriting] = useState(false)
  const { uid } = thread
  // `writing` muda o tamanho da barra: mede de novo.
  useLayoutEffect(
    () => (ref.current ? motion.attachFloat('thread', [uid], ref.current) : undefined),
    [motion, uid, writing],
  )
  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Linha selecionada"
      data-testid="board-link-bar"
      className={`kob-board-float flex ${BAR}`}
    >
      {writing ? (
        <input
          type="text"
          autoFocus
          aria-label="Etiqueta"
          data-testid="board-link-input"
          maxLength={40}
          value={thread.label}
          onChange={(e) => onLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            onDone()
          }}
          className="min-h-[44px] min-[70rem]:min-h-[36px] w-44 rounded-lg border-2 border-line bg-card px-2.5 text-[16px] text-ink focus-visible:outline-2 focus-visible:outline-grape"
        />
      ) : (
        <Action label="Etiqueta" testId="board-link-label" Icon={Tag} onClick={() => setWriting(true)} />
      )}
      <Action label="Cortar" testId="board-link-cut" Icon={Scissors} danger onClick={onCut} />
    </div>
  )
}
