import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import { MenuDialog } from '../../sheet/components/MenuDialog'

interface SafetyDialogProps {
  text: string
  canEdit: boolean
  busy: boolean
  error: string | null
  /** Grava o texto; devolve true se deu certo. */
  onSave: (text: string) => Promise<boolean>
  onClose: () => void
}

const BTN_LIGHT =
  'min-h-[44px] grow basis-[8rem] px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] hover:bg-[#EAE0CE] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer'
const BTN_GOLD =
  'min-h-[44px] grow basis-[8rem] inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg border-2 border-[#17111F] bg-[#F2C230] hover:bg-[#F7CF52] disabled:opacity-60 text-[15px] font-bold text-[#17111F] cursor-pointer'

/**
 * Linhas e véus da mesa. O rascunho vive só neste componente: a atualização de 30 s da
 * página (que já pausa com diálogo aberto) não toca no que o mestre digita.
 */
export function SafetyDialog({ text, canEdit, busy, error, onSave, onClose }: SafetyDialogProps) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')

  const startEdit = () => {
    setDraft(text)
    setEditing(true)
  }

  const save = async () => {
    const ok = await onSave(draft)
    if (ok) setEditing(false)
  }

  return (
    <MenuDialog
      kicker="Combinado da mesa"
      title="Linhas e véus"
      testId="campaign-safety-dialog"
      widthClass="max-w-lg"
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        editing ? (
          <div className="flex flex-wrap justify-end gap-2.5">
            <button
              type="button"
              data-testid="campaign-safety-cancel"
              disabled={busy}
              onClick={() => setEditing(false)}
              className={BTN_LIGHT}
            >
              Cancelar
            </button>
            <button
              type="button"
              data-testid="campaign-safety-save"
              disabled={busy}
              onClick={() => void save()}
              className={BTN_GOLD}
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>{busy ? 'Salvando...' : 'Salvar'}</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap justify-end gap-2.5">
            <button type="button" disabled={busy} onClick={onClose} className={BTN_LIGHT}>
              Fechar
            </button>
            {canEdit && (
              <button
                type="button"
                data-testid="campaign-safety-edit"
                disabled={busy}
                onClick={startEdit}
                className={BTN_GOLD}
              >
                Editar
              </button>
            )}
          </div>
        )
      }
    >
      <div className="p-4 flex flex-col gap-4">
        {editing ? (
          <div>
            <label htmlFor="campaign-safety-input" className="block text-sm font-bold text-[#4A3B5C] mb-1">
              Linhas e véus da mesa (até 4000 caracteres)
            </label>
            <textarea
              id="campaign-safety-input"
              data-testid="campaign-safety-input"
              data-autofocus
              rows={10}
              maxLength={4000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full resize-y rounded-lg border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-2 text-[15px] text-[#17111F] focus-visible:outline-2 focus-visible:outline-[#6B3FA0]"
            />
          </div>
        ) : text.trim() ? (
          <p
            data-testid="campaign-safety-text"
            className="m-0 text-[15px] leading-relaxed text-[#17111F] whitespace-pre-wrap break-words"
          >
            {text}
          </p>
        ) : (
          <p data-testid="campaign-safety-empty" className="m-0 text-[15px] text-[#4A3B5C]">
            O mestre ainda não escreveu as linhas e véus desta mesa.
          </p>
        )}
        <p data-testid="campaign-safety-note" className="m-0 text-sm font-semibold text-[#5E4E70]">
          Combinado da mesa, visível para todos. As linhas e véus de cada ficha continuam privados.
        </p>
        {error && (
          <p data-testid="campaign-safety-error" role="alert" className="m-0 text-sm font-semibold text-[#B8282E]">
            {error}
          </p>
        )}
      </div>
    </MenuDialog>
  )
}
