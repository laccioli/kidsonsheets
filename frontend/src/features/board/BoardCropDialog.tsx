import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import type { BoardCrop } from '../../types/board'
import { MenuDialog } from '../sheet/components/MenuDialog'
import {
  centerCrop,
  moveCrop,
  resizeCrop,
  roundCrop,
  shownCrop,
  wholeCrop,
  type CropEdge,
} from './boardCrop'
import { ARROWS } from './boardKeys'

/** Quinas por último: ficam por cima dos lados quando o retângulo é pequeno. */
const EDGES: CropEdge[] = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se']
/** Passo das setas, em fração da imagem; o segundo é com `Shift`. */
const STEP = 0.01
const STEP_FAR = 0.05

const BUTTON =
  'min-h-[44px] min-[70rem]:min-h-[36px] inline-flex items-center justify-center rounded-lg border-2 border-line px-3 text-sm font-bold cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#E5348B]'
const PLAIN = 'bg-sheet hover:bg-card text-ink'
const MAIN = 'bg-[#F2C230] hover:bg-[#F7CF52] text-[#17111F]'

interface Grab {
  pointer: number
  /** Alça puxada; `null` = o retângulo todo. */
  edge: CropEdge | null
  x: number
  y: number
  crop: BoardCrop
}

function place({ x, y, w, h }: BoardCrop): CSSProperties {
  return { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }
}

interface BoardCropDialogProps {
  url: string
  /** Recorte atual; `null` = a foto ainda não foi recortada. */
  crop: BoardCrop | null
  onClose: () => void
  onCrop: (crop: BoardCrop) => void
}

/** Escolhe o que aparece da foto: a imagem inteira com um retângulo por cima. O arquivo não muda. */
export function BoardCropDialog({ url, crop, onClose, onCrop }: BoardCropDialogProps) {
  /** Imagem carregada (largura / altura) e o retângulo como está na tela. */
  const [view, setView] = useState<{ natural: number; crop: BoardCrop } | null>(null)
  const [failed, setFailed] = useState(false)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const areaRef = useRef<HTMLDivElement | null>(null)
  const grab = useRef<Grab | null>(null)

  const ready = view !== null
  useEffect(() => {
    if (ready) areaRef.current?.focus({ preventScroll: true })
  }, [ready])

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!view || grab.current || !(e.target instanceof HTMLElement)) return
    if (e.pointerType === 'mouse' && e.button !== 0) return
    // Na própria alça, para o cursor dela valer durante o arrasto.
    e.target.setPointerCapture(e.pointerId)
    grab.current = {
      pointer: e.pointerId,
      edge: (e.target.dataset.edge as CropEdge | undefined) ?? null,
      x: e.clientX,
      y: e.clientY,
      crop: view.crop,
    }
  }

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const held = grab.current
    const stage = stageRef.current?.getBoundingClientRect()
    if (!view || held?.pointer !== e.pointerId || !stage?.width || !stage.height) return
    // Sempre a partir de onde o arrasto começou: passar da borda e voltar não desloca nada.
    const dx = (e.clientX - held.x) / stage.width
    const dy = (e.clientY - held.y) / stage.height
    setView({
      ...view,
      crop: held.edge ? resizeCrop(held.crop, held.edge, dx, dy, view.natural) : moveCrop(held.crop, dx, dy),
    })
  }

  const onEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (grab.current?.pointer === e.pointerId) grab.current = null
  }

  const onArrow = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const arrow = ARROWS[e.key]
    if (!view || !arrow || grab.current) return
    e.preventDefault()
    const step = e.shiftKey ? STEP_FAR : STEP
    setView({ ...view, crop: moveCrop(view.crop, arrow[0] * step, arrow[1] * step) })
  }

  return (
    // Só `Esc` e `Tab` são do diálogo na janela; as outras teclas não chegam ao quadro, que usa a de espaço.
    <div
      onKeyDown={(e) => {
        if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation()
      }}
    >
      <MenuDialog
        kicker="Foto do quadro"
        title="Recortar"
        testId="board-crop-dialog"
        widthClass="max-w-xl"
        onClose={onClose}
        footer={
          failed ? (
            <div className="flex justify-end">
              <button type="button" onClick={onClose} className={`${BUTTON} ${PLAIN}`}>
                Fechar
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                data-testid="board-crop-whole"
                disabled={!view}
                onClick={() => view && setView({ ...view, crop: wholeCrop(view.natural) })}
                className={`${BUTTON} ${PLAIN} mr-auto`}
              >
                Foto inteira
              </button>
              <button type="button" data-testid="board-crop-cancel" onClick={onClose} className={`${BUTTON} ${PLAIN}`}>
                Cancelar
              </button>
              <button
                type="button"
                data-testid="board-crop-save"
                disabled={!view}
                onClick={() => view && onCrop(roundCrop(view.crop))}
                className={`${BUTTON} ${MAIN}`}
              >
                Recortar
              </button>
            </div>
          )
        }
      >
        <div className="p-6">
          {failed ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border-2 border-[#B8282E] bg-blush px-3.5 py-3 text-[15px] font-semibold text-cherry-ink"
            >
              <AlertCircle className="w-5 h-5 mt-0.5 shrink-0 text-cherry" aria-hidden="true" />
              <span>Não foi possível carregar a foto.</span>
            </div>
          ) : (
            <div
              ref={stageRef}
              className="kob-board-crop"
              data-testid="board-crop-stage"
              // A maior largura em que a altura ainda cabe entre o título e os botões.
              style={
                view
                  ? {
                      aspectRatio: view.natural,
                      width: `min(100%, max(8rem, 94dvh - 15rem) * ${view.natural})`,
                    }
                  : { height: '12rem' }
              }
            >
              <img
                src={url}
                alt=""
                draggable={false}
                className={view ? '' : 'opacity-0'}
                onLoad={(e) => {
                  const { naturalWidth, naturalHeight } = e.currentTarget
                  if (!naturalWidth || !naturalHeight) {
                    setFailed(true)
                    return
                  }
                  const natural = naturalWidth / naturalHeight
                  setView({ natural, crop: crop ? shownCrop(crop, natural) : centerCrop(natural) })
                }}
                onError={() => setFailed(true)}
              />
              {view ? (
                <>
                  <div className="kob-board-crop-shade" aria-hidden="true">
                    <span style={place(view.crop)} />
                  </div>
                  <div
                    ref={areaRef}
                    role="group"
                    tabIndex={0}
                    aria-label="Área do recorte. Use as setas para mover."
                    data-testid="board-crop-area"
                    className="kob-board-crop-area"
                    style={place(view.crop)}
                    onPointerDown={onDown}
                    onPointerMove={onMove}
                    onPointerUp={onEnd}
                    onPointerCancel={onEnd}
                    onLostPointerCapture={onEnd}
                    onKeyDown={onArrow}
                  >
                    {EDGES.map((edge) => (
                      <span key={edge} data-edge={edge} />
                    ))}
                  </div>
                </>
              ) : (
                <div role="status" className="absolute inset-0 flex items-center justify-center gap-2 text-muted">
                  <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  <span className="text-sm font-medium">Carregando foto...</span>
                </div>
              )}
            </div>
          )}
        </div>
      </MenuDialog>
    </div>
  )
}
