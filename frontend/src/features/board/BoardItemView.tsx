import { memo, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { BoardField } from './BoardField'
import { BoardHolders } from './BoardHolders'
import { frameRatio, shownCrop } from './boardCrop'
import type { BoardMotion } from './boardMotion'
import { hasText, KIND_LABEL, NOTE_COLORS } from './boardKinds'
import type { BoardWriter, WritingStart } from './boardWriting'
import type { BoardLive } from './useBoardLive'
import type { BoardPiece } from './useBoardSync'

const TITLE_MAX = 120
const BODY_MAX = 600
/** Papel em escrita fica por cima dos outros, para o texto não sumir embaixo de ninguém. */
const WRITING_Z = 2_147_483_647

/** Letra da nota: bilhete curto escrito grande, texto longo em letra miúda. */
function noteSize(text: string): string {
  if (text.length <= 28) return 'kob-board-ink-lg'
  if (text.length <= 110) return 'kob-board-ink-md'
  return 'kob-board-ink-sm'
}

/** Letra escolhida, posta em cada texto da peça. No padrão não sai atributo nenhum. */
function lettering({ font, bold, italic, underline }: BoardPiece) {
  return {
    'data-font': font || undefined,
    'data-bold': bold || undefined,
    'data-italic': italic || undefined,
    'data-underline': underline || undefined,
  }
}

interface PaperProps {
  piece: BoardPiece
  /** Onde a escrita começou; `null` com o papel parado. */
  writing: WritingStart | null
  writer: BoardWriter
}

/** Texto de uma linha (até 120): parado, ou campo no mesmo lugar. */
function Title({
  piece,
  writing,
  writer,
  label,
  placeholder,
  nextField = false,
}: PaperProps & {
  label: string
  placeholder: string
  /** `Enter` passa para o corpo em vez de terminar. */
  nextField?: boolean
}) {
  const { uid, title } = piece
  if (!writing) return title
  return (
    <BoardField
      name="title"
      label={label}
      placeholder={placeholder}
      value={title}
      maxLength={TITLE_MAX}
      focus={writing === 'all' ? 'all' : writing === 'first' ? 'end' : null}
      onType={(value) => writer.type(uid, { title: value })}
      enterHint={nextField ? 'next' : 'done'}
      onEnter={(field) => {
        const body = nextField
          ? field.closest('[data-piece]')?.querySelector<HTMLTextAreaElement>('[data-field="body"]')
          : null
        if (!body) {
          writer.done(uid)
          return
        }
        body.focus({ preventScroll: true })
        body.setSelectionRange(body.value.length, body.value.length)
      }}
      onLeave={() => writer.leave(uid)}
    />
  )
}

/** Texto corrido (até 600): parado, ou campo no mesmo lugar. */
function Body({
  piece,
  writing,
  writer,
  label,
  placeholder,
  focus,
}: PaperProps & { label: string; placeholder: string; focus: boolean }) {
  const { uid, body } = piece
  if (!writing) return body
  return (
    <BoardField
      name="body"
      label={label}
      placeholder={placeholder}
      value={body}
      maxLength={BODY_MAX}
      focus={focus ? 'end' : null}
      onType={(value) => writer.type(uid, { body: value })}
      onLeave={() => writer.leave(uid)}
    />
  )
}

function Photo(props: PaperProps) {
  const { piece } = props
  /** Largura / altura da imagem. Até ela carregar, a janela fica quadrada e escura, como filme por revelar. */
  const [natural, setNatural] = useState<number | null>(null)
  const crop = natural !== null && piece.crop ? shownCrop(piece.crop, natural) : null
  const ratio = natural === null ? 1 : crop ? (natural * crop.w) / crop.h : frameRatio(natural)
  return (
    <div className="kob-board-paper kob-board-photo" data-frame={piece.frame || undefined}>
      <div className="kob-board-film" data-cropped={crop !== null || undefined} style={{ aspectRatio: ratio }}>
        {piece.image_url && (
          <img
            src={piece.image_url}
            alt={piece.title || KIND_LABEL.photo}
            loading="lazy"
            decoding="async"
            draggable={false}
            data-ready={natural !== null}
            // A imagem inteira fica atrás da janela, com o pedaço recortado bem no vão dela.
            style={
              crop
                ? {
                    width: `${100 / crop.w}%`,
                    height: `${100 / crop.h}%`,
                    left: `${(-100 * crop.x) / crop.w}%`,
                    top: `${(-100 * crop.y) / crop.h}%`,
                  }
                : undefined
            }
            onLoad={(e) => {
              const { naturalWidth, naturalHeight } = e.currentTarget
              setNatural(naturalWidth > 0 && naturalHeight > 0 ? naturalWidth / naturalHeight : 1)
            }}
          />
        )}
      </div>
      {hasText(piece) && (
        <p className="kob-board-caption kob-board-text" {...lettering(piece)}>
          <Title {...props} label="Legenda" placeholder="Legenda" />
        </p>
      )}
    </div>
  )
}

function Paper(props: PaperProps) {
  const { piece, writing } = props
  if (piece.kind === 'photo') return <Photo {...props} />
  if (piece.kind === 'text') {
    return (
      <div className="kob-board-cutout">
        <div className="kob-board-paper kob-board-label kob-board-text" {...lettering(piece)}>
          <Title {...props} label="Texto" placeholder="Escreva aqui" />
        </div>
      </div>
    )
  }
  if (piece.kind === 'clipping') {
    return (
      <div className="kob-board-cutout">
        <div className="kob-board-paper kob-board-clipping">
          {(writing || piece.title) && (
            <p className="kob-board-headline kob-board-text" {...lettering(piece)}>
              <Title {...props} label="Manchete" placeholder="Manchete" nextField />
            </p>
          )}
          <hr className="kob-board-rule" />
          <p
            className="kob-board-column kob-board-text"
            lang="pt-BR"
            data-part="body"
            data-writing={writing !== null}
            {...lettering(piece)}
          >
            <Body
              {...props}
              label="Texto do recorte"
              placeholder="Texto do recorte"
              focus={writing === 'body'}
            />
          </p>
        </div>
      </div>
    )
  }
  const color = NOTE_COLORS.find((c) => c.id === piece.color) ?? NOTE_COLORS[0]
  return (
    <div className="kob-board-sticky" style={{ '--kob-board-note': color.hex } as CSSProperties}>
      <div className="kob-board-paper kob-board-note" data-signed={piece.signed}>
        <p className={`kob-board-text ${noteSize(piece.body)}`} {...lettering(piece)}>
          <Body {...props} label="Anotação" placeholder="Escreva aqui" focus />
        </p>
        {piece.author && (
          <span className="kob-board-author" data-testid="board-item-author">
            {piece.author}
          </span>
        )}
      </div>
    </div>
  )
}

interface BoardItemViewProps extends PaperProps {
  selected: boolean
  /** Com a alça de tamanho: só a peça selecionada sozinha. */
  resizable: boolean
  motion: BoardMotion
  live: BoardLive
}

/** Uma peça presa no quadro. A posição e o giro do elemento de fora são só do `BoardMotion`. */
export const BoardItemView = memo(function BoardItemView({
  piece,
  selected,
  resizable,
  motion,
  live,
  writing,
  writer,
}: BoardItemViewProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const { uid, kind } = piece
  useLayoutEffect(() => (ref.current ? motion.attachPiece(uid, ref.current) : undefined), [motion, uid])

  const text = [piece.title, piece.body, piece.author && `Autor: ${piece.author}`].filter(Boolean).join('. ')
  return (
    <div
      ref={ref}
      className="kob-board-item"
      data-testid="board-item"
      data-piece={uid}
      data-kind={kind}
      // Botão não pode ter campo dentro: em escrita, a peça é um grupo.
      role={writing ? 'group' : 'button'}
      tabIndex={0}
      aria-label={writing || !text ? KIND_LABEL[kind] : `${KIND_LABEL[kind]}: ${text}`}
      aria-pressed={writing ? undefined : selected}
      style={{ zIndex: writing ? WRITING_Z : piece.z }}
    >
      <div className={piece.fresh ? 'kob-board-drop' : undefined}>
        <Paper piece={piece} writing={writing} writer={writer} />
        <span className="kob-board-pin" data-pin aria-hidden="true" />
      </div>
      <BoardHolders uid={uid} id={piece.id} live={live} motion={motion} />
      {selected && (
        <>
          <span className="kob-board-ring" aria-hidden="true" />
          {resizable && <span className="kob-board-grip" data-grip data-testid="board-resize" aria-hidden="true" />}
        </>
      )}
    </div>
  )
})
