import { Fragment, type CSSProperties, type ReactNode } from 'react'

const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%]+\))$/

export function renderTiptapNode(node: Record<string, unknown>, key: number): ReactNode {
  const type = node.type as string | undefined
  const text = typeof node.text === 'string' ? node.text : null
  const content = Array.isArray(node.content)
    ? (node.content as Record<string, unknown>[])
    : []

  if (type === 'text' && text !== null) {
    let el: ReactNode = text
    const marks = Array.isArray(node.marks)
      ? (node.marks as Array<{ type: string; attrs?: Record<string, unknown> }>)
      : []
    const style: CSSProperties = {}
    for (const m of marks) {
      if (m.type === 'bold') el = <strong>{el}</strong>
      if (m.type === 'italic') el = <em>{el}</em>
      if (m.type === 'underline') el = <u>{el}</u>
      if (m.type === 'textStyle') {
        const a = m.attrs ?? {}
        if (typeof a.color === 'string' && SAFE_COLOR.test(a.color)) style.color = a.color
        if (typeof a.fontSize === 'number' && a.fontSize >= 8 && a.fontSize <= 96) style.fontSize = `${a.fontSize}px`
        if (typeof a.fontFamily === 'string' && /^[\w\s,'"-]+$/.test(a.fontFamily)) style.fontFamily = a.fontFamily
      }
      if (m.type === 'highlight') {
        const c = m.attrs?.color
        style.backgroundColor = typeof c === 'string' && SAFE_COLOR.test(c) ? c : '#FDE047'
      }
    }
    if (Object.keys(style).length > 0) {
      el = (
        <span style={{ ...style, lineHeight: 1.35, WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>{el}</span>
      )
    }
    return <Fragment key={key}>{el}</Fragment>
  }

  const children = content.map((child, idx) => renderTiptapNode(child, idx))

  switch (type) {
    case 'doc':
      return <>{children}</>
    case 'heading': {
      const level = (node.attrs as { level?: number } | undefined)?.level ?? 2
      if (level === 1) {
        return (
          <h3 key={key} className="font-bold text-xl leading-tight mt-3 mb-1 break-words [overflow-wrap:anywhere]">
            {children}
          </h3>
        )
      }
      return level === 3 ? (
        <h4 key={key} className="font-bold text-sm leading-snug mt-2 mb-1 break-words [overflow-wrap:anywhere]">
          {children}
        </h4>
      ) : (
        <h3 key={key} className="font-bold text-base leading-snug mt-2.5 mb-1 break-words [overflow-wrap:anywhere]">
          {children}
        </h3>
      )
    }
    case 'bulletList':
      return (
        <ul key={key} className="list-disc pl-5 my-1 space-y-0.5">
          {children}
        </ul>
      )
    case 'orderedList':
      return (
        <ol key={key} className="list-decimal pl-5 my-1 space-y-0.5">
          {children}
        </ol>
      )
    case 'listItem':
      return <li key={key} className="break-words [overflow-wrap:anywhere]">{children}</li>
    case 'paragraph':
    default:
      return (
        <p key={key} className="my-1 min-h-[1em] break-words [overflow-wrap:anywhere]">
          {children}
        </p>
      )
  }
}
