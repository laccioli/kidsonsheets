import { memo, useDeferredValue, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import type { PresetIntimacyOption } from '../../../types/presets'
import {
  AGE_GROUP_LABELS,
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  DEFAULT_INTIMACY_EMPTY_LABEL,
  DEFAULT_INTIMACY_OPTIONS,
  formatConsentSummary,
  injuryPenalties,
  type NotebookPage,
  type SheetData,
} from '../../../types/sheet'
import { PolyhedralDie } from '../dice/PolyhedralDie'
import { ArcadeHeart, ArcadeSkull } from '../icons/ArcadeMeter'
import { renderTiptapNode } from './richText'

interface PrintSheetViewProps {
  data: SheetData
  portraitUrl: string | null
  intimacyOptions?: PresetIntimacyOption[]
  intimacyEmptyLabel?: string
}

/**
 * Visão de impressão, sempre montada (Ctrl+P e o botão dependem dela). Escondida na tela, ela acompanha a
 * ficha com prioridade baixa, sem segurar a digitação; ao abrir a impressão, é posta em dia na hora.
 */
export function PrintSheetView({ data, ...rest }: PrintSheetViewProps) {
  const deferred = useDeferredValue(data)
  const [printing, setPrinting] = useState(false)

  useEffect(() => {
    // O navegador monta a página impressa logo depois deste evento: o texto atual tem de estar no DOM antes.
    const onBefore = () => flushSync(() => setPrinting(true))
    const onAfter = () => setPrinting(false)
    window.addEventListener('beforeprint', onBefore)
    window.addEventListener('afterprint', onAfter)
    return () => {
      window.removeEventListener('beforeprint', onBefore)
      window.removeEventListener('afterprint', onAfter)
    }
  }, [])

  return <PrintSheetContent data={printing ? data : deferred} {...rest} />
}

const PrintSheetContent = memo(function PrintSheetContent({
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
            Desvantagens ({data.injuries.length})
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
            Pontos Fortes ({data.strengths.filter((s) => !s.age_group).length}/2)
          </h2>
          {data.strengths.length === 0 ? (
            <p className="text-xs text-neutral-600">Nenhuma força registrada.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {data.strengths.map((s) => (
                <li key={s.id}>
                  <strong>
                    {s.name || 'Sem título'}
                    {s.age_group ? ` (${AGE_GROUP_LABELS[s.age_group]})` : ''}:
                  </strong>{' '}
                  {s.description || '—'}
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
        <p data-testid="print-money" className="text-xs mb-1">
          <strong>Dinheiro:</strong> $ {(data.money ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </p>
        {data.backpack.length === 0 ? (
          <p className="text-xs text-neutral-600">Mochila vazia.</p>
        ) : (
          <ul className="list-disc pl-5 text-xs space-y-0.5">
            {data.backpack.map((item) => (
              <li key={item.id}>
                <strong>
                  {item.quantity}× {item.name}
                </strong>
                {item.favorite ? ' ★' : ''}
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
                {rel.tag && <span data-testid="print-relationship-tag">({rel.tag}) </span>}
                {(() => {
                  const skull = rel.icon === 'skull'
                  const n = Math.max(0, Math.min(5, rel.hearts ?? 0))
                  return (
                    <span
                      data-testid="print-hearts"
                      data-icon={skull ? 'skull' : 'heart'}
                      data-hearts={n}
                      aria-label={`${n} de 5 ${skull ? 'caveiras' : 'corações'}`}
                      className="inline-flex items-center gap-px align-middle"
                    >
                      {/* Ícones desenhados, como na tela (o caractere de caveira saía ilegível no PDF). */}
                      {[1, 2, 3, 4, 5].map((slot) => (
                        <span key={slot} className="block h-[14px] w-[14px]">
                          {skull ? <ArcadeSkull filled={slot <= n} /> : <ArcadeHeart filled={slot <= n} />}
                        </span>
                      ))}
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
              <PrintNotebookPage key={page.id} page={page} number={i + 1} />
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
})

/** Página do caderno: só é refeita quando ela mesma muda (as outras mantêm a identidade no estado da ficha). */
const PrintNotebookPage = memo(function PrintNotebookPage({ page, number }: { page: NotebookPage; number: number }) {
  return (
    <article className="text-xs leading-relaxed">
      <h3 className="font-bold text-sm border-b border-neutral-300 pb-0.5 mb-1">
        Página {number}
        {page.title.trim() ? ` — ${page.title.trim()}` : ''}
      </h3>
      {page.content ? (
        renderTiptapNode(page.content as unknown as Record<string, unknown>, 0)
      ) : (
        <p className="text-neutral-600">Página em branco.</p>
      )}
    </article>
  )
})
