import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, Eye, Loader2, Pencil, Star, UserRound } from 'lucide-react'
import { api, ApiError } from '../../lib/api'
import { ArcadeHeart, ArcadeSkull } from '../sheet/icons/ArcadeMeter'
import type { SheetOut } from '../../types/api'
import {
  AGE_GROUP_LABELS,
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  formatConsentSummary,
  injuryPenalties,
  type RelationshipKind,
} from '../../types/sheet'
import { AppNav } from '../../components/AppNav'
import { useAuth } from '../auth/AuthContext'
import { usePageTitle } from '../../lib/title'
import { PolyhedralDie } from '../sheet/dice/PolyhedralDie'
import { renderTiptapNode } from '../sheet/components/richText'
import type { CampaignOut } from '../../types/campaign'
import { SuburbanNightBackdrop } from '../sheet/icons/KobIcons'

const KIND_LABEL: Record<RelationshipKind, string> = {
  positive: 'Positivo',
  negative: 'Negativo',
  unknown: 'Desconhecido',
}

function formatBonus(n: number): string {
  if (n === 0) return '0'
  return n > 0 ? `+${n}` : `−${Math.abs(n)}`
}

/** Texto do jogador: sempre como texto do React, respeitando as quebras de linha. */
function Txt({ children, className = '' }: { children: string; className?: string }) {
  return (
    <p className={`whitespace-pre-wrap break-words [overflow-wrap:anywhere] ${className}`}>{children}</p>
  )
}

function Block({
  testId,
  title,
  count,
  children,
}: {
  testId: string
  title: string
  count?: number
  children: ReactNode
}) {
  return (
    <section
      data-testid={testId}
      data-count={count}
      className="kob-paper-sheet rounded-xl p-4 sm:p-5 text-[#17111F] min-w-0 kob-rise-in"
    >
      <h2 className="font-display text-2xl uppercase tracking-wide text-[#17111F] border-b-2 border-dashed border-[#C7B9A1] pb-1 mb-3">
        {title}
      </h2>
      {children}
    </section>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-wide text-[#5E4E70]">{label}</p>
      {value.trim() ? (
        <Txt className="text-[15px] text-[#17111F]">{value}</Txt>
      ) : (
        <p className="text-[15px] text-[#8F7FA3]">—</p>
      )}
    </div>
  )
}

export function CampaignSheetPage() {
  const { id: idParam, sheetId } = useParams<{ id: string; sheetId: string }>()
  const campaignId = Number(idParam)
  const validId = Number.isInteger(campaignId) && campaignId > 0 && !!sheetId

  const { clearSession } = useAuth()
  const navigate = useNavigate()

  const [sheet, setSheet] = useState<SheetOut | null>(null)
  const [campaign, setCampaign] = useState<CampaignOut | null>(null)
  usePageTitle(sheet?.data.identity.name || 'Ficha')
  const [loading, setLoading] = useState(validId)
  const [notFound, setNotFound] = useState(!validId)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (!validId || !sheetId) return
    let cancelled = false
    setLoading(true)
    setNotFound(false)
    setLoadError(null)
    setSheet(null)
    setCampaign(null)
    // A mesa vem à parte: só serve para listar os personagens sem relação e para saber se está arquivada.
    api.campaigns
      .get(campaignId)
      .then((c) => {
        if (!cancelled) setCampaign(c)
      })
      .catch(() => undefined)
    api.campaigns
      .getSheet(campaignId, sheetId)
      .then((out) => {
        if (!cancelled) setSheet(out)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        if (err instanceof ApiError && err.status === 401) {
          clearSession()
          navigate('/login', { replace: true })
          return
        }
        if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
          setNotFound(true)
          return
        }
        setLoadError(err instanceof ApiError ? err.message : 'Não foi possível carregar a ficha.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [campaignId, sheetId, validId, clearSession, navigate])

  const shell = (children: ReactNode) => (
    <div className="relative min-h-screen bg-[#120822] text-[#F3EADB] flex flex-col">
      <SuburbanNightBackdrop variant="list" />
      <AppNav active="campaigns" />
      <main className="relative z-10 flex-1 flex flex-col max-w-5xl w-full mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>
    </div>
  )

  if (notFound) {
    return shell(
      <div className="flex-1 flex items-center justify-center py-6">
        <div
          data-testid="sheet-read-not-found"
          className="relative kob-paper-sheet rounded-xl p-6 sm:p-10 text-center max-w-xl w-full kob-rise-in"
        >
          <h1 className="font-display text-3xl uppercase tracking-wide text-[#17111F]">
            Ficha não encontrada
          </h1>
          <p className="mt-2 text-[15px] text-[#4A3B5C] leading-relaxed">
            Ela não está mais nesta mesa ou você não pode abri-la.
          </p>
          <Link
            to={validId ? `/campaigns/${campaignId}` : '/campaigns'}
            className="mt-6 min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-xl uppercase tracking-wide text-[#17111F] shadow-[3px_3px_0_#17111F] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
          >
            {validId ? 'Voltar à mesa' : 'Voltar às mesas'}
          </Link>
        </div>
      </div>,
    )
  }

  if (loading || (!sheet && !loadError)) {
    return shell(
      <div className="py-16 flex items-center justify-center gap-3 text-[#C7AFE8]">
        <Loader2 className="w-6 h-6 animate-spin text-[#F2C230]" aria-hidden="true" />
        <span className="text-base font-medium">Carregando ficha...</span>
      </div>,
    )
  }

  if (!sheet) {
    return shell(
      <div
        role="alert"
        className="flex items-start gap-2.5 rounded-lg border-2 border-[#EF5B5B] bg-[#3B1528] px-4 py-3 text-[15px] font-medium text-[#FDECEB]"
      >
        <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-[#EF5B5B]" aria-hidden="true" />
        <span>{loadError ?? 'Não foi possível carregar a ficha.'}</span>
      </div>,
    )
  }

  const data = sheet.data
  const penalties = injuryPenalties(data.injuries)
  const lit = data.tokens.filter(Boolean).length
  const ageText = [
    data.identity.age !== null ? `${data.identity.age} anos` : null,
    data.identity.age_group ? AGE_GROUP_LABELS[data.identity.age_group] : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const strengths = data.strengths
  const injuries = data.injuries
  const bike = data.bike
  const details = data.details
  // Personagens da mesa que nenhuma relação aponta (os cartões "virtuais" da aba Relações do dono).
  const pointed = new Set(data.relationships.map((r) => r.target_sheet_id).filter(Boolean))
  const virtualRels = (campaign?.members ?? []).flatMap((m) =>
    m.sheet && m.sheet.id !== sheet.id && !pointed.has(m.sheet.id)
      ? [{ sheet: m.sheet, username: m.username }]
      : [],
  )
  const relCount = data.relationships.length + virtualRels.length

  return shell(
    <>
      <Link
        to={`/campaigns/${campaignId}`}
        data-testid="sheet-read-back"
        className="mb-4 min-h-[44px] self-start inline-flex items-center gap-2 text-[15px] font-semibold text-[#C7AFE8] hover:text-[#F3EADB] focus-visible:outline-2 focus-visible:outline-[#F2C230]"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Voltar à mesa
      </Link>

      <div data-testid="sheet-read-page" className="flex flex-col gap-5 min-w-0">
        <div
          data-testid="sheet-read-banner"
          role="status"
          className="flex items-center gap-2 rounded-lg border-2 border-[#C7B9A1] bg-[#26153F] px-4 py-2.5 text-[15px] font-semibold text-[#F3EADB]"
        >
          <Eye className="w-4 h-4 shrink-0 text-[#3FB5A8]" aria-hidden="true" />
          <span>Somente leitura</span>
          {campaign && !campaign.archived && (
            <Link
              to={`/campaigns/${campaignId}/sheets/${sheet.id}/edit`}
              data-testid="sheet-read-edit"
              className="ml-auto min-h-[40px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] font-display text-base uppercase tracking-wide text-[#17111F] shadow-[2px_2px_0_#17111F] focus-visible:outline-2 focus-visible:outline-[#E5348B]"
            >
              <Pencil className="w-4 h-4" aria-hidden="true" />
              Editar ficha
            </Link>
          )}
        </div>

        <header className="kob-paper-sheet rounded-xl p-4 sm:p-5 text-[#17111F] flex items-start gap-4 min-w-0 kob-rise-in">
          <div className="w-24 h-28 shrink-0 bg-[#FFFDF7] p-1.5 pb-4 border-2 border-[#17111F] shadow-[2px_2px_0_#17111F] -rotate-2 flex items-center justify-center overflow-hidden">
            {sheet.portrait_url ? (
              <img
                src={sheet.portrait_url}
                alt={`Retrato de ${data.identity.name || 'personagem'}`}
                className="w-full h-full object-cover bg-[#26153F]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#EAE0CE] text-[#6B3FA0]">
                <UserRound className="w-9 h-9" aria-hidden="true" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h1
              data-testid="sheet-read-name"
              className="font-display text-3xl sm:text-5xl uppercase tracking-wide text-[#17111F] leading-tight break-words"
            >
              {data.identity.name.trim() || 'Personagem sem nome'}
            </h1>
            <p data-testid="sheet-read-archetype" className="text-base font-bold text-[#B51766] break-words">
              {data.identity.archetype.trim() || 'Tropo livre'}
            </p>
            <p data-testid="sheet-read-age" className="mt-1 text-sm font-semibold text-[#4A3B5C] break-words">
              {ageText || 'Idade livre'}
              {data.identity.pronouns.trim() ? ` · ${data.identity.pronouns.trim()}` : ''}
            </p>
          </div>
        </header>

        <Block testId="sheet-read-attributes" title="Atributos">
          <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 list-none p-0 m-0">
            {ATTRIBUTE_ORDER.map((id) => {
              const attr = data.attributes[id]
              const bonus = (attr?.bonus ?? 0) - penalties[id]
              return (
                <li
                  key={id}
                  data-testid={`sheet-read-attr-${id}`}
                  data-die={attr?.die ?? ''}
                  data-bonus={bonus}
                  className="flex min-w-0 flex-col items-center rounded-md border-2 border-[#17111F]/80 bg-[#FFFDF7] px-1 py-2"
                >
                  <span className="w-full truncate text-center text-xs font-bold uppercase tracking-wide text-[#5E4E70]">
                    {ATTRIBUTE_LABELS[id]}
                  </span>
                  <PolyhedralDie die={attr?.die ?? null} className="w-14 h-14" />
                  <span
                    className={`text-base font-bold leading-none ${bonus < 0 ? 'text-[#B8282E]' : 'text-[#17111F]'}`}
                  >
                    {formatBonus(bonus)}
                  </span>
                </li>
              )
            })}
          </ul>
        </Block>

        <Block testId="sheet-read-tokens" title="Tokens" count={lit}>
          <div className="flex items-center gap-3">
            <span className="flex gap-1.5" aria-label={`${lit} de ${data.tokens.length} tokens acesos`}>
              {data.tokens.map((on, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className={`inline-block h-5 w-5 rounded-full border-2 border-[#17111F] ${on ? 'bg-[#F2C230]' : 'bg-transparent'}`}
                />
              ))}
            </span>
            <span className="text-sm font-semibold text-[#4A3B5C]">
              {lit} de {data.tokens.length}
            </span>
          </div>
        </Block>

        <Block testId="sheet-read-strengths" title="Pontos fortes">
          {strengths.length === 0 ? (
            <p className="text-[15px] text-[#4A3B5C]">Nenhum ponto forte registrado.</p>
          ) : (
            <ul className="m-0 list-none p-0 space-y-2">
              {strengths.map((s) => (
                <li key={s.id} className="min-w-0">
                  <p className="font-bold text-[#17111F] break-words">
                    {s.name.trim() || 'Sem título'}
                    {s.age_group && (
                      <span
                        data-testid="sheet-read-strength-age"
                        className="ml-2 h-6 align-middle inline-flex items-center gap-1 rounded-md border-2 border-dashed border-[#3A8F86] bg-[#E3F3EF] px-2 text-xs font-bold leading-none text-[#0F4D46] whitespace-nowrap"
                      >
                        <svg viewBox="0 0 16 16" className="w-3 h-3 shrink-0" aria-hidden="true">
                          <rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor" />
                          <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
                        </svg>
                        {AGE_GROUP_LABELS[s.age_group]}
                      </span>
                    )}
                  </p>
                  {s.description.trim() && (
                    <Txt className="text-[15px] text-[#322640]">{s.description}</Txt>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block testId="sheet-read-injuries" title="Desvantagens">
          {injuries.length === 0 ? (
            <p className="text-[15px] text-[#4A3B5C]">Nenhuma desvantagem.</p>
          ) : (
            <ul className="m-0 list-none p-0 space-y-1">
              {injuries.map((inj) => (
                <li key={inj.id} className="text-[15px] break-words">
                  <span className="font-bold">{inj.name.trim() || 'Desvantagem'}</span>
                  {inj.stat ? (
                    <span className="font-bold text-[#B8282E]">
                      {' '}
                      −{inj.penalty} em {ATTRIBUTE_LABELS[inj.stat]}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block testId="sheet-read-bike" title="Bicicleta">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Cor" value={bike.color} />
            <Field label="Efeito da cor" value={bike.color_effect} />
            <Field label="Melhoria" value={bike.upgrade} />
            <Field label="Efeito da melhoria" value={bike.upgrade_effect} />
          </div>
          <div className="mt-3">
            <Field label="Descrição" value={bike.description} />
          </div>
          <p
            data-testid="sheet-read-bike-state"
            data-damaged={bike.damaged ? 'true' : 'false'}
            className={`mt-3 inline-flex rounded-full border-2 border-[#17111F] px-2.5 py-0.5 text-sm font-bold text-[#17111F] ${
              bike.damaged ? 'bg-[#EF5B5B]' : 'bg-[#3FB5A8]'
            }`}
          >
            {bike.damaged ? 'Danificada' : 'Em boas condições'}
          </p>
          {bike.damaged && bike.damage_notes.trim() && (
            <div className="mt-2">
              <Field label="Dano" value={bike.damage_notes} />
            </div>
          )}
        </Block>

        <Block testId="sheet-read-details" title="Detalhes">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Medos" value={details.fears} />
            <Field label="Defeitos" value={details.flaws} />
            <Field label="Talentos" value={details.talents} />
            <Field label="Descrição" value={details.description} />
          </div>
          <div className="mt-3">
            <Field label="História" value={details.history} />
          </div>
          {details.questions.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-bold uppercase tracking-wide text-[#5E4E70]">
                Perguntas do tropo
              </p>
              <ul className="m-0 list-none p-0 space-y-2 mt-1">
                {details.questions.map((q) => (
                  <li key={q.id} className="min-w-0">
                    <Txt className="text-[15px] italic text-[#322640]">{q.question}</Txt>
                    <Txt className="text-[15px] text-[#17111F]">{q.answer.trim() || '—'}</Txt>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Block>

        <Block testId="sheet-read-backpack" title={`Mochila (${data.backpack.length})`}>
          <p data-testid="sheet-read-money" className="mb-1.5 text-[15px] font-bold">
            $ {(data.money ?? 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </p>
          {data.backpack.length === 0 ? (
            <p className="text-[15px] text-[#4A3B5C]">Mochila vazia.</p>
          ) : (
            <ul className="m-0 list-none p-0 space-y-1.5">
              {data.backpack.map((item) => (
                <li key={item.id} className="text-[15px] min-w-0">
                  <span className="font-bold break-words">
                    {item.quantity}× {item.name.trim() || 'Item sem nome'}
                  </span>
                  {item.favorite && (
                    <Star
                      data-testid="sheet-read-backpack-favorite"
                      className="ml-1 inline h-4 w-4 fill-[#F2C230] align-[-2px]"
                      aria-label="Favorito"
                    />
                  )}
                  {item.notes.trim() && (
                    <Txt className="text-sm text-[#4A3B5C]">{item.notes}</Txt>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block testId="sheet-read-relationships" title={`Relações (${relCount})`}>
          {relCount === 0 ? (
            <p className="text-[15px] text-[#4A3B5C]">Nenhuma relação registrada.</p>
          ) : (
            <ul className="m-0 list-none p-0 space-y-3">
              {data.relationships.map((rel) => {
                const n = Math.max(0, Math.min(5, rel.hearts ?? 0))
                const skull = rel.icon === 'skull'
                return (
                  <li
                    key={rel.id}
                    data-testid="sheet-read-relationship"
                    data-virtual="false"
                    className="rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] p-3 min-w-0"
                  >
                    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                      <p className="font-display text-xl tracking-wide text-[#17111F] break-words min-w-0">
                        {rel.name.trim() || 'Sem nome'}
                      </p>
                      {rel.tag && (
                        <span
                          data-testid="sheet-read-relationship-tag"
                          className="inline-flex rounded-full border-2 border-[#17111F] bg-[#F2C230] px-2.5 text-xs font-bold text-[#17111F]"
                        >
                          {rel.tag}
                        </span>
                      )}
                      <span
                        data-icon={rel.icon === 'skull' ? 'skull' : 'heart'}
                        data-hearts={n}
                        aria-label={`${n} de 5 ${rel.icon === 'skull' ? 'caveiras' : 'corações'}`}
                        className="inline-flex items-center gap-0.5 self-center"
                      >
                        {/* Os mesmos ícones da tela de edição (o caractere de caveira ficava ilegível nesse tamanho). */}
                        {[1, 2, 3, 4, 5].map((slot) => (
                          <span key={slot} className="block h-[18px] w-[18px]">
                            {skull ? <ArcadeSkull filled={slot <= n} /> : <ArcadeHeart filled={slot <= n} />}
                          </span>
                        ))}
                      </span>
                      {rel.kind && (
                        <span className="text-xs font-bold uppercase tracking-wide text-[#5E4E70]">
                          {KIND_LABEL[rel.kind]}
                        </span>
                      )}
                    </div>
                    {rel.description.trim() && (
                      <Txt className="mt-1 text-[15px] text-[#322640]">{rel.description}</Txt>
                    )}
                    {rel.question.trim() && (
                      <Txt className="mt-2 text-[15px] font-semibold text-[#17111F]">{rel.question}</Txt>
                    )}
                    {rel.answer.trim() && (
                      <Txt className="text-[15px] italic text-[#322640]">{rel.answer}</Txt>
                    )}
                  </li>
                )
              })}
              {virtualRels.map(({ sheet: other, username }) => (
                <li
                  key={`virtual-${other.id}`}
                  data-testid="sheet-read-relationship"
                  data-virtual="true"
                  data-target-id={other.id}
                  className="rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] p-3 min-w-0"
                >
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <p className="font-display text-xl tracking-wide text-[#17111F] break-words min-w-0">
                      {other.name.trim() || 'Personagem sem nome'}
                    </p>
                    <span
                      data-icon="heart"
                      data-hearts={0}
                      aria-label="0 de 5 corações"
                      className="inline-flex items-center gap-0.5 self-center"
                    >
                      {[1, 2, 3, 4, 5].map((slot) => (
                        <span key={slot} className="block h-[18px] w-[18px]">
                          <ArcadeHeart filled={false} />
                        </span>
                      ))}
                    </span>
                    <span className="text-xs font-bold text-[#5E4E70]">{username}</span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Block>

        <Block testId="sheet-read-notebook" title="Caderno" count={data.notebook.pages.length}>
          {data.notebook.pages.length === 0 ? (
            <p className="text-[15px] text-[#4A3B5C]">Caderno vazio.</p>
          ) : (
            <div className="space-y-4">
              {data.notebook.pages.map((page, i) => (
                <article key={page.id} className="min-w-0 text-[15px] leading-relaxed text-[#17111F]">
                  <h3 className="font-bold border-b border-[#C7B9A1] pb-0.5 mb-1 break-words">
                    Página {i + 1}
                    {page.title.trim() ? ` — ${page.title.trim()}` : ''}
                  </h3>
                  {page.content ? (
                    renderTiptapNode(page.content as unknown as Record<string, unknown>, 0)
                  ) : (
                    <p className="text-[#4A3B5C]">Página em branco.</p>
                  )}
                </article>
              ))}
            </div>
          )}
        </Block>

        <Block testId="sheet-read-consent" title="Consentimento">
          <p className="text-[15px] font-semibold text-[#17111F] break-words">
            {formatConsentSummary(data.consent.intimacy)}
          </p>
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-[#5E4E70]">Linhas</p>
              {data.consent.lines.length === 0 ? (
                <p className="text-[15px] text-[#8F7FA3]">—</p>
              ) : (
                <ul className="m-0 list-disc pl-5 text-[15px]">
                  {data.consent.lines.map((line, i) => (
                    <li key={i} className="break-words [overflow-wrap:anywhere]">
                      {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-[#5E4E70]">Véus</p>
              {data.consent.veils.length === 0 ? (
                <p className="text-[15px] text-[#8F7FA3]">—</p>
              ) : (
                <ul className="m-0 list-disc pl-5 text-[15px]">
                  {data.consent.veils.map((veil, i) => (
                    <li key={i} className="break-words [overflow-wrap:anywhere]">
                      {veil}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="mt-3">
            <Field label="Observações" value={data.consent.notes} />
          </div>
        </Block>
      </div>
    </>,
  )
}
