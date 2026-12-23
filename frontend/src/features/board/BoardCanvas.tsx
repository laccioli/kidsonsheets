import { useLayoutEffect, useRef, type FocusEvent } from 'react'
import { BoardCursors } from './BoardCursors'
import { BoardItemView } from './BoardItemView'
import type { BoardMotion } from './boardMotion'
import { BoardStrings } from './BoardStrings'
import type { BoardWriter, WritingStart } from './boardWriting'
import { useBoardGestures, type BoardGestureHandlers } from './useBoardGestures'
import { useLivePointer, type BoardLive } from './useBoardLive'
import type { BoardPiece, BoardThread } from './useBoardSync'

/** Moldura de várias peças selecionadas, com uma alça que aumenta e diminui todas juntas. */
function BoardGroupFrame({ uids, motion }: { uids: number[]; motion: BoardMotion }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const group = uids.join(',')
  useLayoutEffect(
    () => (ref.current ? motion.attachGroup(group.split(',').map(Number), ref.current) : undefined),
    [motion, group],
  )
  return (
    <div ref={ref} className="kob-board-group" data-testid="board-group" aria-hidden="true">
      <span className="kob-board-grip" data-group-grip data-testid="board-group-resize" />
    </div>
  )
}

interface BoardCanvasProps {
  motion: BoardMotion
  live: BoardLive
  pieces: BoardPiece[]
  threads: BoardThread[]
  selectedPieces: number[]
  selectedThread: number | null
  /** Onde começou a escrita da peça `handlers.writing`. */
  writingStart: WritingStart | null
  writer: BoardWriter
  handlers: BoardGestureHandlers
}

/** Janela do quadro: o fundo e o mundo que a câmera move. */
export function BoardCanvas({
  motion,
  live,
  pieces,
  threads,
  selectedPieces,
  selectedThread,
  writingStart,
  writer,
  handlers,
}:BoardCanvasProps) {
  const viewRef = useRef<HTMLDivElement | null>(null)
  const groundRef = useRef<HTMLDivElement | null>(null)
  const worldRef = useRef<HTMLDivElement | null>(null)
  const marqueeRef = useRef<HTMLDivElement | null>(null)

  // A ordem importa: a janela precisa ter tamanho antes de o quadro chegar e ser enquadrado.
  useLayoutEffect(() => {
    const view = viewRef.current
    const ground = groundRef.current
    const world = worldRef.current
    const marquee = marqueeRef.current
    if (!view || !ground || !world || !marquee) return
    return motion.start({ view, ground, world, marquee })
  }, [motion])

  useLayoutEffect(() => {
    motion.sync(pieces, threads)
  }, [motion, pieces, threads])

  useBoardGestures(viewRef, motion, handlers)
  useLivePointer(viewRef, live)

  // Foco pelo teclado numa peça fora da janela: a câmera vai até ela.
  const handleFocus = (e: FocusEvent<HTMLDivElement>) => {
    const el = e.target
    const uid = Number(el.dataset.piece)
    if (uid && el.matches(':focus-visible')) {
      motion.reveal(uid, { top: 80, right: 24, bottom: 120, left: 24 })
    }
  }

  const chosen = new Set(selectedPieces)
  const resizable = handlers.canEdit && handlers.linking === null
  return (
    <div
      ref={viewRef}
      className="kob-board-view"
      data-testid="board-canvas"
      data-linking={handlers.linking !== null}
      data-editable={handlers.canEdit}
      data-panning={handlers.panning}
      data-writing={handlers.writing !== null}
    >
      <div ref={groundRef} className="kob-board-ground" />
      <div ref={worldRef} className="kob-board-world">
        <div className="kob-board-items" onFocus={handleFocus}>
          {pieces.map((piece) => (
            <BoardItemView
              key={piece.uid}
              piece={piece}
              selected={chosen.has(piece.uid)}
              resizable={resizable && chosen.size === 1 && chosen.has(piece.uid)}
              motion={motion}
              live={live}
              writing={piece.uid === handlers.writing ? writingStart : null}
              writer={writer}
            />
          ))}
        </div>
        <BoardStrings threads={threads} selected={selectedThread} motion={motion} />
        <BoardCursors live={live} motion={motion} />
      </div>
      {resizable && chosen.size > 1 && <BoardGroupFrame uids={selectedPieces} motion={motion} />}
      <div ref={marqueeRef} className="kob-board-marquee" data-testid="board-marquee" aria-hidden="true" />
    </div>
  )
}
