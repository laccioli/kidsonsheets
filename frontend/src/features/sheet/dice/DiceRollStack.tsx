import { useEffect, useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import { ATTRIBUTE_LABELS } from '../../../types/sheet'
import { PolyhedralDie } from './PolyhedralDie'
import { prefersReducedMotion, rollDie, type DiceRoll } from './roll'

interface DiceRollStackProps {
  rolls: DiceRoll[]
  onClose: (id: number) => void
}

type StagePhase = 'rolling' | 'exploded' | 'done'

interface RollAnimState {
  step: number
  phase: StagePhase
  currentFace: number
  explodedShown: boolean
}

const ROLL_STAGE_MS = 420
const EXPLOSION_PAUSE_MS = 500
const STAGE_STRIDE_MS = ROLL_STAGE_MS + EXPLOSION_PAUSE_MS

function formatBreakdown(faces: readonly number[], bonus: number): string {
  const facesPart = faces.join(' + ')
  if (bonus > 0) return `${facesPart} + ${bonus}`
  if (bonus < 0) return `${facesPart} \u2212 ${Math.abs(bonus)}`
  return facesPart
}

/** Pilha flutuante não modal com até três cartões de rolagem à direita da tela. */
export function DiceRollStack({ rolls, onClose }: DiceRollStackProps) {
  if (rolls.length === 0) return null

  return (
    <div
      data-testid="dice-roll-stack"
      aria-live="polite"
      className="fixed z-40 pointer-events-none flex flex-col lg:flex-col-reverse items-end gap-2 max-lg:right-3 max-lg:top-[calc(var(--api-banner-h,0px)+4.5rem)] lg:right-4 lg:bottom-4 print:hidden"
    >
      {rolls.map((roll) => (
        <DiceRollCard key={roll.id} roll={roll} onClose={onClose} />
      ))}
    </div>
  )
}

function DiceRollCard({
  roll,
  onClose,
}: {
  roll: DiceRoll
  onClose: (id: number) => void
}) {
  const lastStep = Math.max(0, roll.faces.length - 1)
  const didExplodeFinal = roll.faces.length > 1

  const [anim, setAnim] = useState<RollAnimState>(() =>
    prefersReducedMotion()
      ? {
          step: lastStep,
          phase: 'done',
          currentFace: roll.faces[lastStep] ?? 1,
          explodedShown: didExplodeFinal,
        }
      : {
          step: 0,
          phase: 'rolling',
          currentFace: rollDie(roll.die),
          explodedShown: false,
        },
  )

  useEffect(() => {
    if (prefersReducedMotion()) return

    const timers: number[] = []
    const totalSteps = roll.faces.length

    for (let i = 0; i < totalSteps; i += 1) {
      const baseMs = i * STAGE_STRIDE_MS
      const targetFace = roll.faces[i]
      const hasNext = i < totalSteps - 1

      if (i > 0) {
        timers.push(
          window.setTimeout(() => {
            setAnim({
              step: i,
              phase: 'rolling',
              currentFace: rollDie(roll.die),
              explodedShown: true,
            })
          }, baseMs),
        )
      }

      for (const offsetMs of [90, 190, 300]) {
        timers.push(
          window.setTimeout(() => {
            setAnim((prev) => ({
              ...prev,
              currentFace: rollDie(roll.die),
            }))
          }, baseMs + offsetMs),
        )
      }

      timers.push(
        window.setTimeout(() => {
          setAnim({
            step: i,
            phase: hasNext ? 'exploded' : 'done',
            currentFace: targetFace,
            explodedShown: hasNext || totalSteps > 1,
          })
        }, baseMs + ROLL_STAGE_MS),
      )
    }

    return () => {
      for (const timerId of timers) {
        window.clearTimeout(timerId)
      }
    }
  }, [roll.die, roll.faces])

  const attrLabel = ATTRIBUTE_LABELS[roll.attr]
  const finalFacesSum = roll.faces.reduce((sum, face) => sum + face, 0)
  const finalTotal = finalFacesSum + roll.bonus

  const visibleFaces = [...roll.faces.slice(0, anim.step), anim.currentFace]
  const displayFacesSum = visibleFaces.reduce((sum, face) => sum + face, 0)
  const displayTotal = displayFacesSum + roll.bonus
  const showBreakdown = visibleFaces.length > 1 || roll.bonus !== 0
  const breakdownText = formatBreakdown(visibleFaces, roll.bonus)

  const finalDetailParts: string[] = []
  if (didExplodeFinal || roll.bonus !== 0) {
    finalDetailParts.push(`${roll.faces.join(' + ')} no dado`)
  }
  if (roll.bonus !== 0) {
    finalDetailParts.push(
      `bônus ${roll.bonus > 0 ? `+${roll.bonus}` : `\u2212${Math.abs(roll.bonus)}`}`,
    )
  }
  const finalParenPart =
    finalDetailParts.length > 0 ? ` (${finalDetailParts.join(', ')})` : ''
  const cardAriaLabel = `${attrLabel}, ${roll.die}: ${finalTotal}${finalParenPart}${
    didExplodeFinal ? '. Explodiu!' : ''
  }`

  const dieAnimKey = anim.phase === 'exploded' ? `explode-${anim.step}` : `roll-${anim.step}`
  const dieAnimClass =
    anim.phase === 'rolling'
      ? 'kob-die-rolling'
      : anim.phase === 'exploded'
        ? 'kob-die-exploded'
        : ''

  return (
    <div
      data-testid="dice-roll-card"
      data-attr={roll.attr}
      data-die={roll.die}
      data-faces={roll.faces.join(',')}
      data-total={String(finalTotal)}
      role="group"
      aria-label={cardAriaLabel}
      className={`kob-paper-sheet kob-slide-up pointer-events-auto w-[min(19rem,calc(100vw-1.5rem))] rounded-xl px-3 py-2.5 flex items-center gap-2.5 ${
        anim.explodedShown ? 'bg-[#FFF3BF]' : ''
      }`}
    >
      {/* Leitor de tela ouve só o resultado final, uma vez (os números que piscam ficam de fora) */}
      <span className="sr-only">{cardAriaLabel}</span>

      {/* Dado rolado mostrando a face da etapa atual */}
      <span
        key={dieAnimKey}
        aria-hidden="true"
        className={`shrink-0 block rounded-full ${dieAnimClass}`}
      >
        <PolyhedralDie die={roll.die} face={anim.currentFace} className="w-14 h-14" />
      </span>

      {/* Atributo, pílula do dado, total, conta e etiqueta de explosão */}
      <div aria-hidden="true" className="flex-1 min-w-0 flex flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span className="font-display text-base uppercase tracking-wide text-[#17111F] leading-tight">
            {attrLabel}
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#26153F] text-[#FFFDF7] text-xs font-bold leading-none whitespace-nowrap">
            {roll.die}
          </span>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 min-w-0">
          <span
            data-testid="dice-roll-total"
            className="font-display text-4xl leading-none tabular-nums text-[#6B3FA0]"
          >
            {displayTotal}
          </span>

          {showBreakdown && (
            <span className="text-xs font-bold tabular-nums text-[#4A3B5C]">
              {breakdownText}
            </span>
          )}

          {anim.explodedShown && (
            <span
              data-testid="dice-roll-exploded"
              className="self-center inline-flex items-center gap-1 rounded-full border border-[#17111F] bg-[#F2C230] px-2 py-0.5 font-sans text-[11px] font-extrabold uppercase leading-none text-[#17111F] whitespace-nowrap"
            >
              <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
              Explodiu!
            </span>
          )}
        </div>
      </div>

      {/* Fechar somente este cartão de rolagem */}
      <button
        type="button"
        data-testid="dice-roll-close"
        aria-label={`Fechar rolagem de ${attrLabel}`}
        onClick={() => onClose(roll.id)}
        className="shrink-0 w-11 h-11 lg:w-8 lg:h-8 rounded-lg border-2 border-[#17111F] bg-[#FAF5EC] hover:bg-[#F2C230] text-[#17111F] inline-flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-[#E5348B]"
      >
        <X className="w-4 h-4 shrink-0" aria-hidden="true" />
      </button>
    </div>
  )
}
