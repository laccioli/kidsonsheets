import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { Info, X } from 'lucide-react'
import { COMMAND_KEY } from './boardKeys'

function Key({ children }: { children: string }) {
  return <kbd className="kob-board-key">{children}</kbd>
}

/** O "+" e as palavras do mouse: texto apagado, para só as teclas parecerem teclas. */
function Word({ children }: { children: string }) {
  return <span className="text-xs font-medium text-muted">{children}</span>
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="kob-board-key-row">
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="m-0">{children}</dd>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="m-0 border-b-2 border-line pb-1.5 text-xs font-bold uppercase leading-none tracking-wider text-muted">
        {title}
      </h3>
      <dl className="m-0">{children}</dl>
    </section>
  )
}

interface BoardShortcutsProps {
  open: boolean
  /** Quadro só de leitura mostra apenas o que funciona nele. */
  canEdit: boolean
  onOpen: (open: boolean) => void
}

/** Botão "i" da barra do topo e a lista de atalhos. Só aparece em computador. */
export function BoardShortcuts({ open, canEdit, onOpen }: BoardShortcutsProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)

  const close = useCallback(() => {
    // O foco só volta ao botão se estava aqui dentro: durante a escrita ele é do campo.
    if (ref.current?.contains(document.activeElement)) buttonRef.current?.focus()
    onOpen(false)
  }, [onOpen])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!(e.target instanceof Node && ref.current?.contains(e.target))) onOpen(false)
    }
    // Na captura: o `Esc` fecha a lista antes de chegar à escrita e à seleção.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      e.preventDefault()
      close()
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey, true)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [open, onOpen, close])

  return (
    // Sem tirar o foco do campo: dá para consultar no meio da escrita.
    <div ref={ref} className="kob-board-shortcuts shrink-0" onMouseDown={(e) => e.preventDefault()}>
      <button
        ref={buttonRef}
        type="button"
        data-testid="board-shortcuts"
        aria-label="Atalhos do teclado"
        title="Atalhos do teclado"
        aria-expanded={open}
        onClick={() => onOpen(!open)}
        className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-line text-ink shadow-[2px_2px_0_#11081F] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-grape ${open ? 'bg-[#F2C230] hover:bg-[#F7CF52]' : 'bg-paper hover:bg-well'}`}
      >
        <Info className="w-5 h-5 shrink-0" aria-hidden="true" />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Atalhos do teclado"
          data-testid="board-shortcuts-panel"
          className="kob-board-keys kob-pop-in origin-top-right rounded-xl border-[2.5px] border-line bg-paper text-ink shadow-[2px_2px_0_#11081F]"
        >
          <div className="flex items-center justify-between border-b-[2.5px] border-line py-1.5 pl-5 pr-2">
            <h2 className="m-0 font-display text-2xl uppercase leading-none tracking-wide">Atalhos</h2>
            <button
              type="button"
              aria-label="Fechar"
              title="Fechar"
              onClick={close}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink hover:bg-well cursor-pointer focus-visible:outline-2 focus-visible:outline-grape"
            >
              <X className="w-5 h-5 shrink-0" aria-hidden="true" />
            </button>
          </div>
          {/* `1fr` com o painel na largura do conteúdo: as duas colunas ficam iguais à mais larga */}
          <div
            className={`grid gap-x-8 gap-y-5 px-5 pt-4 pb-3 ${canEdit ? 'min-[50rem]:grid-cols-[1fr_1fr]' : 'min-w-[18rem]'}`}
          >
            {canEdit && (
              <div className="flex flex-col gap-5">
                <Group title="Criar">
                  <Row label="Nota"><Key>N</Key></Row>
                  <Row label="Texto"><Key>T</Key></Row>
                  <Row label="Foto"><Key>F</Key></Row>
                  <Row label="Conectar"><Key>C</Key></Row>
                  <Row label="Colar imagem ou texto"><Key>{COMMAND_KEY}</Key><Word>+</Word><Key>V</Key></Row>
                </Group>
                <Group title="Peça selecionada">
                  <Row label="Escrever"><Key>Enter</Key></Row>
                  <Row label="Negrito, itálico, sublinhado">
                    <Key>{COMMAND_KEY}</Key><Word>+</Word><Key>B</Key><Key>I</Key><Key>U</Key>
                  </Row>
                  <Row label="Mover"><Key>←</Key><Key>↑</Key><Key>↓</Key><Key>→</Key></Row>
                  <Row label="Mover mais longe"><Key>Shift</Key><Word>+</Word><Word>setas</Word></Row>
                  <Row label="Excluir"><Key>Delete</Key></Row>
                </Group>
              </div>
            )}
            <div className="flex flex-col gap-5">
              {canEdit && (
                <Group title="Seleção">
                  <Row label="Selecionar tudo"><Key>{COMMAND_KEY}</Key><Word>+</Word><Key>A</Key></Row>
                  <Row label="Somar ou tirar da seleção"><Key>Shift</Key><Word>+</Word><Word>clique</Word></Row>
                  <Row label="Duplicar"><Key>{COMMAND_KEY}</Key><Word>+</Word><Key>D</Key></Row>
                  <Row label="Cancelar ou sair"><Key>Esc</Key></Row>
                </Group>
              )}
              <Group title="Quadro">
                {canEdit && (
                  <>
                    <Row label="Mão"><Key>H</Key></Row>
                    <Row label="Ponteiro"><Key>V</Key></Row>
                  </>
                )}
                <Row label="Mover o quadro"><Key>Espaço</Key><Word>+</Word><Word>arrastar</Word></Row>
                <Row label="Zoom"><Key>+</Key><Key>-</Key></Row>
                <Row label="Enquadrar tudo"><Key>0</Key></Row>
                <Row label="Esta lista"><Key>?</Key></Row>
              </Group>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
