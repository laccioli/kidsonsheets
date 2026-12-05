import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { AutoTextarea } from '../../../components/AutoTextarea'
import type { PresetArchetype, PresetQuestion } from '../../../types/presets'
import type { Details, Question } from '../../../types/sheet'
import { QuestionMenu } from './QuestionMenu'

interface DetailsTabProps {
  details: Details
  questionPresets: PresetQuestion[]
  archetypes: PresetArchetype[]
  /** Nome do tropo da ficha (identity.archetype): suas perguntas vêm primeiro no menu. */
  archetypeName: string
  onChange: (patch: Partial<Details>) => void
  onAddQuestion: (q: Question) => void
  onUpdateQuestion: (id: string, patch: Partial<Omit<Question, 'id'>>) => void
  onRemoveQuestion: (id: string) => void
}

export function DetailsTab({
  details,
  questionPresets,
  archetypes,
  archetypeName,
  onChange,
  onAddQuestion,
  onUpdateQuestion,
  onRemoveQuestion,
}: DetailsTabProps) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="space-y-4">
      {/* Medos e Defeitos lado a lado como colunas de anuário */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-lg bg-[#FAF5EC]/80 border-l-4 border-[#E5348B] pl-3 pr-2.5 py-2">
          <label
            htmlFor="details-fears"
            className="block font-display text-lg uppercase tracking-wide text-[#17111F]"
          >
            Medos
          </label>
          <AutoTextarea
            id="details-fears"
            minRows={2}
            maxLength={1000}
            value={details.fears}
            onValueChange={(v) => onChange({ fears: v })}
            placeholder="Do que seu personagem tem pavor?"
            className="kob-ink-field w-full px-1.5 py-1 text-[15px] leading-relaxed"
          />
        </div>

        <div className="rounded-lg bg-[#FAF5EC]/80 border-l-4 border-[#6B3FA0] pl-3 pr-2.5 py-2">
          <label
            htmlFor="details-flaws"
            className="block font-display text-lg uppercase tracking-wide text-[#17111F]"
          >
            Defeitos
          </label>
          <AutoTextarea
            id="details-flaws"
            minRows={2}
            maxLength={1000}
            value={details.flaws}
            onValueChange={(v) => onChange({ flaws: v })}
            placeholder="Os defeitos do seu personagem, segredos ou impulsos..."
            className="kob-ink-field w-full px-1.5 py-1 text-[15px] leading-relaxed"
          />
        </div>
      </div>

      {/* Talentos */}
      <div className="rounded-lg bg-[#FAF5EC]/80 border-l-4 border-[#3FB5A8] pl-3 pr-2.5 py-2">
        <label
          htmlFor="details-talents"
          className="block font-display text-lg uppercase tracking-wide text-[#17111F]"
        >
          Talentos &amp; Manias
        </label>
        <AutoTextarea
          id="details-talents"
          minRows={1}
          maxLength={1000}
          value={details.talents}
          onValueChange={(v) => onChange({ talents: v })}
          placeholder="Truques de skate, consertar rádios, imitar vozes..."
          className="kob-ink-field w-full px-1.5 py-1 text-[15px] leading-relaxed"
        />
      </div>

      {/* Aparência e História */}
      <div className="space-y-3 pt-1">
        <div>
          <label
            htmlFor="details-description"
            className="block font-display text-lg uppercase tracking-wide text-[#17111F]"
          >
            Aparência &amp; Jeito
          </label>
          <AutoTextarea
            id="details-description"
            minRows={2}
            maxLength={4000}
            value={details.description}
            onValueChange={(v) => onChange({ description: v })}
            placeholder="Jaqueta jeans, tênis surrado, apelido na escola..."
            className="kob-ink-field w-full px-1.5 py-1 text-[15px] leading-relaxed"
          />
        </div>

        <div>
          <label
            htmlFor="details-history"
            className="block font-display text-lg uppercase tracking-wide text-[#17111F]"
          >
            História na Cidade
          </label>
          <AutoTextarea
            id="details-history"
            minRows={2}
            maxLength={8000}
            value={details.history}
            onValueChange={(v) => onChange({ history: v })}
            placeholder="Família, vizinhança e o que aconteceu no último verão..."
            className="kob-ink-field w-full px-1.5 py-1 text-[15px] leading-relaxed"
          />
        </div>
      </div>

      {/* Perguntas do Tropo como cartões de leitura editáveis no lugar */}
      <div className="pt-3 border-t-2 border-dashed border-[#C7B9A1]">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 mb-2.5">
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
