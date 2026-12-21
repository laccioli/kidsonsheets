import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { TextStyle } from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import FontFamily from '@tiptap/extension-font-family'
import Underline from '@tiptap/extension-underline'
import {
  Bold,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  FileDown,
  List,
  ListOrdered,
  Plus,
  Trash2,
  Underline as UnderlineIcon,
} from 'lucide-react'
import {
  type Notebook,
  type NotebookPage,
  type TiptapDocument,
} from '../../../types/sheet'
import { ColorWheel } from './ColorWheel'
import { KeepSelection, setKeepSelection } from './keepSelection'
import { ConfirmDialog } from './ConfirmDialog'
import {
  clampFontSize,
  DEFAULT_FONT_SIZE,
  FONT_SIZE_PRESETS,
  FontSize,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
} from './fontSize'
import { useSessionIndex } from '../../../lib/sessionChoice'

interface NotebookTabProps {
  notebook: Notebook
  onChange: (notebook: Notebook) => void
  /** Abre a impressão do caderno (salvar como PDF). */
  onExport?: () => void
  /** Chave para lembrar a página aberta ao trocar de guia ou recarregar. */
  pageKey?: string | null
}

export const FONT_OPTIONS = [
  { label: 'Caderno', hint: 'Caderno (DM Sans)', value: 'DM Sans, system-ui, sans-serif' },
  { label: 'Mão', hint: 'Mão (Patrick Hand)', value: 'Patrick Hand, cursive' },
  { label: 'Cartaz', hint: 'Cartaz (Londrina)', value: 'Londrina Solid, sans-serif' },
  { label: 'Livro', hint: 'Livro (Bitter, com serifa)', value: 'Bitter, Georgia, serif' },
  { label: 'Máquina', hint: 'Máquina de escrever (IBM Plex Mono)', value: 'IBM Plex Mono, monospace' },
]

const TEXT_COLORS = [
  { label: 'Tinta escura', value: '#17111F' },
  { label: 'Preto', value: '#000000' },
  { label: 'Cinza', value: '#5E4E70' },
  { label: 'Marrom', value: '#6B4423' },
  { label: 'Vermelho', value: '#B8282E' },
  { label: 'Laranja', value: '#C2570C' },
  { label: 'Dourado', value: '#8A6A00' },
  { label: 'Verde', value: '#2F7D32' },
  { label: 'Verde-azulado', value: '#166960' },
  { label: 'Azul', value: '#1F5FA8' },
  { label: 'Marinho', value: '#1B2A5C' },
  { label: 'Violeta', value: '#6B3FA0' },
  { label: 'Roxo claro', value: '#9B72D0' },
  { label: 'Magenta', value: '#B51766' },
  { label: 'Rosa', value: '#E5348B' },
  { label: 'Azul claro', value: '#3B8EDB' },
]

const HIGHLIGHT_COLORS = [
  { label: 'Amarelo', value: '#FDE047' },
  { label: 'Laranja', value: '#FDBA74' },
  { label: 'Rosa', value: '#F9A8D4' },
  { label: 'Vermelho claro', value: '#FCA5A5' },
  { label: 'Lilás', value: '#DDD6FE' },
  { label: 'Azul', value: '#BFDBFE' },
  { label: 'Água', value: '#99F6E4' },
  { label: 'Verde', value: '#BBF7D0' },
]

const DEFAULT_TEXT_COLOR = '#17111F'
const DEFAULT_HIGHLIGHT_COLOR = '#FDE047'

const EMPTY_DOC = { type: 'doc', content: [{ type: 'paragraph' }] }

function newPageId(): string {
  return `page-${crypto.randomUUID().slice(0, 8)}`
}

function pageHasContent(page: NotebookPage | undefined): boolean {
  if (!page) return false
  if (page.title.trim()) return true
  return /"text":"[^"]/.test(JSON.stringify(page.content ?? {}))
}

const toolBtn = (active: boolean) =>
  `kob-nb-btn inline-flex items-center justify-center rounded-md border text-xs cursor-pointer ${
    active
      ? 'bg-[#26153F] text-[#F2C230] border-[#17111F]'
      : 'bg-[#FFFDF7] text-[#17111F] border-[#8E7D9E] hover:bg-[#F3EADB] hover:border-[#6B3FA0]'
  }`

const HEADING_SIZES: Record<number, number> = { 1: 44, 2: 32, 3: 22 }

type PanelKind = 'text' | 'highlight' | 'size' | null
type SavedRange = { from: number; to: number }
type SavedRangeRef = { current: SavedRange | null }

/** Campos nativos (input, textarea, select) mantêm seu mousedown; todo o resto da barra impede perda de foco do editor. */
function isTypingField(target: EventTarget | null): boolean {
  return target instanceof Element && !!target.closest('input, textarea, select')
}

/** Captura a seleção atual não vazia do ProseMirror antes que qualquer clique mude o foco. */
function captureEditorSelection(editor: Editor, savedRef: SavedRangeRef) {
  if (editor.isDestroyed) return
  const { from, to, empty } = editor.state.selection
  if (!empty) {
    savedRef.current = { from, to }
  }
}

/** Restaura foco + última seleção não vazia guardada se a atual estiver vazia ou o editor estiver sem foco. */
function restoreEditorSelection(editor: Editor, savedRef: SavedRangeRef) {
  if (editor.isDestroyed) return
  const saved = savedRef.current
  const docSize = editor.state.doc.content.size
  let chain = editor.chain().focus()
  if (saved && saved.from < saved.to && (editor.state.selection.empty || !editor.isFocused)) {
    const from = Math.max(0, Math.min(saved.from, docSize))
    const to = Math.max(from, Math.min(saved.to, docSize))
    if (from < to) {
      chain = chain.setTextSelection({ from, to })
    }
  }
  chain.run()
}

/**
 * Executa qualquer comando de formatação da barra restaurando antes a seleção guardada (`from`/`to`)
 * caso o editor tenha perdido foco (ex: input de tamanho/hex, select de fonte) ou a seleção esteja vazia.
 * Ao fim do comando, o trecho continua selecionado e atualizado em `savedRef`.
 */
function runToolbarCommand(
  editor: Editor,
  savedRef: SavedRangeRef,
  apply: (chain: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>,
  refocus = true,
) {
  if (editor.isDestroyed) return
  const wasFocused = editor.isFocused
  const selEmpty = editor.state.selection.empty
  const saved = savedRef.current
  const docSize = editor.state.doc.content.size

  let chain = editor.chain()
  if (refocus) {
    chain = chain.focus()
  }
  if (saved && saved.from < saved.to && (selEmpty || !wasFocused)) {
    const from = Math.max(0, Math.min(saved.from, docSize))
    const to = Math.max(from, Math.min(saved.to, docSize))
    if (from < to) {
      chain = chain.setTextSelection({ from, to })
    }
  }
  apply(chain).run()

  const after = editor.state.selection
  if (!after.empty) {
    savedRef.current = { from: after.from, to: after.to }
  }
}

/** Tamanho da fonte em px: campo numérico + lista de tamanhos prontos. Aplica à seleção (ou ao que for digitado em seguida). */
function FontSizeControl({
  editor,
  savedSelectionRef,
  open: menuOpen,
  onOpenChange,
}: {
  editor: Editor
  savedSelectionRef: SavedRangeRef
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const setMenuOpen = onOpenChange

  const attrSize = editor.getAttributes('textStyle').fontSize as number | undefined
  const headingLevel = [1, 2, 3].find((l) => editor.isActive('heading', { level: l }))
  const current = attrSize ?? (headingLevel ? HEADING_SIZES[headingLevel] : DEFAULT_FONT_SIZE)

  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: Event) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        restoreEditorSelection(editor, savedSelectionRef)
        setMenuOpen(false)
      }
    }
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [editor, menuOpen, savedSelectionRef, setMenuOpen])

  const apply = (size: number, refocus: boolean) => {
    const clamped = clampFontSize(size)
    runToolbarCommand(editor, savedSelectionRef, (chain) => chain.setNotebookFontSize(clamped), refocus)
    setDraft(null)
  }

  // Lê o texto direto do campo (não do estado), para o Enter nunca usar um valor atrasado.
  const commitText = (text: string, refocus: boolean) => {
    const n = Number(text.replace(',', '.'))
    if (!text.trim() || !Number.isFinite(n)) {
      setDraft(null)
      return
    }
    apply(n, refocus)
  }

  return (
    <div ref={wrapRef} className="relative inline-flex items-center gap-px" role="group" aria-label="Tamanho da fonte (px)">
      <input
        type="number"
        inputMode="numeric"
        data-testid="notebook-font-size"
        aria-label="Tamanho da fonte em pixels"
        title={`Tamanho da fonte em px (${MIN_FONT_SIZE} a ${MAX_FONT_SIZE})`}
        min={MIN_FONT_SIZE}
        max={MAX_FONT_SIZE}
        step={1}
        value={draft ?? String(current)}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            commitText(e.currentTarget.value, true)
          } else if (e.key === 'Escape') {
            setDraft(null)
            restoreEditorSelection(editor, savedSelectionRef)
          }
        }}
        onBlur={(e) => {
          if (draft !== null) commitText(e.currentTarget.value, false)
        }}
        className="kob-nb-size h-[30px] w-[42px] rounded-md border border-[#17111F] bg-[#FFFDF7] px-0.5 text-center text-[14px] font-bold tabular-nums text-[#17111F] focus-visible:outline-2 focus-visible:outline-[#6B3FA0]"
      />
      <button
        type="button"
        data-testid="notebook-font-size-menu"
        aria-haspopup="listbox"
        aria-expanded={menuOpen}
        aria-label="Tamanhos prontos (px)"
        title="Tamanhos prontos (px)"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setMenuOpen(!menuOpen)}
        className={`${toolBtn(menuOpen)} kob-nb-btn-narrow`}
      >
        <ChevronDown className="w-4 h-4" aria-hidden="true" />
      </button>
      {menuOpen && (
        <ul
          role="listbox"
          aria-label="Tamanhos prontos"
          onMouseDown={(e) => e.preventDefault()}
          className="absolute left-0 top-full z-[45] mt-1 w-[7.5rem] max-h-[min(60vh,20rem)] overflow-y-auto rounded-lg border-[3px] border-[#17111F] bg-[#F3EADB] p-1 shadow-[4px_4px_0_#17111F] kob-pop-in"
        >
          {FONT_SIZE_PRESETS.map((size) => (
            <li key={size} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={current === size}
                data-testid={`notebook-font-size-option-${size}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setMenuOpen(false)
                  apply(size, true)
                }}
                className={`w-full h-[34px] rounded-md px-2 text-left text-[15px] font-bold tabular-nums cursor-pointer ${
                  current === size ? 'bg-[#26153F] text-[#F2C230]' : 'text-[#17111F] hover:bg-[#EAE0CE]'
                }`}
              >
                {size} px
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

interface ColorPopoverProps {
  editor: Editor
  savedSelectionRef: SavedRangeRef
  kind: 'text' | 'highlight'
  anchorRef: RefObject<HTMLElement | null>
  current: string
  onPick: (hex: string) => void
  onNone: () => void
  onClose: () => void
}

/** Paleta compacta (estilo Word) presa ao botão, solta no body para nunca ser cortada pela área de rolagem. */
function ColorPopover({
  editor,
  savedSelectionRef,
  kind,
  anchorRef,
  current,
  onPick,
  onNone,
  onClose,
}: ColorPopoverProps) {
  const popRef = useRef<HTMLDivElement | null>(null)
  const [more, setMore] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [maxH, setMaxH] = useState<number | undefined>(undefined)
  const colors = kind === 'text' ? TEXT_COLORS : HIGHLIGHT_COLORS
  const title = kind === 'text' ? 'Cor do texto' : 'Cor do marca-texto'

  const place = useCallback(() => {
    const pop = popRef.current
    const anchor = anchorRef.current
    if (!pop || !anchor) return
    const margin = 8
    const a = anchor.getBoundingClientRect()
    const w = pop.offsetWidth
    const h = pop.offsetHeight
    const vw = document.documentElement.clientWidth
    // No celular a barra de destinos fica embaixo (cerca de 64px): o popover para acima dela.
    const bottomGap = vw < 1024 ? 80 : margin
    const vh = window.innerHeight - bottomGap + margin
    const left = Math.max(margin, Math.min(a.left, vw - w - margin))
    let top = a.bottom + 4
    if (top + h > vh - margin) {
      const above = a.top - h - 4
      top = above >= margin ? above : Math.max(margin, vh - h - margin)
    }
    setMaxH(vh - 2 * margin)
    setPos((prev) => (prev && prev.left === left && prev.top === top ? prev : { left, top }))
  }, [anchorRef])

  useLayoutEffect(() => {
    place()
  }, [place, more])

  useEffect(() => {
    const onResize = () => place()
    window.addEventListener('resize', onResize)
    window.addEventListener('scroll', onResize, true)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('scroll', onResize, true)
    }
  }, [place])

  useEffect(() => {
    const onDown = (e: Event) => {
      const t = e.target as Node
      if (popRef.current?.contains(t) || anchorRef.current?.contains(t)) return
      // Se o clique foi fora do próprio editor (ex: fundo da ficha), restaura a seleção do editor ao fechar.
      if (!editor.isDestroyed && !editor.view.dom.contains(t) && !isTypingField(e.target)) {
        restoreEditorSelection(editor, savedSelectionRef)
      }
      onClose()
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      restoreEditorSelection(editor, savedSelectionRef)
      onClose()
    }
    document.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [anchorRef, editor, onClose, savedSelectionRef])

  useEffect(
    () => () => {
      setKeepSelection(editor, false)
    },
    [editor],
  )

  const currentUp = current.toUpperCase()

  return createPortal(
    <div
      ref={popRef}
      role="dialog"
      aria-label={title}
      data-testid="notebook-color-popover"
      data-target={kind}
      onMouseDownCapture={() => captureEditorSelection(editor, savedSelectionRef)}
      onMouseDown={(e) => {
        if (!isTypingField(e.target)) e.preventDefault()
      }}
      onFocus={(e) => {
        if (isTypingField(e.target)) setKeepSelection(editor, true, savedSelectionRef.current)
      }}
      onBlur={(e) => {
        if (isTypingField(e.target)) setKeepSelection(editor, false)
      }}
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, maxHeight: maxH, visibility: pos ? 'visible' : 'hidden' }}
      className="fixed z-[60] w-max max-w-[calc(100vw-16px)] overflow-y-auto rounded-lg border-[3px] border-[#17111F] bg-[#F3EADB] p-2 shadow-[4px_4px_0_#17111F] kob-pop-in-soft"
    >
      <p className="px-0.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-[#5E4E70]">{title}</p>
      <div className="kob-swatch-grid" role="group" aria-label={`Cores prontas: ${title.toLowerCase()}`}>
        {colors.map((c, i) => {
          const active = c.value.toUpperCase() === currentUp
          return (
            <button
              key={c.value}
              type="button"
              data-testid={`notebook-swatch-${i}`}
              title={c.label}
              aria-label={c.label}
              aria-pressed={active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(c.value)}
              className="kob-swatch-hit cursor-pointer rounded-md focus-visible:outline-2 focus-visible:outline-[#6B3FA0]"
            >
              <span
                className={`kob-swatch-dot rounded-md border ${active ? 'border-[3px] border-[#17111F]' : 'border-[#17111F]/60'}`}
                style={{ backgroundColor: c.value }}
              />
            </button>
          )
        })}
      </div>
      <div className="mt-1.5 flex items-center gap-1.5">
        <button
          type="button"
          data-testid="notebook-color-none"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onNone}
          className="kob-nb-popbtn flex-1 rounded-md border border-[#8E7D9E] bg-[#FFFDF7] px-2 text-xs font-bold text-[#4A3B5C] hover:bg-[#EAE0CE] cursor-pointer"
        >
          Sem cor
        </button>
        <button
          type="button"
          data-testid="notebook-color-more"
          aria-expanded={more}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setMore((v) => !v)}
          className="kob-nb-popbtn flex-1 rounded-md border border-[#8E7D9E] bg-[#FFFDF7] px-2 text-xs font-bold text-[#4A3B5C] hover:bg-[#EAE0CE] cursor-pointer"
        >
          Mais cores
        </button>
      </div>
      {more && (
        <ColorWheel
          embedded
          label={kind === 'text' ? 'do texto' : 'do marca-texto'}
          onClose={onClose}
          onApply={onPick}
        />
      )}
    </div>,
    document.body,
  )
}

function Toolbar({ editor, savedSelectionRef }: { editor: Editor; savedSelectionRef: SavedRangeRef }) {
  const [panel, setPanel] = useState<PanelKind>(null)
  const [lastText, setLastText] = useState(DEFAULT_TEXT_COLOR)
  const [lastHighlight, setLastHighlight] = useState(DEFAULT_HIGHLIGHT_COLOR)
  const textAnchor = useRef<HTMLButtonElement | null>(null)
  const highlightAnchor = useRef<HTMLButtonElement | null>(null)
  const closePanel = useCallback(() => setPanel(null), [])
  const setSizeOpen = useCallback((open: boolean) => setPanel(open ? 'size' : null), [])
  const currentFont =
    (editor.getAttributes('textStyle').fontFamily as string | undefined) || FONT_OPTIONS[0].value
  const textColor = (editor.getAttributes('textStyle').color as string | undefined) || lastText
  const highlightColor = (editor.getAttributes('highlight').color as string | undefined) || lastHighlight

  const pickText = (hex: string) => {
    setLastText(hex)
    runToolbarCommand(editor, savedSelectionRef, (chain) => chain.setColor(hex))
    setPanel(null)
  }
  const pickHighlight = (hex: string) => {
    setLastHighlight(hex)
    runToolbarCommand(editor, savedSelectionRef, (chain) => chain.setHighlight({ color: hex }))
    setPanel(null)
  }

  const toggleColorPanel = (target: 'text' | 'highlight') => {
    captureEditorSelection(editor, savedSelectionRef)
    setPanel((prev) => {
      const next = prev === target ? null : target
      if (next === null) {
        restoreEditorSelection(editor, savedSelectionRef)
      }
      return next
    })
  }

  const headingBtn = (level: 1 | 2 | 3, Icon: typeof Heading1, title: string) => (
    <button
      type="button"
      data-testid={`notebook-h${level}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => runToolbarCommand(editor, savedSelectionRef, (chain) => chain.toggleHeading({ level }))}
      aria-pressed={editor.isActive('heading', { level })}
      title={`${title} (Ctrl+Alt+${level})`}
      aria-label={`${title} H${level}`}
      className={toolBtn(editor.isActive('heading', { level }))}
    >
      <Icon className="w-4 h-4" aria-hidden="true" />
    </button>
  )

  const fmtBtn = (
    label: string,
    Icon: typeof Bold,
    active: boolean,
    run: (chain: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>,
    testId?: string,
  ) => (
    <button
      type="button"
      data-testid={testId}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => runToolbarCommand(editor, savedSelectionRef, run)}
      aria-pressed={active}
      title={label}
      aria-label={label}
      className={toolBtn(active)}
    >
      <Icon className="w-4 h-4" aria-hidden="true" />
    </button>
  )

  const keep = (on: boolean) => setKeepSelection(editor, on, savedSelectionRef.current)

  return (
    <div
      role="toolbar"
      aria-label="Formatação do caderno"
      data-testid="notebook-toolbar"
      // Captura a seleção ativa antes de qualquer foco mudar; apenas mousedown (sem pointerdown, que falha no Firefox).
      onMouseDownCapture={() => captureEditorSelection(editor, savedSelectionRef)}
      onMouseDown={(e) => {
        if (!isTypingField(e.target)) e.preventDefault()
      }}
      onFocus={(e) => {
        if (isTypingField(e.target)) keep(true)
      }}
      onBlur={(e) => {
        if (isTypingField(e.target)) keep(false)
      }}
      className="kob-nb-toolbar relative p-1 bg-[#EAE0CE] border-2 border-[#17111F] rounded-t-lg"
    >
      <div className="kob-nb-row" data-testid="notebook-toolbar-format">
        <select
          aria-label="Família de fonte"
          data-testid="notebook-font"
          value={FONT_OPTIONS.some((o) => o.value === currentFont) ? currentFont : FONT_OPTIONS[0].value}
          onChange={(e) => {
            const val = e.target.value
            runToolbarCommand(editor, savedSelectionRef, (chain) => chain.setFontFamily(val))
          }}
          className="kob-nb-select h-[30px] w-[84px] max-w-full rounded-md border border-[#17111F] bg-[#FFFDF7] px-0.5 text-[12px] font-bold text-[#17111F] focus-visible:outline-2 focus-visible:outline-[#6B3FA0]"
        >
          {FONT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value} title={opt.hint}>
              {opt.label}
            </option>
          ))}
        </select>

        <FontSizeControl
          editor={editor}
          savedSelectionRef={savedSelectionRef}
          open={panel === 'size'}
          onOpenChange={setSizeOpen}
        />

        {fmtBtn('Negrito', Bold, editor.isActive('bold'), (c) => c.toggleBold(), 'notebook-bold')}
        {fmtBtn('Itálico', Italic, editor.isActive('italic'), (c) => c.toggleItalic(), 'notebook-italic')}
        {fmtBtn('Sublinhado', UnderlineIcon, editor.isActive('underline'), (c) => c.toggleUnderline(), 'notebook-underline')}
        {headingBtn(1, Heading1, 'Título grande')}
        {headingBtn(2, Heading2, 'Título')}
        {headingBtn(3, Heading3, 'Subtítulo')}
        {fmtBtn('Lista com marcadores', List, editor.isActive('bulletList'), (c) => c.toggleBulletList(), 'notebook-bullet-list')}
        {fmtBtn('Lista numerada', ListOrdered, editor.isActive('orderedList'), (c) => c.toggleOrderedList(), 'notebook-ordered-list')}

        <button
          ref={textAnchor}
          type="button"
          data-testid="notebook-text-color"
          aria-haspopup="dialog"
          aria-expanded={panel === 'text'}
          title="Cor do texto"
          aria-label="Cor do texto"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => toggleColorPanel('text')}
          className={`${toolBtn(false)} kob-nb-color-btn ${panel === 'text' ? 'ring-2 ring-[#6B3FA0] bg-[#F3EADB]' : ''}`}
        >
          <span aria-hidden="true" className="kob-nb-a">A</span>
          <span
            aria-hidden="true"
            data-testid="notebook-text-color-bar"
            className="kob-nb-bar"
            style={{ backgroundColor: textColor }}
          />
        </button>
        <button
          ref={highlightAnchor}
          type="button"
          data-testid="notebook-highlight-color"
          aria-haspopup="dialog"
          aria-expanded={panel === 'highlight'}
          title="Cor do marca-texto"
          aria-label="Cor do marca-texto"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => toggleColorPanel('highlight')}
          className={`${toolBtn(false)} kob-nb-color-btn ${panel === 'highlight' ? 'ring-2 ring-[#6B3FA0] bg-[#F3EADB]' : ''}`}
        >
          <Highlighter className="w-4 h-4" aria-hidden="true" />
          <span
            aria-hidden="true"
            data-testid="notebook-highlight-color-bar"
            className="kob-nb-bar"
            style={{ backgroundColor: highlightColor }}
          />
        </button>
      </div>

      {panel === 'text' && (
        <ColorPopover
          editor={editor}
          savedSelectionRef={savedSelectionRef}
          kind="text"
          anchorRef={textAnchor}
          current={textColor}
          onPick={pickText}
          onNone={() => {
            setLastText(DEFAULT_TEXT_COLOR)
            runToolbarCommand(editor, savedSelectionRef, (chain) => chain.unsetColor())
            setPanel(null)
          }}
          onClose={closePanel}
        />
      )}
      {panel === 'highlight' && (
        <ColorPopover
          editor={editor}
          savedSelectionRef={savedSelectionRef}
          kind="highlight"
          anchorRef={highlightAnchor}
          current={highlightColor}
          onPick={pickHighlight}
          onNone={() => {
            runToolbarCommand(editor, savedSelectionRef, (chain) => chain.unsetHighlight())
            setPanel(null)
          }}
          onClose={closePanel}
        />
      )}
    </div>
  )
}

/** Um editor por página (montado de novo ao trocar de página, com `key`). */
function PageEditor({
  content,
  onContent,
}: {
  content: TiptapDocument | null
  onContent: (doc: TiptapDocument | null) => void
}) {
  const onContentRef = useRef(onContent)
  onContentRef.current = onContent
  // O que o próprio editor já emitiu: um eco atrasado do estado pai não pode desfazer o que foi feito depois.
  const emittedRef = useRef<string[]>([])
  // Última seleção não vazia do ProseMirror (equivalente ao Range ativo), preservada mesmo se o editor perder foco.
  const savedSelectionRef = useRef<SavedRange | null>(null)

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      Underline,
      Highlight.configure({ multicolor: true }),
      KeepSelection,
    ],
    content: content ?? EMPTY_DOC,
    editorProps: {
      attributes: {
        class:
          'kob-tiptap-prose focus:outline-none min-h-[240px] pl-9 pr-4 py-0 text-[#17111F]',
        'aria-label': 'Editor do caderno de anotações',
      },
    },
    onSelectionUpdate: ({ editor: instance }) => {
      const { from, to, empty } = instance.state.selection
      if (!empty) {
        savedSelectionRef.current = { from, to }
      } else if (instance.view.hasFocus()) {
        savedSelectionRef.current = null
      }
    },
    onBlur: ({ editor: instance }) => {
      const { from, to, empty } = instance.state.selection
      if (!empty) {
        savedSelectionRef.current = { from, to }
      }
    },
    onUpdate: ({ editor: instance }) => {
      const { from, to, empty } = instance.state.selection
      if (!empty) {
        savedSelectionRef.current = { from, to }
      }
      const json = instance.getJSON()
      emittedRef.current = [...emittedRef.current.slice(-30), JSON.stringify(json)]
      onContentRef.current(instance.isEmpty ? null : (json as TiptapDocument))
    },
  })

  useEffect(() => {
    if (!editor) return
    const current = JSON.stringify(editor.getJSON())
    const incoming = JSON.stringify(content ?? EMPTY_DOC)
    if (current !== incoming && !editor.isFocused && !emittedRef.current.includes(incoming)) {
      editor.commands.setContent(content ?? EMPTY_DOC, { emitUpdate: false })
    }
  }, [editor, content])

  if (!editor) return null

  return (
    <div className="flex flex-col min-h-0 flex-1">
      <Toolbar editor={editor} savedSelectionRef={savedSelectionRef} />
      <div
        data-testid="notebook-editor"
        className="flex-1 min-h-0 overflow-y-auto border-x-2 border-b-2 border-[#17111F] rounded-b-lg notebook-lined-paper"
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}

export function NotebookTab({ notebook, onChange, onExport, pageKey = null }: NotebookTabProps) {
  const pages = notebook.pages
  const count = Math.max(1, pages.length)
  const [rawIndex, setIndex] = useSessionIndex(pageKey)
  const [turn, setTurn] = useState<'next' | 'prev' | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const index = Math.min(rawIndex, count - 1)
  const [jumpValue, setJumpValue] = useState<string | null>(null)
  const canExport = pages.some((p) => pageHasContent(p))

  // Caderno sem páginas = uma página em branco; ela só passa a existir ao escrever.
  const virtualPage = useRef<NotebookPage>({ id: 'page-1', title: '', content: null })
  const page: NotebookPage = pages[index] ?? virtualPage.current

  const notebookRef = useRef(notebook)
  notebookRef.current = notebook

  const patchPage = (pageId: string, patch: Partial<Omit<NotebookPage, 'id'>>) => {
    const current = notebookRef.current.pages
    if (current.length === 0) {
      onChange({ pages: [{ ...virtualPage.current, ...patch }] })
      return
    }
    onChange({ pages: current.map((p) => (p.id === pageId ? { ...p, ...patch } : p)) })
  }

  const goTo = (target: number) => {
    const clamped = Math.max(0, Math.min(count - 1, target))
    if (clamped === index) return
    setTurn(clamped > index ? 'next' : 'prev')
    setConfirmRemove(false)
    setIndex(clamped)
  }

  const addPage = () => {
    const base = pages.length === 0 ? [virtualPage.current] : pages
    onChange({ pages: [...base, { id: newPageId(), title: '', content: null }] })
    setTurn('next')
    setConfirmRemove(false)
    setIndex(base.length)
  }

  const doRemove = () => {
    if (pages.length === 0) return
    const next = pages.filter((_, i) => i !== index)
    onChange({ pages: next })
    setConfirmRemove(false)
    setTurn('prev')
    setIndex(Math.max(0, Math.min(index, next.length - 1)))
  }

  const removePage = () => {
    if (pages.length === 0) return
    if (pageHasContent(pages[index])) {
      setConfirmRemove(true)
    } else {
      doRemove()
    }
  }

  const commitJump = (raw: string) => {
    setJumpValue(null)
    const n = Number.parseInt(raw, 10)
    if (!Number.isFinite(n)) return
    goTo(Math.max(1, Math.min(count, n)) - 1)
  }

  const navBtn =
    'min-h-[40px] min-w-[40px] max-lg:min-h-[44px] max-lg:min-w-[44px] inline-flex items-center justify-center rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] disabled:opacity-35 disabled:cursor-not-allowed text-[#17111F] cursor-pointer shadow-[2px_2px_0_#17111F]'

  return (
    <div className="flex flex-col h-full min-h-0 gap-2">
      <div className="shrink-0 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5 max-sm:w-full max-sm:justify-between">
          <button
            type="button"
            data-testid="notebook-page-prev"
            aria-label="Página anterior"
            disabled={index === 0}
            onClick={() => goTo(index - 1)}
            className={navBtn}
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <span
            data-testid="notebook-page-indicator"
            aria-live="polite"
            className="font-display text-lg tracking-wide text-[#17111F] px-1 whitespace-nowrap inline-flex items-center gap-1.5"
          >
            Página
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              data-testid="notebook-page-jump"
              aria-label="Ir para a página"
              maxLength={4}
              value={jumpValue ?? String(index + 1)}
              onChange={(e) => setJumpValue(e.target.value.replace(/\D/g, '').slice(0, 4))}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={(e) => {
                if (jumpValue !== null) commitJump(e.currentTarget.value)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  commitJump(e.currentTarget.value)
                  e.currentTarget.blur()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  setJumpValue(null)
                  e.currentTarget.blur()
                }
              }}
              className="kob-ink-field w-[4.25ch] max-lg:min-w-[44px] max-lg:min-h-[44px] box-content px-1 py-0.5 text-center font-display text-lg text-[#17111F]"
            />
            de {count}
          </span>
          <button
            type="button"
            data-testid="notebook-page-next"
            aria-label="Próxima página"
            disabled={index >= count - 1}
            onClick={() => goTo(index + 1)}
            className={navBtn}
          >
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="ml-auto max-sm:ml-0 max-sm:w-full inline-flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            data-testid="notebook-page-add"
            onClick={addPage}
            className="min-h-[40px] max-lg:min-h-[44px] max-sm:flex-1 max-sm:justify-center inline-flex items-center gap-1 px-3 max-sm:px-2.5 whitespace-nowrap rounded-lg border-2 border-[#17111F] bg-[#3FB5A8] hover:bg-[#2F9E91] font-display text-base uppercase tracking-wide text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Nova página</span>
          </button>
          {onExport && (
            <button
              type="button"
              data-testid="notebook-export"
              disabled={!canExport}
              title={canExport ? 'Exportar o caderno em PDF' : 'Escreva algo para poder exportar'}
              onClick={onExport}
              className="min-h-[40px] max-lg:min-h-[44px] max-sm:flex-1 max-sm:justify-center inline-flex items-center gap-1 px-3 max-sm:px-2.5 whitespace-nowrap rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#E0B020] disabled:opacity-40 disabled:cursor-not-allowed font-display text-base uppercase tracking-wide text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer"
            >
              <FileDown className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Exportar PDF</span>
            </button>
          )}
          <button
            type="button"
            data-testid="notebook-page-remove"
            aria-label="Apagar esta página"
            title="Apagar esta página"
            disabled={pages.length === 0}
            onClick={removePage}
            className="min-h-[40px] min-w-[40px] max-lg:min-h-[44px] max-lg:min-w-[44px] shrink-0 inline-flex items-center justify-center rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#FDECEB] disabled:opacity-35 disabled:cursor-not-allowed text-[#B8282E] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {confirmRemove && (
        <ConfirmDialog
          titleId="notebook-remove-title"
          title="Apagar esta página?"
          testId="notebook-page-remove-confirm"
          alert
          actions={[
            { label: 'Cancelar', tone: 'neutral', onClick: () => setConfirmRemove(false), testId: 'notebook-page-remove-cancel' },
            { label: 'Apagar', tone: 'danger', onClick: doRemove, testId: 'notebook-page-remove-yes' },
          ]}
        >
          Esta página tem anotações. Apagar mesmo?
        </ConfirmDialog>
      )}

      <input
        type="text"
        data-testid="notebook-page-title"
        maxLength={60}
        aria-label="Título da página"
        value={page.title}
        onChange={(e) => patchPage(page.id, { title: e.target.value })}
        placeholder="Título da página (opcional)"
        className="kob-ink-field shrink-0 w-full px-1.5 py-1 font-display text-xl tracking-wide text-[#17111F]"
      />

      <div
        key={page.id}
        className={`flex flex-col flex-1 min-h-0 ${
          turn === 'next' ? 'kob-page-turn-next' : turn === 'prev' ? 'kob-page-turn-prev' : ''
        }`}
      >
        <PageEditor content={page.content} onContent={(doc) => patchPage(page.id, { content: doc })} />
      </div>
    </div>
  )
}
