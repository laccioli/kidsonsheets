import { memo, useLayoutEffect, useRef } from 'react'
import type { BoardMotion } from './boardMotion'
import type { BoardThread } from './useBoardSync'

/** Um barbante: sombra, fio, torcido e a faixa invisível do toque. Os traçados são do `BoardMotion`. */
const BoardString = memo(function BoardString({
  uid,
  selected,
  motion,
}: {
  uid: number
  selected: boolean
  motion: BoardMotion
}) {
  const ref = useRef<SVGGElement | null>(null)
  useLayoutEffect(() => {
    const group = ref.current
    if (!group) return
    return motion.attachRope(uid, {
      paths: [...group.querySelectorAll('path')],
      knots: [...group.querySelectorAll('circle')],
    })
  }, [motion, uid])

  return (
    <g ref={ref} data-thread={uid} data-testid="board-string" data-selected={selected}>
      <path className="kob-board-string-shadow" />
      <path className="kob-board-string-core" />
      <path className="kob-board-string-twist" />
      <path className="kob-board-string-hit" />
      <circle className="kob-board-knot" r="4" />
      <circle className="kob-board-knot" r="4" />
    </g>
  )
})

const BoardTag = memo(function BoardTag({
  uid,
  label,
  selected,
  motion,
}: {
  uid: number
  label: string
  selected: boolean
  motion: BoardMotion
}) {
  const ref = useRef<HTMLDivElement | null>(null)
  useLayoutEffect(() => (ref.current ? motion.attachTag(uid, ref.current) : undefined), [motion, uid])
  return (
    <div ref={ref} className="kob-board-tag" data-thread={uid} data-testid="board-string-tag">
      <span data-selected={selected}>{label}</span>
    </div>
  )
})

/** Camada dos barbantes, por cima das peças. */
export function BoardStrings({
  threads,
  selected,
  motion,
}: {
  threads: BoardThread[]
  selected: number | null
  motion: BoardMotion
}) {
  const looseRef = useRef<SVGGElement | null>(null)
  const tetherRef = useRef<SVGGElement | null>(null)
  useLayoutEffect(() => {
    const loose = looseRef.current
    const tether = tetherRef.current
    if (!loose || !tether) return
    return motion.attachLoose(loose, [...tether.querySelectorAll('path')])
  }, [motion])

  return (
    <>
      <svg className="kob-board-strings" width="1" height="1" aria-hidden="true">
        {/* Pedaços de barbante cortado: quem põe e tira é o `BoardMotion`. */}
        <g ref={looseRef} />
        {threads.map((thread) => (
          <BoardString
            key={thread.uid}
            uid={thread.uid}
            selected={thread.uid === selected}
            motion={motion}
          />
        ))}
        <g ref={tetherRef}>
          <path className="kob-board-string-shadow" />
          <path className="kob-board-string-core" />
          <path className="kob-board-string-twist" />
        </g>
      </svg>
      {threads.map(
        (thread) =>
          thread.label.trim() && (
            <BoardTag
              key={thread.uid}
              uid={thread.uid}
              label={thread.label}
              selected={thread.uid === selected}
              motion={motion}
            />
          ),
      )}
    </>
  )
}
