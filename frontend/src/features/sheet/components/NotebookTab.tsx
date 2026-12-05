import { useCallback, useEffect, useRef, useState } from 'react'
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
  List,
  ListOrdered,
  Pencil,
  Plus,
  Trash2,
  Underline as UnderlineIcon,
} from 'lucide-react'
import {
  MAX_NOTEBOOK_PAGES,
  type Notebook,
  type NotebookPage,
  type TiptapDocument,
} from '../../../types/sheet'
import { ColorWheel } from './ColorWheel'
import { ConfirmDialog } from './ConfirmDialog'
import {
  clampFontSize,
  DEFAULT_FONT_SIZE,
  FONT_SIZE_PRESETS,
  FontSize,
  MAX_FONT_SIZE,
  MIN_FONT_SIZE,
} from './fontSize'

interface NotebookTabProps {
  notebook: Notebook
  onChange: (notebook: Notebook) => void
}

export const FONT_OPTIONS = [
  { label: 'Caderno (Sans)', value: 'DM Sans, system-ui, sans-serif' },
  { label: 'Mão (Patrick Hand)', value: 'Patrick Hand, cursive' },
  { label: 'Cartaz (Londrina)', value: 'Londrina Solid, sans-serif' },
  { label: 'Livro (Serif)', value: 'Bitter, Georgia, serif' },
  { label: 'Máquina (Mono)', value: 'IBM Plex Mono, monospace' },
]

const TEXT_COLORS = [
  { label: 'Tinta escura', value: '#17111F' },
  { label: 'Violeta', value: '#6B3FA0' },
  { label: 'Magenta', value: '#B51766' },
  { label: 'Verde-azulado', value: '#166960' },
]

const HIGHLIGHT_COLORS = [
  { label: 'Marca-texto amarelo', value: '#FDE047' },
  { label: 'Marca-texto rosa', value: '#F9A8D4' },
  { label: 'Marca-texto água', value: '#99F6E4' },
]

const WHEEL_GRADIENT =
  'conic-gradient(hsl(0 85% 50%), hsl(60 85% 50%), hsl(120 85% 50%), hsl(180 85% 50%), hsl(240 85% 50%), hsl(300 85% 50%), hsl(360 85% 50%))'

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
  `min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-md border text-xs cursor-pointer ${
    active
      ? 'bg-[#26153F] text-[#F2C230] border-[#17111F]'
      : 'bg-[#FFFDF7] text-[#17111F] border-[#8E7D9E] hover:bg-[#F3EADB]'
  }`

const HEADING_SIZES: Record<number, number> = { 1: 44, 2: 32, 3: 22 }

/** Tamanho da fonte em px: campo numérico + lista de tamanhos prontos. Aplica à seleção (ou ao que for digitado em seguida). */
function FontSizeControl({ editor }: { editor: Editor }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  const attrSize = editor.getAttributes('textStyle').fontSize as number | undefined
  const headingLevel = [1, 2, 3].find((l) => editor.isActive('heading', { level: l }))
  const current = attrSize ?? (headingLevel ? HEADING_SIZES[headingLevel] : DEFAULT_FONT_SIZE)

  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  const apply = (size: number, refocus: boolean) => {
    const clamped = clampFontSize(size)
    const chain = refocus ? editor.chain().focus() : editor.chain()
    chain.setNotebookFontSize(clamped).run()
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
    <div ref={wrapRef} className="relative inline-flex items-center gap-1" role="group" aria-label="Tamanho da fonte">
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
          }
        }}
        onBlur={(e) => {
          if (draft !== null) commitText(e.currentTarget.value, false)
        }}
        className="h-[36px] w-[64px] rounded-md border border-[#17111F] bg-[#FFFDF7] px-1.5 text-center text-[15px] font-bold tabular-nums text-[#17111F] focus-visible:outline-2 focus-visible:outline-[#6B3FA0]"
      />
      <span className="text-xs font-bold text-[#4A3B5C]" aria-hidden="true">
        px
      </span>
      <button
        type="button"
        data-testid="notebook-font-size-menu"
        aria-haspopup="listbox"
        aria-expanded={menuOpen}
        aria-label="Tamanhos prontos"
        title="Tamanhos prontos"
        onClick={() => setMenuOpen((v) => !v)}
        className={`${toolBtn(menuOpen)} h-[36px] w-[36px]`}
      >
        <ChevronDown className="w-4 h-4" aria-hidden="true" />
      </button>
      {menuOpen && (
        <ul
          role="listbox"
          aria-label="Tamanhos prontos"
          className="absolute left-0 top-full z-[45] mt-1 w-[7.5rem] max-h-[min(60vh,20rem)] overflow-y-auto rounded-lg border-[3px] border-[#17111F] bg-[#F3EADB] p-1 shadow-[4px_4px_0_#17111F] kob-pop-in"
        >
          {FONT_SIZE_PRESETS.map((size) => (
            <li key={size} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={current === size}
                data-testid={`notebook-font-size-option-${size}`}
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

type WheelKind = 'text' | 'highlight' | null

function Toolbar({ editor }: { editor: Editor }) {
  const [openWheel, setOpenWheel] = useState<WheelKind>(null)
  const textWheelRef = useRef<HTMLButtonElement | null>(null)
  const highlightWheelRef = useRef<HTMLButtonElement | null>(null)
  const closeWheel = useCallback(() => setOpenWheel(null), [])
  const currentFont =
    (editor.getAttributes('textStyle').fontFamily as string | undefined) || FONT_OPTIONS[0].value

  const focusRing =
    'focus-visible:outline-2 focus-visible:outline-[#6B3FA0]'
  const headingBtn = (level: 1 | 2 | 3, Icon: typeof Heading1, title: string) => (
    <button
      type="button"
      data-testid={`notebook-h${level}`}
      onClick={() => editor.chain().focus().toggleHeading({ level }).run()}
      aria-pressed={editor.isActive('heading', { level })}
      title={`${title} (Ctrl+Alt+${level})`}
      aria-label={`${title} H${level}`}
      className={toolBtn(editor.isActive('heading', { level }))}
    >
      <Icon className="w-4 h-4" aria-hidden="true" />
    </button>
  )

  return (
    <div
      role="toolbar"
      aria-label="Formatação do caderno"
      className="relative flex flex-col gap-1.5 p-2 bg-[#EAE0CE] border-2 border-[#17111F] rounded-t-lg"
    >
      {/* Linha 1: formatação */}
      <div className="flex flex-wrap items-center gap-1.5" data-testid="notebook-toolbar-format">
        <select
          aria-label="Família de fonte"
          data-testid="notebook-font"
          value={FONT_OPTIONS.some((o) => o.value === currentFont) ? currentFont : FONT_OPTIONS[0].value}
          onChange={(e) => editor.chain().focus().setFontFamily(e.target.value).run()}
          className="min-h-[36px] max-w-full rounded-md border border-[#17111F] bg-[#FFFDF7] px-2 text-[15px] font-bold text-[#17111F] focus-visible:outline-2 focus-visible:outline-[#6B3FA0]"
        >
          {FONT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        <FontSizeControl editor={editor} />

        <button type="button" onClick={() => editor.chain().focus().toggleBold().run()} aria-pressed={editor.isActive('bold')} title="Negrito" aria-label="Negrito" className={toolBtn(editor.isActive('bold'))}>
          <Bold className="w-4 h-4" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => editor.chain().focus().toggleItalic().run()} aria-pressed={editor.isActive('italic')} title="Itálico" aria-label="Itálico" className={toolBtn(editor.isActive('italic'))}>
          <Italic className="w-4 h-4" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => editor.chain().focus().toggleUnderline().run()} aria-pressed={editor.isActive('underline')} title="Sublinhado" aria-label="Sublinhado" className={toolBtn(editor.isActive('underline'))}>
          <UnderlineIcon className="w-4 h-4" aria-hidden="true" />
        </button>
        {headingBtn(1, Heading1, 'Título grande')}
        {headingBtn(2, Heading2, 'Título')}
        {headingBtn(3, Heading3, 'Subtítulo')}
        <button type="button" onClick={() => editor.chain().focus().toggleBulletList().run()} aria-pressed={editor.isActive('bulletList')} title="Lista com marcadores" aria-label="Lista com marcadores" className={toolBtn(editor.isActive('bulletList'))}>
          <List className="w-4 h-4" aria-hidden="true" />
        </button>
        <button type="button" onClick={() => editor.chain().focus().toggleOrderedList().run()} aria-pressed={editor.isActive('orderedList')} title="Lista numerada" aria-label="Lista numerada" className={toolBtn(editor.isActive('orderedList'))}>
          <ListOrdered className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Linha 2: cor do texto (lápis) */}
      <div role="group" className="relative flex flex-wrap items-center gap-1" aria-label="Cor do texto" data-testid="notebook-toolbar-text">
        <Pencil className="w-5 h-5 mr-1 text-[#4A3B5C]" aria-hidden="true" data-testid="notebook-text-icon" />
        {TEXT_COLORS.map((c) => (
          <button
            key={c.value}
            type="button"
            title={c.label}
            aria-label={c.label}
            onClick={() => editor.chain().focus().setColor(c.value).run()}
            className={`kob-swatch-hit cursor-pointer rounded-md ${focusRing}`}
          >
            <span className="kob-swatch-dot rounded-full border border-[#17111F]" style={{ backgroundColor: c.value }} />
          </button>
        ))}
        <button
          ref={textWheelRef}
          type="button"
          data-testid="notebook-color-wheel"
          aria-haspopup="dialog"
          aria-expanded={openWheel === 'text'}
          title="Roda de cores do texto"
          aria-label="Abrir roda de cores do texto"
          onClick={() => setOpenWheel((v) => (v === 'text' ? null : 'text'))}
          className={`kob-swatch-hit kob-swatch-hit-wheel cursor-pointer rounded-md ${focusRing}`}
        >
          <span
            data-testid="notebook-color-wheel-disc"
            className="kob-swatch-dot kob-swatch-wheel rounded-full border-2 border-[#17111F]"
            style={{ background: WHEEL_GRADIENT }}
          />
        </button>
        {openWheel === 'text' && (
          <ColorWheel
            anchorRef={textWheelRef}
            label="do texto"
            resetLabel="Cor padrão"
            onClose={closeWheel}
            onApply={(hex) => editor.chain().focus().setColor(hex).run()}
            onReset={() => editor.chain().focus().unsetColor().run()}
          />
        )}
      </div>

      {/* Linha 3: marca-texto */}
      <div role="group" className="relative flex flex-wrap items-center gap-1" aria-label="Marca-texto" data-testid="notebook-toolbar-highlight">
        <Highlighter className="w-5 h-5 mr-1 text-[#4A3B5C]" aria-hidden="true" data-testid="notebook-highlight-icon" />
        {HIGHLIGHT_COLORS.map((h) => (
          <button
            key={h.value}
            type="button"
            title={h.label}
            aria-label={h.label}
            onClick={() => editor.chain().focus().toggleHighlight({ color: h.value }).run()}
            className={`kob-swatch-hit cursor-pointer rounded-md ${focusRing}`}
          >
            <span className="kob-swatch-dot rounded-full border border-[#17111F]" style={{ backgroundColor: h.value }} />
          </button>
        ))}
        <button
          ref={highlightWheelRef}
          type="button"
          data-testid="notebook-highlight-wheel"
          aria-haspopup="dialog"
          aria-expanded={openWheel === 'highlight'}
          title="Roda de cores do marca-texto"
          aria-label="Abrir roda de cores do marca-texto"
          onClick={() => setOpenWheel((v) => (v === 'highlight' ? null : 'highlight'))}
          className={`kob-swatch-hit kob-swatch-hit-wheel cursor-pointer rounded-md ${focusRing}`}
        >
          <span
            data-testid="notebook-highlight-wheel-disc"
            className="kob-swatch-dot kob-swatch-wheel rounded-full border-2 border-[#17111F]"
            style={{ background: WHEEL_GRADIENT }}
          />
        </button>
        <button
          type="button"
          data-testid="notebook-highlight-clear"
          title="Remover marca-texto"
          aria-label="Remover marca-texto"
          onClick={() => editor.chain().focus().unsetHighlight().run()}
          className="px-2 h-[30px] rounded border border-[#8E7D9E] bg-[#FFFDF7] text-xs font-semibold text-[#4A3B5C] cursor-pointer"
        >
          limpar
        </button>
        {openWheel === 'highlight' && (
          <ColorWheel
            anchorRef={highlightWheelRef}
            label="do marca-texto"
            resetLabel="Sem marca-texto"
            onClose={closeWheel}
            onApply={(hex) => editor.chain().focus().setHighlight({ color: hex }).run()}
            onReset={() => editor.chain().focus().unsetHighlight().run()}
          />
        )}
      </div>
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

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] } }),
      TextStyle,
      FontFamily,
      FontSize,
      Color,
      Underline,
      Highlight.configure({ multicolor: true }),
    ],
    content: content ?? EMPTY_DOC,
    editorProps: {
      attributes: {
        class:
          'kob-tiptap-prose focus:outline-none min-h-[240px] pl-9 pr-4 py-0 text-[#17111F]',
        'aria-label': 'Editor do caderno de anotações',
      },
    },
    onUpdate: ({ editor: instance }) => {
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
      <Toolbar editor={editor} />
      <div
        data-testid="notebook-editor"
        className="flex-1 min-h-0 overflow-y-auto border-x-2 border-b-2 border-[#17111F] rounded-b-lg notebook-lined-paper"
      >
        <EditorContent editor={editor} />
      </div>
    </div>
  )
}

export function NotebookTab({ notebook, onChange }: NotebookTabProps) {
  const pages = notebook.pages
  const count = Math.max(1, pages.length)
  const [rawIndex, setIndex] = useState(0)
  const [turn, setTurn] = useState<'next' | 'prev' | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const index = Math.min(rawIndex, count - 1)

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
    if (count >= MAX_NOTEBOOK_PAGES) return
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

  const navBtn =
    'min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] disabled:opacity-35 disabled:cursor-not-allowed text-[#17111F] cursor-pointer shadow-[2px_2px_0_#17111F]'

  return (
    <div className="flex flex-col h-full min-h-0 gap-2">
      <div className="shrink-0 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5">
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
            className="font-display text-lg tracking-wide text-[#17111F] px-1 whitespace-nowrap"
          >
            Página {index + 1} de {count}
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

        <div className="ml-auto inline-flex flex-wrap items-center justify-end gap-1.5">
          {count >= MAX_NOTEBOOK_PAGES && (
            <span
              data-testid="notebook-page-limit"
              className="text-sm font-bold text-[#7A181D] whitespace-nowrap"
            >
              {MAX_NOTEBOOK_PAGES} de {MAX_NOTEBOOK_PAGES} páginas
            </span>
          )}
          <button
            type="button"
            data-testid="notebook-page-add"
            disabled={count >= MAX_NOTEBOOK_PAGES}
            aria-label={count >= MAX_NOTEBOOK_PAGES ? `Nova página (limite de ${MAX_NOTEBOOK_PAGES} páginas)` : undefined}
            title={count >= MAX_NOTEBOOK_PAGES ? `Limite de ${MAX_NOTEBOOK_PAGES} páginas` : undefined}
            onClick={addPage}
            className="min-h-[40px] inline-flex items-center gap-1 px-3 rounded-lg border-2 border-[#17111F] bg-[#3FB5A8] hover:bg-[#2F9E91] disabled:opacity-40 disabled:cursor-not-allowed font-display text-base uppercase tracking-wide text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Nova página</span>
          </button>
          <button
            type="button"
            data-testid="notebook-page-remove"
            aria-label="Apagar esta página"
            title="Apagar esta página"
            disabled={pages.length === 0}
            onClick={removePage}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#FDECEB] disabled:opacity-35 disabled:cursor-not-allowed text-[#B8282E] cursor-pointer"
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

      <div
        role="tablist"
        aria-label="Páginas do caderno"
        className="shrink-0 flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {Array.from({ length: count }, (_, i) => {
          const active = i === index
          const title = pages[i]?.title.trim()
          return (
            <button
              key={pages[i]?.id ?? 'virtual'}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`notebook-page-${i + 1}`}
              title={title ? `${i + 1}. ${title}` : `Página ${i + 1}`}
              onClick={() => goTo(i)}
              className={`min-h-[36px] min-w-[36px] px-2 rounded-md border-2 font-display text-base shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B] ${
                active
                  ? 'bg-[#26153F] text-[#F2C230] border-[#17111F] shadow-[2px_2px_0_#E5348B]'
                  : 'bg-[#FAF5EC] text-[#17111F] border-[#8E7D9E] hover:bg-[#F3EADB]'
              }`}
            >
              {i + 1}
            </button>
          )
        })}
      </div>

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
