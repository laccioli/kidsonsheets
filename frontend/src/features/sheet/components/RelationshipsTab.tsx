import { useState, type ReactNode } from 'react'
import { Link2, Link2Off, Plus, Trash2, UserRound } from 'lucide-react'
import { AutoTextarea } from '../../../components/AutoTextarea'
import { nameKey } from '../../../lib/text'
import type { PresetRelationshipQuestion } from '../../../types/presets'
import type { Relationship, RelationshipIcon, RelationshipKind } from '../../../types/sheet'
import { PolyhedralDie } from '../dice/PolyhedralDie'
import { ArcadeHeart, ArcadeSkull } from '../icons/ArcadeMeter'
import { TabRelationshipsIcon } from '../icons/KobIcons'
import { nextFill } from '../sheetReducer'
import { MenuDialog } from './MenuDialog'
import { RelationshipPickDialog } from './RelationshipPickDialog'
import type { CampaignSheetOption } from '../../../types/campaign'

interface RelationshipsTabProps {
  relationships: Relationship[]
  questionPresets: PresetRelationshipQuestion[]
  onAdd: (rel: Relationship) => void
  onUpdate: (id: string, patch: Partial<Omit<Relationship, 'id'>>) => void
  onRemove: (id: string) => void
  /** Personagens da mesa (sem a própria ficha). Vazio ou ausente: sem escolha de personagem. */
  campaignSheets?: CampaignSheetOption[]
}

const KIND_LABEL: Record<RelationshipKind, string> = {
  positive: 'Positivo',
  negative: 'Negativo',
  unknown: 'Desconhecido',
}
const KIND_PLURAL: Record<RelationshipKind, string> = {
  positive: 'positivas',
  negative: 'negativas',
  unknown: 'desconhecidas',
}
const KIND_ORDER: RelationshipKind[] = ['positive', 'negative', 'unknown']
const DRAFT_NOTE = 'Rascunho: confira com o livro'

/** Sorteia uma pergunta do tipo que nenhuma outra relação usa; se todas estão em uso, qualquer uma. */
export function drawQuestion(
  presets: PresetRelationshipQuestion[],
  kind: RelationshipKind,
  usedByOthers: Set<string>,
  current: string,
  random: () => number = Math.random,
): PresetRelationshipQuestion | null {
  const ofKind = presets.filter((p) => p.kind === kind)
  if (ofKind.length === 0) return null
  const free = ofKind.filter((p) => !usedByOthers.has(nameKey(p.text)))
  let pool = free.length > 0 ? free : ofKind
  const others = pool.filter((p) => nameKey(p.text) !== nameKey(current))
  if (others.length > 0) pool = others
  return pool[Math.floor(random() * pool.length) % pool.length]
}

export function RelationshipsTab({
  relationships,
  questionPresets,
  onAdd,
  onUpdate,
  onRemove,
  campaignSheets,
}: RelationshipsTabProps) {
  // Personagens da mesa que nenhuma relação aponta: aparecem como cartões "da mesa" (em memória).
  const linkedIds = new Set(relationships.map((r) => r.target_sheet_id).filter((v): v is string => !!v))
  const pendingSheets = (campaignSheets ?? [])
    .filter((s) => !linkedIds.has(s.id))
    .slice(0, Math.max(0, 30 - relationships.length))
  const savedIds = new Set(relationships.map((r) => r.id))
  // Id estável por personagem pendente (o mesmo com que a relação é gravada na primeira edição, para o
  // cartão não remontar). Um id que virou relação gravada é descartado: se o vínculo for desfeito, o
  // personagem volta a ficar pendente com id novo.
  const [pendingIds, setPendingIds] = useState<Record<string, string>>({})
  const stale = pendingSheets.filter((s) => !pendingIds[s.id] || savedIds.has(pendingIds[s.id]))
  if (stale.length > 0) {
    const fresh: Record<string, string> = {}
    for (const s of stale) fresh[s.id] = crypto.randomUUID()
    setPendingIds((prev) => ({ ...prev, ...fresh }))
  }
  const pendingCards = stale.length > 0 ? [] : pendingSheets

  return (
    <div className="space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[15px] text-[#4A3B5C] font-medium">
          Amigos de bicicleta, irmãos, vizinhos ou rivais ({relationships.length}/30).
        </p>
        <button
          type="button"
          data-testid="relationship-add"
          disabled={relationships.length >= 30}
          onClick={() =>
            onAdd({
              id: crypto.randomUUID(),
              target_sheet_id: null,
              name: '',
              description: '',
              hearts: 0,
              icon: 'heart',
              kind: null,
              question: '',
              answer: '',
            })
          }
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border-2 border-[#17111F] bg-[#3FB5A8] hover:bg-[#2F9E91] disabled:opacity-50 font-display text-base uppercase tracking-wide text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Nova relação</span>
        </button>
      </div>

      {relationships.length === 0 && pendingCards.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-[#B8A990] bg-[#FAF5EC]/70 p-6 text-center">
          <TabRelationshipsIcon className="w-10 h-10 mx-auto mb-2" />
          <p className="text-[15px] font-medium text-[#5E4E70]">
            Nenhuma relação ainda. Quem pedala ao seu lado quando as luzes piscam?
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {/* Um array só: a key (id da relação) só é preservada dentro do mesmo array, e é ela que
              impede o cartão da mesa de remontar (e perder o foco) quando a primeira edição o grava. */}
          {[
            ...relationships.map((rel) => ({ rel, virtual: false })),
            ...pendingCards.map((s) => ({
              rel: {
                id: pendingIds[s.id],
                target_sheet_id: s.id,
                name: s.name.trim().slice(0, 80),
                description: '',
                hearts: 0,
                icon: 'heart',
                kind: null,
                question: '',
                answer: '',
              } as Relationship,
              virtual: true,
            })),
          ].map(({ rel, virtual }, idx) => (
            <RelationshipCard
              key={rel.id}
              rel={rel}
              idx={idx}
              presets={questionPresets}
              usedByOthers={
                new Set(relationships.filter((r) => r.id !== rel.id && r.question).map((r) => nameKey(r.question)))
              }
              // Cartão da mesa: a primeira edição grava a relação completa (mesmo id); nada é despachado ao montar.
              onUpdate={virtual ? (_id, patch) => onAdd({ ...rel, ...patch }) : onUpdate}
              onRemove={onRemove}
              campaignSheets={campaignSheets}
              virtual={virtual}
            />
          ))}
        </div>
      )}
    </div>
  )
}


function RelationshipCard({
  rel,
  idx,
  presets,
  usedByOthers,
  onUpdate,
  onRemove,
  campaignSheets,
  virtual,
}: {
  virtual: boolean
  rel: Relationship
  idx: number
  presets: PresetRelationshipQuestion[]
  usedByOthers: Set<string>
  onUpdate: (id: string, patch: Partial<Omit<Relationship, 'id'>>) => void
  onRemove: (id: string) => void
  campaignSheets?: CampaignSheetOption[]
}) {
  const [tab, setTab] = useState<'about' | 'question'>('about')
  const [pickOpen, setPickOpen] = useState(false)
  const canPick = !!campaignSheets && campaignSheets.length > 0
  const linked = rel.target_sheet_id
    ? (campaignSheets ?? []).find((s) => s.id === rel.target_sheet_id) ?? null
    : null
  const [listOpen, setListOpen] = useState(false)
  const [pending, setPending] = useState<PresetRelationshipQuestion | null>(null)
  const [qKey, setQKey] = useState(0)
  const current = presets.find((p) => nameKey(p.text) === nameKey(rel.question))
  const kindIsDraft = !!rel.kind && presets.some((p) => p.kind === rel.kind && p.draft)

  const setKind = (kind: RelationshipKind) => {
    if (rel.kind === kind) return
    // A pergunta é do tipo antigo: sai com ele (a resposta fica).
    onUpdate(rel.id, current && current.kind !== kind ? { kind, question: '' } : { kind })
  }
  const swap = (p: PresetRelationshipQuestion) => {
    setQKey((n) => n + 1)
    onUpdate(rel.id, { question: p.text.slice(0, 300) })
    setPending(null)
  }
  // Com pergunta e resposta escritas, trocar pede confirmação curta (a resposta fica).
  const request = (p: PresetRelationshipQuestion) => {
    if (rel.question && rel.answer.trim()) setPending(p)
    else swap(p)
  }
  const roll = () => {
    if (!rel.kind) return
    const p = drawQuestion(presets, rel.kind, usedByOthers, rel.question)
    if (p) request(p)
  }

  const tabBtn = (id: 'about' | 'question', label: string, testId: string, extra?: ReactNode) => (
    <button
      type="button"
      role="tab"
      id={`rel-${rel.id}-${id}`}
      data-testid={testId}
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={`h-[30px] inline-flex items-center gap-1.5 px-3 rounded-t-md border-2 border-b-0 text-sm font-bold cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
        tab === id
          ? 'bg-[#FFFDF7] border-[#17111F] text-[#17111F]'
          : 'bg-[#EAE0CE] border-[#17111F]/30 text-[#5E4E70] hover:text-[#17111F]'
      }`}
    >
      {label}
      {extra}
    </button>
  )

  return (
    <div
      data-testid="relationship-card"
      data-virtual={virtual ? 'true' : 'false'}
      className="kob-slide-in rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] p-3 shadow-[2px_2px_0_#17111F] space-y-1"
    >
      <div className="flex flex-wrap lg:flex-nowrap items-center gap-x-2 gap-y-0.5">
        <input
          type="text"
          maxLength={80}
          aria-label={`Nome da relação ${idx + 1}`}
          value={rel.name}
          onChange={(e) => onUpdate(rel.id, { name: e.target.value })}
          placeholder="Nome do colega ou morador..."
          className="order-1 kob-ink-field flex-1 min-w-0 px-1.5 py-0.5 font-display text-xl tracking-wide text-[#17111F]"
        />
        <Hearts value={rel.hearts ?? 0} icon={rel.icon ?? 'heart'} onChange={(slot) => onUpdate(rel.id, { hearts: nextFill(rel.hearts ?? 0, slot) })} />
        {!virtual && (
          <button
            type="button"
            aria-label={`Remover relação ${rel.name || idx + 1}`}
            onClick={() => onRemove(rel.id)}
            className="order-2 lg:order-3 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded text-[#B8282E] hover:bg-[#FDECEB] cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {(canPick || linked) && (
        <div className="flex flex-wrap items-center gap-2 pb-1">
          {linked && (
            <span
              data-testid="relationship-linked"
              data-target-id={linked.id}
              title={`Ficha de ${linked.owner_username}`}
              className="inline-flex min-w-0 items-center gap-2 rounded-full border-2 border-[#17111F] bg-[#FFFDF7] py-0.5 pl-0.5 pr-3 text-sm font-bold text-[#17111F]"
            >
              <span className="h-7 w-7 shrink-0 overflow-hidden rounded-full border border-[#17111F] bg-[#EAE0CE] flex items-center justify-center text-[#6B3FA0]">
                {linked.portrait_url ? (
                  <img src={linked.portrait_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <UserRound className="h-4 w-4" aria-hidden="true" />
                )}
              </span>
              {/* Nome de usuário do dono: o nome do personagem já está no campo do cartão. */}
              <span className="truncate">{linked.owner_username}</span>
            </span>
          )}
          {virtual && (
            <p data-testid="relationship-virtual-hint" className="text-xs font-semibold text-[#5E4E70]">
              Da sua mesa. Preencha para guardar na ficha.
            </p>
          )}
          {canPick && !virtual && (
            <button
              type="button"
              data-testid="relationship-pick"
              aria-haspopup="dialog"
              onClick={() => setPickOpen(true)}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] text-sm font-bold text-[#17111F] cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B]"
            >
              <Link2 className="w-4 h-4 text-[#3FB5A8]" aria-hidden="true" />
              <span>Escolher da mesa</span>
            </button>
          )}
          {linked && !virtual && (
            <button
              type="button"
              data-testid="relationship-unlink"
              // Apaga também o nome: o personagem volta como cartão da mesa e, com o nome mantido, apareceria duas vezes.
              onClick={() => onUpdate(rel.id, { target_sheet_id: null, name: '' })}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 rounded-lg border-2 border-[#17111F]/50 bg-transparent hover:bg-[#EAE0CE] text-sm font-bold text-[#4A3B5C] cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B]"
            >
              <Link2Off className="w-4 h-4" aria-hidden="true" />
              <span>Desfazer vínculo</span>
            </button>
          )}
        </div>
      )}

      <div role="tablist" aria-label={`Relação ${idx + 1}`} className="flex items-end gap-1 pt-1 border-b-2 border-[#17111F]/25">
        {tabBtn('about', 'Laço', 'relationship-tab-about')}
        {tabBtn(
          'question',
          'Pergunta',
          'relationship-tab-question',
          <>
            <PolyhedralDie die="d6" className="w-5 h-5" />
            {rel.question && (
              <span
                data-testid="relationship-question-dot"
                aria-label="Tem pergunta"
                className="h-2 w-2 rounded-full bg-[#E5348B] border border-[#17111F]"
              />
            )}
          </>,
        )}
        <div role="group" aria-label="Ícone do medidor" className="ml-auto mb-1 inline-flex gap-1">
          {(['heart', 'skull'] as RelationshipIcon[]).map((ic) => {
            const on = (rel.icon ?? 'heart') === ic
            return (
              <button
                key={ic}
                type="button"
                data-testid={`relationship-icon-${ic}`}
                aria-pressed={on}
                aria-label={ic === 'heart' ? 'Medidor com corações' : 'Medidor com caveiras'}
                title={ic === 'heart' ? 'Corações' : 'Caveiras'}
                onClick={() => onUpdate(rel.id, { icon: ic })}
                className={`h-[28px] w-[30px] inline-flex items-center justify-center rounded-md border-2 p-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                  on
                    ? 'bg-[#FFFDF7] border-[#17111F] shadow-[2px_2px_0_#17111F] ring-2 ring-[#F2C230]'
                    : 'bg-[#FFFDF7]/60 border-[#17111F]/55 hover:bg-[#FFFDF7] hover:border-[#17111F]'
                }`}
              >
                <span className="block h-5 w-5">{ic === 'heart' ? <ArcadeHeart filled={on} /> : <ArcadeSkull filled={on} />}</span>
              </button>
            )
          })}
        </div>
      </div>

      {tab === 'about' ? (
        <AutoTextarea
          minRows={2}
          maxLength={1000}
          aria-label={`Descrição da relação ${idx + 1}`}
          value={rel.description}
          onValueChange={(v) => onUpdate(rel.id, { description: v })}
          placeholder="Como se conheceram, segredos em comum ou rixas..."
          className="kob-ink-field w-full px-1.5 py-1 text-[15px] text-[#322640] leading-snug"
        />
      ) : (
        <div role="tabpanel" className="space-y-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Tipo da relação" className="flex flex-wrap gap-1.5">
              {KIND_ORDER.map((k) => (
                <button
                  key={k}
                  type="button"
                  data-testid={`relationship-kind-${k}`}
                  aria-pressed={rel.kind === k}
                  onClick={() => setKind(k)}
                  className={`min-h-[36px] px-3 rounded-full border-2 text-sm font-bold cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                    rel.kind === k
                      ? k === 'positive'
                        ? 'bg-[#3FB5A8] border-[#17111F] text-[#17111F]'
                        : k === 'negative'
                          ? 'bg-[#E5348B] border-[#17111F] text-[#17111F]'
                          : 'bg-[#A77BD9] border-[#17111F] text-[#17111F]'
                      : 'bg-[#FFFDF7] border-[#17111F]/40 text-[#4A3B5C] hover:border-[#17111F]'
                  }`}
                >
                  {KIND_LABEL[k]}
                </button>
              ))}
            </div>
            <button
              type="button"
              data-testid="relationship-question-roll"
              disabled={!rel.kind}
              onClick={roll}
              title={rel.kind ? 'Sortear uma pergunta do livro' : 'Escolha o tipo primeiro'}
              className="min-h-[36px] inline-flex items-center gap-1.5 pl-2 pr-3 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-45 disabled:cursor-not-allowed text-sm font-bold text-[#17111F] shadow-[2px_2px_0_#17111F] cursor-pointer"
            >
              <PolyhedralDie die="d6" className="w-6 h-6" />
              <span>Sortear</span>
            </button>
            <button
              type="button"
              data-testid="relationship-question-list"
              disabled={!rel.kind}
              aria-haspopup="dialog"
              onClick={() => setListOpen(true)}
              className="min-h-[36px] px-3 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] disabled:opacity-45 disabled:cursor-not-allowed text-sm font-bold text-[#17111F] cursor-pointer"
            >
              Escolher da lista
            </button>
          </div>

          {kindIsDraft && (
            <p data-testid="relationship-question-draft" className="text-xs font-semibold text-[#7A4B06]">
              {DRAFT_NOTE}
            </p>
          )}

          {pending && (
            <div
              role="alert"
              data-testid="relationship-question-confirm"
              className="rounded-lg border-2 border-[#9E5B04] bg-[#FFF3D6] px-3 py-2 text-[14px] leading-snug text-[#4A3B5C]"
            >
              <p>Trocar a pergunta? A sua resposta fica.</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="relationship-question-confirm-yes"
                  onClick={() => swap(pending)}
                  className="min-h-[34px] px-3 rounded-md border-2 border-[#17111F] bg-[#F2C230] text-sm font-bold text-[#17111F] cursor-pointer"
                >
                  Trocar
                </button>
                <button
                  type="button"
                  data-testid="relationship-question-confirm-no"
                  onClick={() => setPending(null)}
                  className="min-h-[34px] px-3 rounded-md border-2 border-[#17111F] bg-[#FFFDF7] text-sm font-bold text-[#17111F] cursor-pointer"
                >
                  Manter
                </button>
              </div>
            </div>
          )}

          {rel.question ? (
            <p
              key={qKey}
              data-testid="relationship-question"
              data-number={current?.number ?? ''}
              className="kob-q-in text-[15px] font-semibold leading-snug text-[#17111F]"
            >
              {current && <span className="font-brush text-lg text-[#E5348B] mr-1.5">nº {current.number}</span>}
              {rel.question}
            </p>
          ) : (
            <p className="text-[14px] italic text-[#5E4E70]">
              {rel.kind ? 'Sorteie uma pergunta ou escolha da lista.' : 'Escolha o tipo para sortear uma pergunta.'}
            </p>
          )}

          <AutoTextarea
            minRows={2}
            maxLength={1000}
            data-testid="relationship-answer"
            aria-label={`Resposta da relação ${idx + 1}`}
            value={rel.answer}
            onValueChange={(v) => onUpdate(rel.id, { answer: v })}
            placeholder="Escreva a resposta..."
            className="kob-ink-field w-full px-1.5 py-1 text-[15px] text-[#322640] leading-snug"
          />
        </div>
      )}

      {pickOpen && campaignSheets && (
        <RelationshipPickDialog
          options={campaignSheets}
          currentTargetId={rel.target_sheet_id}
          onClose={() => setPickOpen(false)}
          onPick={(s) => {
            setPickOpen(false)
            onUpdate(rel.id, { target_sheet_id: s.id, name: s.name.trim().slice(0, 80) })
          }}
        />
      )}

      {listOpen && rel.kind && (
        <MenuDialog
          kicker={`Perguntas ${KIND_PLURAL[rel.kind]}`}
          title="Escolher pergunta"
          testId="relationship-question-menu"
          widthClass="max-w-2xl"
          onClose={() => setListOpen(false)}
        >
          {kindIsDraft && (
            <p data-testid="relationship-question-draft-list" className="px-4 pt-3 text-xs font-semibold text-[#7A4B06]">
              {DRAFT_NOTE}
            </p>
          )}
          <ul className="p-4 space-y-2">
            {presets
              .filter((p) => p.kind === rel.kind)
              .map((p) => {
                const used = usedByOthers.has(nameKey(p.text))
                const mine = nameKey(p.text) === nameKey(rel.question)
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      data-testid={`relationship-question-option-${p.id}`}
                      data-used={used ? 'true' : 'false'}
                      onClick={() => {
                        setListOpen(false)
                        if (!mine) request(p)
                      }}
                      className={`w-full text-left flex items-start gap-2.5 rounded-lg border-2 px-3 py-2 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B] ${
                        used
                          ? 'bg-[#EAE0CE]/80 border-[#9E8C72] hover:border-[#17111F]'
                          : 'bg-[#FAF5EC] border-[#17111F] shadow-[2px_2px_0_#17111F] hover:bg-[#FFFDF7]'
                      }`}
                    >
                      <span className="font-brush text-lg leading-none mt-1 shrink-0 text-[#E5348B]">nº {p.number}</span>
                      <span
                        className={`flex-1 min-w-0 text-[15px] font-semibold leading-snug ${
                          used ? 'line-through text-[#6E5D80]' : 'text-[#17111F]'
                        }`}
                      >
                        {p.text}
                      </span>
                      {(used || mine) && (
                        <span className="text-xs font-bold text-[#4A3B5C] border border-[#9E8C72] rounded-full px-2 py-0.5 shrink-0">
                          {mine ? 'Esta relação' : 'Em uso'}
                        </span>
                      )}
                    </button>
                  </li>
                )
              })}
          </ul>
        </MenuDialog>
      )}
    </div>
  )
}

/** Cinco corações em sequência: clicar no n enche do 1 ao n; clicar no n com exatamente n cheios deixa n - 1. */
function Hearts({ value, icon, onChange }: { value: number; icon: RelationshipIcon; onChange: (slot: number) => void }) {
  const [pop, setPop] = useState<{ n: number; from: number; to: number } | null>(null)
  const click = (slot: number) => {
    const to = nextFill(value, slot)
    setPop((p) => ({ n: (p?.n ?? 0) + 1, from: Math.min(value, to), to: Math.max(value, to) }))
    onChange(slot)
  }
  return (
    <div data-testid="relationship-hearts" data-hearts={value} role="group" data-icon={icon} aria-label={`${icon === 'skull' ? 'Ódio' : 'Afeto'}: ${value} de 5 ${icon === 'skull' ? 'caveiras' : 'corações'}`} className="order-3 max-lg:basis-full lg:order-2 flex items-center shrink-0">
      {[1, 2, 3, 4, 5].map((slot) => {
        const filled = slot <= value
        const popping = pop !== null && slot > pop.from && slot <= pop.to
        return (
          <button
            key={popping ? `${slot}-${pop.n}` : slot}
            type="button"
            data-testid={`relationship-heart-${slot}`}
            aria-pressed={filled}
            aria-label={`${slot} de 5 ${icon === 'skull' ? 'caveiras' : 'corações'}`}
            onClick={() => click(slot)}
            className="h-8 w-8 max-lg:h-11 max-lg:w-10 inline-flex items-center justify-center rounded-md p-0 bg-transparent border-0 cursor-pointer focus-visible:outline-3 focus-visible:outline-[#E5348B]"
          >
            <span className={`block h-7 w-7 ${popping ? 'kob-heart-pop' : ''}`}>
              {icon === 'skull' ? <ArcadeSkull filled={filled} /> : <ArcadeHeart filled={filled} />}
            </span>
          </button>
        )
      })}
    </div>
  )
}
