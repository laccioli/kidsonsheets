import { Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import type { Notebook, NotebookPage } from '../../../types/sheet'
import { COVER_SPECK_TILE, COVER_SPECKS_PATH } from './notebookCoverSpecks'

const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\))$/
const SAFE_FONT = /^[\w\s,'"-]+$/
const HEADING_PX: Record<number, number> = { 1: 40, 2: 28, 3: 20 }

type Json = Record<string, unknown>

function renderText(node: Json, key: number): ReactNode {
  const text = typeof node.text === 'string' ? node.text : ''
  let el: ReactNode = text
  const marks = Array.isArray(node.marks) ? (node.marks as Array<{ type: string; attrs?: Json }>) : []
  const style: CSSProperties = {}
  for (const m of marks) {
    if (m.type === 'bold') el = <strong>{el}</strong>
    if (m.type === 'italic') el = <em>{el}</em>
    if (m.type === 'underline') el = <u>{el}</u>
    if (m.type === 'strike') el = <s>{el}</s>
    if (m.type === 'textStyle') {
      const a = m.attrs ?? {}
      if (typeof a.color === 'string' && SAFE_COLOR.test(a.color)) style.color = a.color
      if (typeof a.fontSize === 'number' && a.fontSize >= 8 && a.fontSize <= 96) style.fontSize = `${a.fontSize}px`
      if (typeof a.fontFamily === 'string' && SAFE_FONT.test(a.fontFamily)) style.fontFamily = a.fontFamily
    }
    if (m.type === 'highlight') {
      const c = m.attrs?.color
      style.backgroundColor = typeof c === 'string' && SAFE_COLOR.test(c) ? c : '#FDE047'
    }
  }
  if (Object.keys(style).length > 0) {
    el = <span style={style}>{el}</span>
  }
  return <Fragment key={key}>{el}</Fragment>
}

function renderNode(node: Json, key: number): ReactNode {
  const type = node.type as string | undefined
  if (type === 'text') return renderText(node, key)
  if (type === 'hardBreak') return <br key={key} />
  const content = Array.isArray(node.content) ? (node.content as Json[]) : []
  const children = content.map((child, i) => renderNode(child, i))
  switch (type) {
    case 'heading': {
      const level = (node.attrs as { level?: number } | undefined)?.level ?? 2
      const size = HEADING_PX[level] ?? HEADING_PX[2]
      return (
        <p key={key} className="kob-nbprint-heading" style={{ fontSize: `${size}px` }}>
          {children}
        </p>
      )
    }
    case 'bulletList':
      return <ul key={key}>{children}</ul>
    case 'orderedList':
      return <ol key={key}>{children}</ol>
    case 'listItem':
      return <li key={key}>{children}</li>
    case 'blockquote':
      return <blockquote key={key}>{children}</blockquote>
    case 'paragraph':
    default:
      return <p key={key}>{children}</p>
  }
}

function pageHasText(page: NotebookPage): boolean {
  if (page.title.trim()) return true
  return /"text":"[^"]/.test(JSON.stringify(page.content ?? {}))
}

// O ladrilho de manchinhas repete 2 x 3 e cobre a folha inteira.
const COVER_TILES: [number, number][] = [0, 1, 2].flatMap((row) =>
  [0, 1].map((col): [number, number] => [col * COVER_SPECK_TILE.width, row * COVER_SPECK_TILE.height]),
)

/** Capa e páginas do caderno prontas para o "salvar como PDF" do navegador. */
export function NotebookPrintView({
  notebook,
  characterName,
  archetype,
  campaignName,
  portraitUrl,
}: {
  notebook: Notebook
  characterName: string
  archetype: string
  campaignName: string | null
  portraitUrl: string | null
}) {
  const pages = notebook.pages.filter(pageHasText)
  const name = characterName.trim()
  const footerName = name ? `Caderno de ${name}` : 'Caderno'
  const cssString = footerName.replace(/[\\"\n\r]/g, ' ')
  const [today] = useState(() =>
    new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }),
  )
  const fields: [string, string][] = [['Nome:', name || 'Personagem sem nome']]
  if (archetype.trim()) fields.push(['Tropo:', archetype.trim()])
  if (campaignName?.trim()) fields.push(['Mesa:', campaignName.trim()])
  fields.push(['Data:', today])

  return (
    <div className="kob-nbprint" data-testid="notebook-print">
      <style>{`
        @page kob-notebook {
          size: A4 portrait;
          margin: 18mm;
          @bottom-left {
            content: "${cssString}";
            font: 700 9pt "DM Sans", sans-serif;
            color: #6B3FA0;
          }
          @bottom-right {
            content: counter(page);
            font: 400 14pt "Londrina Solid", sans-serif;
            color: #B51766;
          }
        }
        @page kob-cover {
          size: A4 portrait;
          margin: 0;
        }
        @media print {
          html, body { background: #FFFDF7 !important; }
        }
      `}</style>

      <section className="kob-nbprint-cover">
        <svg className="kob-nbprint-marble" viewBox="0 0 210 297" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <path id="kob-nbprint-specks" d={COVER_SPECKS_PATH} />
          </defs>
          <rect x="0" y="0" width="210" height="297" fill="#0d0d0d" />
          <g fill="#ffffff">
            {COVER_TILES.map(([x, y]) => (
              <use key={`${x}-${y}`} href="#kob-nbprint-specks" x={x} y={y} />
            ))}
          </g>
        </svg>
        <div className="kob-nbprint-spine" aria-hidden="true" />
        <div className="kob-nbprint-label">
          <div className="kob-nbprint-label-inner">
            <h1 className="kob-nbprint-cover-title">Caderno</h1>
            <div className="kob-nbprint-lines">
              {fields.map(([label, value]) => (
                <p key={label} className="kob-nbprint-line">
                  <span className="kob-nbprint-line-label">{label}</span>
                  <span className="kob-nbprint-line-value">{value}</span>
                </p>
              ))}
            </div>
          </div>
        </div>
        {portraitUrl && (
          <div className="kob-nbprint-photo">
            <img src={portraitUrl} alt="" />
          </div>
        )}
      </section>

      {pages.map((page, i) => {
        const raw = (page.content as unknown as Json | null)?.content
        const nodes = Array.isArray(raw) ? (raw as Json[]) : []
        const originalIndex = notebook.pages.indexOf(page) + 1
        return (
          <section key={page.id} className="kob-nbprint-page">
            <h2 className="kob-nbprint-title">{page.title.trim() || `Página ${originalIndex || i + 1}`}</h2>
            <div className="kob-nbprint-body">{nodes.map((n, k) => renderNode(n, k))}</div>
          </section>
        )
      })}
    </div>
  )
}
