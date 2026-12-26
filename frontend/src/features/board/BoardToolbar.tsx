import type { ComponentType, RefObject, SVGProps } from 'react'
import { Hand, ImagePlus, Loader2, Spline, Type } from 'lucide-react'

/** Bilhete escrito, no traço dos outros ícones: duas linhas e o canto de baixo dobrado. */
function NoteIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M5 3h14a2 2 0 0 1 2 2v10l-6 6H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <path d="M15 21v-4a2 2 0 0 1 2-2h4" />
      <path d="M7 9h10" />
      <path d="M7 13h6" />
    </svg>
  )
}

// Abaixo de 22rem os botões estreitam para os cinco caberem na tela.
const SHAPE =
  'min-h-[52px] min-w-[56px] max-[22rem]:min-w-[48px] min-[44rem]:min-w-[68px] flex flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-1.5 text-xs min-[44rem]:text-sm font-bold leading-none text-ink disabled:opacity-60 cursor-pointer focus-visible:outline-2 focus-visible:outline-grape'
const BUTTON = `${SHAPE} hover:bg-well`
/** Chaves "Mão" e "Conectar": chapadas como as outras; ligadas, ganham cor (regra `kob-board-switch`). */
const SWITCH = `${BUTTON} kob-board-switch`

interface BoardToolbarProps {
  /** Botão "Mão" ligado. */
  panning: boolean
  /** Modo de conectar ligado. */
  linking: boolean
  sending: boolean
  /** Campo de arquivo da foto: o atalho do teclado também o abre. */
  photoRef: RefObject<HTMLInputElement | null>
  onHand: () => void
  onNote: () => void
  onPhoto: (file: File) => void
  onText: () => void
  onLink: () => void
}

/** Barra da base do quadro: mover, adicionar e conectar. */
export function BoardToolbar({
  panning,
  linking,
  sending,
  photoRef,
  onHand,
  onNote,
  onPhoto,
  onText,
  onLink,
}: BoardToolbarProps) {
  const button = (
    label: string,
    testId: string,
    Icon: ComponentType<SVGProps<SVGSVGElement>>,
    onClick: () => void,
  ) => (
    <button type="button" data-testid={testId} onClick={onClick} className={BUTTON}>
      <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </button>
  )

  return (
    <div
      role="toolbar"
      aria-label="Adicionar ao quadro"
      data-testid="board-toolbar"
      className="flex items-stretch gap-0.5 rounded-xl border-[2.5px] border-line bg-paper p-1 text-ink shadow-[4px_4px_0_#11081F]"
    >
      <button
        type="button"
        data-testid="board-hand"
        aria-pressed={panning}
        onClick={onHand}
        data-switch="hand"
        className={SWITCH}
      >
        <Hand className="w-5 h-5 shrink-0" aria-hidden="true" />
        <span>Mão</span>
      </button>
      {button('Nota', 'board-add-note', NoteIcon, onNote)}
      <button
        type="button"
        data-testid="board-add-photo"
        disabled={sending}
        aria-busy={sending}
        onClick={() => photoRef.current?.click()}
        className={BUTTON}
      >
        {sending ? (
          <Loader2 className="w-5 h-5 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <ImagePlus className="w-5 h-5 shrink-0" aria-hidden="true" />
        )}
        <span>Foto</span>
      </button>
      <input
        ref={photoRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        data-testid="board-photo-input"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0]
          // Limpa para a mesma foto poder ser escolhida de novo.
          e.target.value = ''
          if (file) onPhoto(file)
        }}
      />
      {button('Texto', 'board-add-text', Type, onText)}
      <button
        type="button"
        data-testid="board-add-link"
        aria-pressed={linking}
        onClick={onLink}
        data-switch="link"
        className={SWITCH}
      >
        <Spline className="w-5 h-5 shrink-0 text-cherry" aria-hidden="true" />
        <span>Conectar</span>
      </button>
    </div>
  )
}
