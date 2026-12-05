import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { AutoTextarea } from '../../../components/AutoTextarea'
import type { PresetArchetype, PresetBikeOption, PresetQuestion } from '../../../types/presets'
import type { Bike, Details, Question } from '../../../types/sheet'
import { BikeCard } from './BikeCard'
import { QuestionMenu } from './QuestionMenu'

interface DetailsTabProps {
  details: Details
  bike: Bike
  bikeColors: PresetBikeOption[]
  bikeUpgrades: PresetBikeOption[]
  draftSections: string[]
  presetsLoaded: boolean
  questionPresets: PresetQuestion[]
  archetypes: PresetArchetype[]
  /** Nome do tropo da ficha (identity.archetype): suas perguntas vêm primeiro no menu. */
  archetypeName: string
  onUpdateBike: (patch: Partial<Bike>) => void
  onChange: (patch: Partial<Details>) => void
  onAddQuestion: (q: Question) => void
  onUpdateQuestion: (id: string, patch: Partial<Omit<Question, 'id'>>) => void
  onRemoveQuestion: (id: string) => void
}

export function DetailsTab({
  details,
  bike,
  bikeColors,
  bikeUpgrades,
  draftSections,
  presetsLoaded,
  questionPresets,
  archetypes,
  archetypeName,
  onUpdateBike,
  onChange,
  onAddQuestion,
  onUpdateQuestion,
  onRemoveQuestion,
}: DetailsTabProps) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="space-y-3">
      {/* Bicicleta no topo da aba Detalhes */}
      <BikeCard
        bike={bike}
        colors={bikeColors}
        upgrades={bikeUpgrades}
        draftSections={draftSections}
        presetsLoaded={presetsLoaded}
        onChange={onUpdateBike}
      />

      {/* Cinco blocos empilhados de uma linha com rolagem interna compacta */}
      <DetailBlock
        id="fears"
        title="Medos"
        note="efeito mecânico"
        noteTestId="fears-note"
        color="#E5348B"
        maxLength={1000}
        value={details.fears}
        onValueChange={(v) => onChange({ fears: v })}
        placeholder="Do que seu personagem tem pavor?"
      />
      <DetailBlock
        id="flaws"
        title="Defeitos"
        color="#6B3FA0"
        maxLength={1000}
        value={details.flaws}
        onValueChange={(v) => onChange({ flaws: v })}
        placeholder="Os defeitos do seu personagem, segredos ou impulsos..."
      />
      <DetailBlock
        id="talents"
        title="Talentos & Manias"
        color="#3FB5A8"
        maxLength={1000}
        value={details.talents}
        onValueChange={(v) => onChange({ talents: v })}
        placeholder="Truques de skate, consertar rádios, imitar vozes..."
      />
      <DetailBlock
        id="description"
        title="Aparência & Jeito"
        color="#F28C28"
        maxLength={4000}
        value={details.description}
        onValueChange={(v) => onChange({ description: v })}
        placeholder="Jaqueta jeans, tênis surrado, apelido na escola..."
      />
      <DetailBlock
        id="history"
        title="História na Cidade"
        color="#3A7BD5"
        maxLength={8000}
        value={details.history}
        onValueChange={(v) => onChange({ history: v })}
        placeholder="Família, vizinhança e o que aconteceu no último verão..."
      />

      {/* Perguntas do Tropo como cartões de leitura editáveis no lugar */}
      <div className="pt-3 border-t-2 border-dashed border-[#C7B9A1]">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 mb-2.5 pl-3">
          <h3 className="font-display text-lg uppercase tracking-wide text-[#17111F]">
            Perguntas do Tropo ({details.questions.length}/12)
          </h3>
          <button
            type="button"
            data-testid="question-add"
            disabled={details.questions.length >= 12}
            aria-haspopup="dialog"
            onClick={() => setMenuOpen(true)}
            className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1 rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] disabled:opacity-50 text-sm font-bold whitespace-nowrap shrink-0 text-[#17111F] cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Nova pergunta</span>
          </button>
        </div>

        {details.questions.length === 0 ? (
          <p className="text-[15px] text-[#5E4E70] italic">
            Aplique um tropo ou crie perguntas para amarrar seu personagem ao grupo.
          </p>
        ) : (
          <div className="space-y-2.5">
            {details.questions.map((q, index) => (
              <div
                key={q.id}
                className="kob-slide-in rounded-lg border-2 border-[#17111F]/20 bg-[#FAF5EC] p-3 space-y-1"
              >
                <div className="flex items-start gap-2">
                  <span className="font-brush text-lg text-[#E5348B] leading-none mt-1 shrink-0">
                    #{index + 1}
                  </span>
                  <AutoTextarea
                    singleLine
                    maxLength={200}
                    aria-label={`Pergunta ${index + 1}`}
                    value={q.question}
                    onValueChange={(v) => onUpdateQuestion(q.id, { question: v })}
                    placeholder={`Escreva a pergunta ${index + 1}...`}
                    className="kob-ink-field flex-1 min-w-0 px-1.5 py-0.5 text-[15px] font-bold leading-snug text-[#17111F]"
                  />
                  <button
                    type="button"
                    aria-label={`Remover pergunta ${index + 1}`}
                    onClick={() => onRemoveQuestion(q.id)}
                    className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded text-[#B8282E] hover:bg-[#FDECEB] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
                <AutoTextarea
                  minRows={1}
                  maxLength={1000}
                  aria-label={`Resposta da pergunta ${index + 1}`}
                  value={q.answer}
                  onValueChange={(v) => onUpdateQuestion(q.id, { answer: v })}
                  placeholder="Clique para escrever sua resposta..."
                  className="kob-ink-field w-full px-1.5 py-1 text-[15px] text-[#322640]"
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {menuOpen && (
        <QuestionMenu
          questions={questionPresets}
          archetypes={archetypes}
          archetypeName={archetypeName}
          ownedTexts={details.questions.map((q) => q.question)}
          onClose={() => setMenuOpen(false)}
          onPick={(preset) => {
            onAddQuestion({
              id: crypto.randomUUID(),
              question: preset?.text ?? '',
              answer: '',
            })
            setMenuOpen(false)
          }}
        />
      )}
    </div>
  )
}

interface DetailBlockProps {
  id: string
  title: string
  color: string
  note?: string
  noteTestId?: string
  maxLength: number
  value: string
  onValueChange: (v: string) => void
  placeholder: string
}

/** Cartão de Detalhes: faixa colorida à esquerda, cabeçalho fixo de 1 linha e campo de 1 linha com rolagem interna compacta. */
function DetailBlock({
  id,
  title,
  color,
  note,
  noteTestId,
  maxLength,
  value,
  onValueChange,
  placeholder,
}: DetailBlockProps) {
  return (
    <div
      data-testid={`details-block-${id}`}
      style={{ borderLeftColor: color }}
      className="rounded-lg bg-[#FAF5EC]/80 border-l-4 pl-3 pr-2.5 py-2 min-w-0"
    >
      <div className="h-6 flex items-baseline gap-2 min-w-0 overflow-hidden mb-0.5">
        <label
          htmlFor={`details-${id}`}
          className="block font-display text-lg uppercase tracking-wide leading-none text-[#17111F] whitespace-nowrap shrink-0"
        >
          {title}
        </label>
        {note && (
          <span
            data-testid={noteTestId}
            title={note}
            className="min-w-0 truncate font-brush text-[19px] font-normal leading-none text-[#E5348B]"
          >
            {note}
          </span>
        )}
      </div>
      <textarea
        id={`details-${id}`}
        rows={1}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        placeholder={placeholder}
        className="kob-ink-field kob-scroll-compact block w-full h-[34px] resize-none overflow-y-auto px-1.5 py-1 text-[15px] leading-[22px]"
      />
    </div>
  )
}
