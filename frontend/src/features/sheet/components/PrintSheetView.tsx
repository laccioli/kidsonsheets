import { Fragment, type CSSProperties, type ReactNode } from 'react'
import type { PresetIntimacyOption } from '../../../types/presets'
import {
  AGE_GROUP_LABELS,
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  DEFAULT_INTIMACY_EMPTY_LABEL,
  DEFAULT_INTIMACY_OPTIONS,
  formatConsentSummary,
  injuryPenalties,
  type SheetData,
} from '../../../types/sheet'
import { PolyhedralDie } from '../dice/PolyhedralDie'

interface PrintSheetViewProps {
  data: SheetData
  portraitUrl: string | null
  intimacyOptions?: PresetIntimacyOption[]
  intimacyEmptyLabel?: string
}

const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?([ds.,%]+)|hsla?([ds.,%]+))$/

function renderTiptapNode(node: Record<string, unknown>, key: number): ReactNode {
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
        if (typeof a.fontFamily === 'string' && /^[ws,'"-]+$/.test(a.fontFamily)) style.fontFamily = a.fontFamily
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

export function PrintSheetView({
  data,
  portraitUrl,
  intimacyOptions = DEFAULT_INTIMACY_OPTIONS,
  intimacyEmptyLabel = DEFAULT_INTIMACY_EMPTY_LABEL,
}: PrintSheetViewProps) {
  const litTokens = data.tokens.filter(Boolean).length
  const penalties = injuryPenalties(data.injuries)
  const consentSummary = formatConsentSummary(
    data.consent.intimacy,
    intimacyOptions,
    intimacyEmptyLabel,
  )

  return (
    <div className="hidden print:block bg-white text-black p-4 space-y-5 font-sans text-sm">
      <header className="border-b-2 border-black pb-3 flex items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-neutral-600">
            Kids on Bikes · 2ª Edição · Ficha de Personagem
          </p>
          <h1 className="font-display text-3xl uppercase tracking-wide">
            {data.identity.name.trim() || 'Personagem sem nome'}
          </h1>
          <p className="text-xs text-neutral-800">
            <strong>Tropo:</strong> {data.identity.archetype || '—'} ·{' '}
            <strong>Idade:</strong> {data.identity.age ?? '—'}
            {data.identity.age_group ? ` (${AGE_GROUP_LABELS[data.identity.age_group]})` : ''}
          </p>
          <p className="text-xs text-neutral-800">
            <strong>Consentimento (Intimidade):</strong> {consentSummary}
          </p>
        </div>

        {portraitUrl && (
          <img
            src={portraitUrl}
            alt="Retrato"
            className="w-24 h-28 object-cover border border-black shrink-0"
          />
        )}
      </header>

      <section>
        <h2 className="font-display text-lg uppercase tracking-wide border-b border-neutral-400 pb-1 mb-2">
          Atributos &amp; TOKEN ({litTokens}/5)
        </h2>
        <div className="grid grid-cols-6 gap-2">
          {ATTRIBUTE_ORDER.map((id) => {
            const attr = data.attributes[id]
            const effective = attr.bonus - penalties[id]
            return (
              <div
                key={id}
                className="border border-neutral-400 rounded p-2 text-center flex flex-col items-center"
              >
                <span className="font-display text-sm uppercase">
                  {ATTRIBUTE_LABELS[id]}
                </span>
                <PolyhedralDie die={attr.die} monochrome className="w-14 h-14 my-1" />
                <span className="text-xs font-bold">
                  {attr.die ?? 'Sem dado'} ·{' '}
                  {effective !== 0 ? (effective > 0 ? `+${effective}` : effective) : '0'}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      {data.injuries.length > 0 && (
        <section className="space-y-1 border-t border-neutral-400 pt-3">
          <h2 className="font-display text-lg uppercase tracking-wide">
            Ferimentos ({data.injuries.length})
          </h2>
          <ul className="list-disc pl-5 text-xs space-y-0.5">
            {data.injuries.map((inj) => (
              <li key={inj.id}>
                <strong>{inj.name}</strong>
                {inj.stat !== null ? ` — −${inj.penalty} ${ATTRIBUTE_LABELS[inj.stat]}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-4">
        <section>
          <h2 className="font-display text-lg uppercase tracking-wide border-b border-neutral-400 pb-1 mb-2">
            Pontos Fortes ({data.strengths.length})
          </h2>
          {data.strengths.length === 0 ? (
            <p className="text-xs text-neutral-600">Nenhuma força registrada.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {data.strengths.map((s) => (
                <li key={s.id}>
                  <strong>{s.name || 'Sem título'}:</strong> {s.description || '—'}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h2 className="font-display text-lg uppercase tracking-wide border-b border-neutral-400 pb-1 mb-2">
            Bicicleta
          </h2>
          <p className="text-xs">
            <strong>Cor:</strong> {data.bike.color || '—'}
            {data.bike.color_effect && <span> — Efeito: {data.bike.color_effect}</span>}
          </p>
          <p className="text-xs mt-1">
            <strong>Melhoria:</strong> {data.bike.upgrade || '—'}
            {data.bike.upgrade_effect && <span> — Efeito: {data.bike.upgrade_effect}</span>}
          </p>
          {data.bike.description && (
            <p className="text-xs mt-1">
              <strong>Descrição:</strong> {data.bike.description}
            </p>
          )}
          <p className="text-xs mt-1">
            <strong>Estado:</strong>{' '}
            {data.bike.damaged
              ? `Danificada (${data.bike.damage_notes || 'sem detalhes'})`
              : 'Em boas condições'}
          </p>
        </section>
      </div>

      <section className="space-y-2 border-t border-neutral-400 pt-3">
        <h2 className="font-display text-lg uppercase tracking-wide">
          1. Detalhes &amp; Traços
        </h2>
        <div className="grid grid-cols-2 gap-3 text-xs">
          <p>
            <strong>Medos:</strong> {data.details.fears || '—'}
          </p>
          <p>
            <strong>Defeitos:</strong> {data.details.flaws || '—'}
          </p>
          <p>
            <strong>Talentos:</strong> {data.details.talents || '—'}
          </p>
          <p>
            <strong>Aparência:</strong> {data.details.description || '—'}
          </p>
        </div>
        {data.details.history && (
          <p className="text-xs">
            <strong>História:</strong> {data.details.history}
          </p>
        )}
        {data.details.questions.length > 0 && (
          <div className="space-y-1 text-xs">
            <strong>Perguntas do Tropo:</strong>
            {data.details.questions.map((q, i) => (
              <p key={q.id}>
                {i + 1}. <em>{q.question}</em> — {q.answer || '—'}
              </p>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-1 border-t border-neutral-400 pt-3">
        <h2 className="font-display text-lg uppercase tracking-wide">
          2. Mochila ({data.backpack.length})
        </h2>
        {data.backpack.length === 0 ? (
          <p className="text-xs text-neutral-600">Mochila vazia.</p>
        ) : (
          <ul className="list-disc pl-5 text-xs space-y-0.5">
            {data.backpack.map((item) => (
              <li key={item.id}>
                <strong>
                  {item.quantity}× {item.name}
                </strong>
                {item.notes ? ` — ${item.notes}` : ''}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-1 border-t border-neutral-400 pt-3">
        <h2 className="font-display text-lg uppercase tracking-wide">
          3. Relações ({data.relationships.length})
        </h2>
        {data.relationships.length === 0 ? (
          <p className="text-xs text-neutral-600">Nenhuma relação registrada.</p>
        ) : (
          <ul className="space-y-1 text-xs">
            {data.relationships.map((rel) => (
              <li key={rel.id}>
                <strong>{rel.name || 'Sem nome'}</strong>{' '}
                {(() => {
                  const glyph = rel.icon === 'skull' ? '☠︎' : '♥︎'
                  const n = Math.max(0, Math.min(5, rel.hearts ?? 0))
                  return (
                    <span
                      data-testid="print-hearts"
                      data-icon={rel.icon === 'skull' ? 'skull' : 'heart'}
                      aria-label={`${n} de 5 ${rel.icon === 'skull' ? 'caveiras' : 'corações'}`}
                      className="tracking-wider"
                    >
                      {glyph.repeat(n)}
                      <span className="text-neutral-400">{glyph.repeat(5 - n)}</span>
                    </span>
                  )
                })()}
                : {rel.description || '—'}
                {(rel.kind || rel.question || rel.answer) && (
                  <span data-testid="print-relationship-question" className="block mt-0.5 pl-3">
                    {rel.kind && <strong>{rel.kind === 'positive' ? 'Positivo' : rel.kind === 'negative' ? 'Negativo' : 'Desconhecido'}</strong>}
                    {rel.question && <> · {rel.question}</>}
                    {rel.answer && <span className="block italic">R: {rel.answer}</span>}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-1 border-t border-neutral-400 pt-3">
        <h2 className="font-display text-lg uppercase tracking-wide">
          4. Caderno de Anotações
        </h2>
        {data.notebook.pages.length > 0 ? (
          <div className="space-y-3">
            {data.notebook.pages.map((page, i) => (
              <article key={page.id} className="text-xs leading-relaxed">
                <h3 className="font-bold text-sm border-b border-neutral-300 pb-0.5 mb-1">
                  Página {i + 1}
                  {page.title.trim() ? ` — ${page.title.trim()}` : ''}
                </h3>
                {page.content ? (
                  renderTiptapNode(page.content as unknown as Record<string, unknown>, 0)
                ) : (
                  <p className="text-neutral-600">Página em branco.</p>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="text-xs text-neutral-600">Sem anotações.</p>
        )}
      </section>

      <section className="space-y-1 border-t border-neutral-400 pt-3 text-xs">
        <h2 className="font-display text-lg uppercase tracking-wide">
          Consentimento
        </h2>
        <p>
          <strong>Intimidade:</strong> {consentSummary}
        </p>
        {data.consent.notes.trim() && (
          <p>
            <strong>Observações:</strong> {data.consent.notes}
          </p>
        )}
      </section>
    </div>
  )
}
