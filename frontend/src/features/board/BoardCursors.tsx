import { memo, useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react'
import { MousePointer2 } from 'lucide-react'
import { PEER_COLORS } from './boardKinds'
import type { BoardMotion } from './boardMotion'
import type { BoardLive, BoardPeer } from './useBoardLive'

/** O elemento de fora é só o ponto no quadro, escrito a cada mensagem; o de dentro desfaz o zoom. */
const BoardCursor = memo(function BoardCursor({ peer, live }: { peer: BoardPeer; live: BoardLive }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const { id, name, color } = peer
  useLayoutEffect(() => (ref.current ? live.attach(id, ref.current) : undefined), [live, id])
  return (
    <div
      ref={ref}
      className="kob-board-cursor"
      data-testid="board-cursor"
      style={{ '--kob-board-peer': PEER_COLORS[color] } as CSSProperties}
    >
      <div>
        <MousePointer2 size={24} />
        {name && <span>{name}</span>}
      </div>
    </div>
  )
})

/** Ponteiros das outras pessoas, por cima das peças e das linhas. */
export function BoardCursors({ live, motion }: { live: BoardLive; motion: BoardMotion }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const peers = useSyncExternalStore(live.subscribe, live.getPeers)
  useLayoutEffect(() => (ref.current ? motion.attachCursors(ref.current) : undefined), [motion])
  return (
    <div ref={ref} className="kob-board-cursors" data-testid="board-cursors" aria-hidden="true">
      {peers.map((peer) => (
        <BoardCursor key={peer.id} peer={peer} live={live} />
      ))}
    </div>
  )
}
