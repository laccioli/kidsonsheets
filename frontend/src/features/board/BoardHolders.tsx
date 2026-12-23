import { useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react'
import { Pencil } from 'lucide-react'
import { PEER_COLORS } from './boardKinds'
import type { BoardMotion } from './boardMotion'
import type { BoardHold, BoardLive } from './useBoardLive'

function Badge({ uid, hold, motion }: { uid: number; hold: BoardHold; motion: BoardMotion }) {
  const ref = useRef<HTMLSpanElement | null>(null)
  useLayoutEffect(() => (ref.current ? motion.attachBadge(uid, ref.current) : undefined), [motion, uid])
  // Duas abas da mesma conta são duas conexões com o mesmo nome: na etiqueta, uma vez só.
  const people = hold.people
    .filter((person, i, all) => all.findIndex((other) => other.name === person.name) === i)
    .map((person) => ({
      ...person,
      write: hold.people.some((other) => other.name === person.name && other.write),
    }))
  return (
    <span ref={ref} className="kob-board-holder-name">
      {people.map(({ id, name, write }, i) => (
        <span key={id}>
          {i > 0 && ', '}
          {write && <Pencil size={12} strokeWidth={2.5} />}
          {name}
        </span>
      ))}
    </span>
  )
}

interface BoardHoldersProps {
  uid: number
  /** Id da peça no servidor: é por ele que os outros dizem onde estão mexendo. */
  id: number
  live: BoardLive
  motion: BoardMotion
}

/** Quem mais está mexendo na peça. Cada peça escuta só a si mesma: as outras não são redesenhadas. */
export function BoardHolders({ uid, id, live, motion }: BoardHoldersProps) {
  const hold = useSyncExternalStore(live.subscribe, () => live.holdOn(id))
  if (!hold) return null
  return (
    <span
      className="kob-board-holder"
      data-testid="board-holder"
      aria-hidden="true"
      style={{ '--kob-board-peer': PEER_COLORS[hold.color] } as CSSProperties}
    >
      {hold.people.some(({ name, write }) => name || write) && <Badge uid={uid} hold={hold} motion={motion} />}
    </span>
  )
}
