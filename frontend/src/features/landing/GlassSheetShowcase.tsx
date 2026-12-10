import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { Sparkles } from 'lucide-react'
import {
  AGE_GROUP_LABELS,
  ATTRIBUTE_LABELS,
  ATTRIBUTE_ORDER,
  type AttributeId,
  type DieType,
} from '../../types/sheet'
import { NOAH_PORTRAIT_URL, NOAH_SHEET } from '../sample/noahSheet'
import { PolyhedralDie } from '../sheet/dice/PolyhedralDie'
import { TokenBlockIcon } from '../sheet/icons/KobIcons'
import { TokenButton, type TokenFx } from '../sheet/components/TokenButton'
import { countFilled, nextFill } from '../sheet/sheetReducer'
import { handleSpotlightMove, prefersReducedMotion } from './spotlight'

const DIE_FACES: Record<DieType, number> = {
  d4: 4,
  d6: 6,
  d8: 8,
  d10: 10,
  d12: 12,
  d20: 20,
}

interface RollState {
  attr: AttributeId
  die: DieType
  bonus: number
  value: number
  isMax: boolean
  seq: number
}

const FLOATING_DICE: Array<{
  die: DieType
  posClass: string
  sizeClass: string
  layerClass: string
  rot: string
  dur: string
  delay: string
}> = [
  {
    // O d20 passa para a frente do cartão, pousado no canto de cima
    die: 'd20',
    posClass: '-top-8 -right-3 sm:-top-12 sm:-right-10',
    sizeClass: 'w-16 h-16 sm:w-28 sm:h-28',
    layerClass: 'z-20 drop-shadow-[0_10px_12px_rgba(6,2,16,0.55)]',
    rot: '14deg',
    dur: '8.2s',
    delay: '-1.2s',
  },
  {
    die: 'd12',
    posClass: '-bottom-10 -left-4 sm:-bottom-14 sm:-left-14',
    sizeClass: 'w-16 h-16 sm:w-24 sm:h-24',
    layerClass: 'z-0 opacity-95',
    rot: '-16deg',
    dur: '9.4s',
    delay: '-3.6s',
  },
  {
    die: 'd8',
    posClass: 'top-20 -left-12 max-sm:hidden',
    sizeClass: 'w-[72px] h-[72px]',
    layerClass: 'z-0 opacity-95',
    rot: '-9deg',
    dur: '7.6s',
    delay: '-2.1s',
  },
  {
    die: 'd10',
    posClass: 'bottom-24 -right-12 max-sm:hidden',
    sizeClass: 'w-[72px] h-[72px]',
    layerClass: 'z-0 opacity-95',
    rot: '18deg',
    dur: '8.8s',
    delay: '-4.8s',
  },
]

/**
 * Ficha de exemplo do Noah Miller em papel creme (`kob-paper-sheet`),
 * com retrato real, dados clicáveis que rolam, tokens sequenciais sem contador,
 * inclinação suave com o mouse e dados soltos flutuando atrás.
 */
export function GlassSheetShowcase() {
  const cardRef = useRef<HTMLDivElement | null>(null)
  const rafRef = useRef<number | null>(null)
  const rollTimersRef = useRef<number[]>([])

  const [tokens, setTokens] = useState<[boolean, boolean, boolean, boolean, boolean]>(() => [
    ...NOAH_SHEET.tokens,
  ])
  const [tokenFx, setTokenFx] = useState<Record<number, TokenFx>>({})
  const [roll, setRoll] = useState<RollState | null>(null)
  const [rollingDie, setRollingDie] = useState<DieType | null>(null)

  const clearRollTimers = () => {
    for (const id of rollTimersRef.current) {
      window.clearTimeout(id)
    }
    rollTimersRef.current = []
  }

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
      clearRollTimers()
    }
  }, [])

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    handleSpotlightMove(e)
    // Com o botão apertado a folha não se mexe, para o clique terminar no mesmo alvo em que começou.
    if (e.pointerType !== 'mouse' || e.buttons !== 0 || prefersReducedMotion()) return
    const el = cardRef.current
    if (!el) return
    const clientX = e.clientX
    const clientY = e.clientY
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return
      const nx = (clientX - rect.left) / rect.width - 0.5
      const ny = (clientY - rect.top) / rect.height - 0.5
      const rotX = (-ny * 4.6).toFixed(2)
      const rotY = (nx * 5.6).toFixed(2)
      el.dataset.tilting = 'true'
      el.style.setProperty('--kob-tilt-x', `${rotX}deg`)
      el.style.setProperty('--kob-tilt-y', `${rotY}deg`)
    })
  }

  /** Ao apertar, descarta a inclinação que ainda ia ser aplicada: o alvo fica parado até soltar. */
  const handlePointerDown = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
  }

  const handlePointerLeave = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    const el = cardRef.current
    if (!el) return
    el.dataset.tilting = 'false'
    el.style.setProperty('--kob-tilt-x', '0deg')
    el.style.setProperty('--kob-tilt-y', '0deg')
  }

  const handleRollDie = (attr: AttributeId) => {
    const slot = NOAH_SHEET.attributes[attr]
    const die = slot.die ?? 'd6'
    const bonus = slot.bonus
    const max = DIE_FACES[die]
    clearRollTimers()

    const finalValue = Math.floor(Math.random() * max) + 1
    const isMax = finalValue === max

    if (prefersReducedMotion()) {
      setRollingDie(null)
      setRoll((prev) => ({
        attr,
        die,
        bonus,
        value: finalValue,
        isMax,
        seq: (prev?.seq ?? 0) + 1,
      }))
      return
    }

    setRollingDie(die)
    const steps = [90, 190, 300]
    for (const ms of steps) {
      const timer = window.setTimeout(() => {
        const preview = Math.floor(Math.random() * max) + 1
        setRoll((prev) => ({
          attr,
          die,
          bonus,
          value: preview,
          isMax: false,
          seq: prev?.seq ?? 0,
        }))
      }, ms)
      rollTimersRef.current.push(timer)
    }

    const doneTimer = window.setTimeout(() => {
      setRollingDie(null)
      setRoll((prev) => ({
        attr,
        die,
        bonus,
        value: finalValue,
        isMax,
        seq: (prev?.seq ?? 0) + 1,
      }))
    }, 420)
    rollTimersRef.current.push(doneTimer)
  }

  const handleToggleToken = (index: number) => {
    setTokens((prev) => {
      const current = countFilled(prev)
      const target = nextFill(current, index + 1)
      const next: [boolean, boolean, boolean, boolean, boolean] = [
        target >= 1,
        target >= 2,
        target >= 3,
        target >= 4,
        target >= 5,
      ]
      setTokenFx((fxPrev) => {
        const updated: Record<number, TokenFx> = { ...fxPrev }
        for (let i = 0; i < 5; i++) {
          if (prev[i] !== next[i]) {
            updated[i] = { n: (fxPrev[i]?.n ?? 0) + 1 }
          }
        }
        return updated
      })
      return next
    })
  }

  const ageGroupLabel = NOAH_SHEET.identity.age_group
    ? AGE_GROUP_LABELS[NOAH_SHEET.identity.age_group]
    : ''

  return (
    <div className="relative w-full min-w-0 py-2 sm:py-3">
      {/* Dados soltos flutuando em volta do cartão: o d20 na frente, os outros saindo de trás */}
      {FLOATING_DICE.map((item) => (
        <div
          key={item.die}
          aria-hidden="true"
          style={
            {
              '--die-rot': item.rot,
              '--die-dur': item.dur,
              '--die-delay': item.delay,
            } as CSSProperties
          }
          className={`kob-floating-die pointer-events-none select-none absolute ${item.layerClass} ${item.posClass}`}
        >
          <PolyhedralDie die={item.die} className={item.sizeClass} />
        </div>
      ))}

      {/* Moldura fina de vidro em volta da folha de papel */}
      <div className="kob-glass relative z-10 rounded-2xl p-2 sm:p-3">
        <div
          ref={cardRef}
          data-testid="landing-sheet"
          onPointerMove={handlePointerMove}
          onPointerDownCapture={handlePointerDown}
          onPointerLeave={handlePointerLeave}
          className="kob-paper-sheet kob-glass-tilt kob-spotlight relative w-full min-w-0 rounded-xl p-3.5 sm:p-4.5 text-[#17111F]"
        >
          <div
            aria-hidden="true"
            className="kob-tape absolute -top-2.5 left-1/2 -translate-x-1/2 w-24 h-5 -rotate-1 rounded-[2px]"
          />

          {/* Cabeçalho da ficha: foto instantânea do Noah + identidade */}
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="shrink-0 w-[86px] h-[100px] sm:w-[98px] sm:h-[112px] bg-[#FFFDF7] p-1.5 pb-4 border-2 border-[#17111F] shadow-[3px_3px_0_#17111F] -rotate-[1.8deg] overflow-hidden">
              <img
                src={NOAH_PORTRAIT_URL}
                width={720}
                height={792}
                decoding="async"
                alt={`Retrato de ${NOAH_SHEET.identity.name}`}
                className="w-full h-full object-cover bg-[#26153F]"
              />
            </div>

            <div className="min-w-0 flex-1 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center rounded-full border-2 border-[#17111F] bg-[#FFFDF7] px-2.5 py-0.5 text-[11px] sm:text-xs font-extrabold text-[#17111F] whitespace-nowrap">
                  {NOAH_SHEET.identity.age} anos · {ageGroupLabel}
                </span>
              </div>

              <p className="mt-1.5 font-display text-2xl sm:text-3xl uppercase tracking-wide text-[#17111F] leading-none truncate">
                {NOAH_SHEET.identity.name}
              </p>

              <p className="mt-1 font-brush text-xl sm:text-2xl text-[#B51766] leading-tight truncate">
                {NOAH_SHEET.identity.archetype}
              </p>

              <p className="mt-1 text-xs font-semibold text-[#4A3B5C]">
                Clique num dado para rolar ou mexa nos tokens.
              </p>
            </div>
          </div>

          {/* Seis cartõezinhos claros de atributos com dado, etiqueta e bônus amarelo quando houver */}
          <div className="mt-3.5 grid grid-cols-3 sm:grid-cols-6 gap-1.5 sm:gap-2">
            {ATTRIBUTE_ORDER.map((attr) => {
              const slot = NOAH_SHEET.attributes[attr]
              const die = slot.die ?? 'd6'
              const bonus = slot.bonus
              const isRolling = rollingDie === die
              const isCurrent = roll?.attr === attr
              const isExploded = isCurrent && roll.isMax && !isRolling

              return (
                <button
                  key={attr}
                  type="button"
                  data-testid={`landing-die-${die}`}
                  onClick={() => handleRollDie(attr)}
                  aria-label={`Rolar ${die.toUpperCase()} de ${ATTRIBUTE_LABELS[attr]}`}
                  className={`kob-die-btn min-w-0 w-full min-h-[104px] rounded-xl border-2 border-[#17111F] px-1.5 py-2 flex flex-col items-center justify-start gap-1 shadow-[2px_2px_0_#17111F] cursor-pointer focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#E5348B] ${
                    isExploded
                      ? 'bg-[#FFF3BF]'
                      : isCurrent
                        ? 'bg-[#FCEBF4]'
                        : 'bg-[#FFFDF7] hover:bg-[#FAF3E4]'
                  }`}
                >
                  <span className="font-display text-xs uppercase tracking-wide text-[#17111F] leading-[1.3] max-w-full">
                    {ATTRIBUTE_LABELS[attr]}
                  </span>

                  <span
                    key={isExploded ? `exp-${roll.seq}` : 'idle'}
                    className={`block rounded-full ${isRolling ? 'kob-die-rolling' : ''} ${isExploded ? 'kob-die-exploded' : ''}`}
                  >
                    <PolyhedralDie die={die} className="w-11 h-11 sm:w-12 sm:h-12" />
                  </span>

                  <div className="mt-auto flex items-center justify-center gap-1 flex-wrap">
                    <span className="inline-flex items-center rounded-full bg-[#26153F] px-1.5 py-0.5 text-[10px] font-extrabold uppercase leading-none text-[#FFFDF7] whitespace-nowrap">
                      {die}
                    </span>
                    {bonus > 0 && (
                      <span className="inline-flex items-center rounded border border-[#17111F] bg-[#F2C230] px-1 py-0.5 text-[10px] font-extrabold leading-none text-[#17111F] whitespace-nowrap">
                        +{bonus}
                      </span>
                    )}
                  </div>
                </button>
              )
            })}
          </div>

          {/* Faixa do resultado da rolagem em papel (#FFFDF7, borda tracejada) */}
          <div
            data-testid="landing-roll-result"
            aria-live="polite"
            className={`mt-3 min-h-[44px] rounded-xl border-2 border-dashed px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-sm ${
              roll?.isMax && !rollingDie
                ? 'border-[#17111F] bg-[#F2C230]/45 text-[#17111F]'
                : 'border-[#6B3FA0]/55 bg-[#FFFDF7] text-[#17111F]'
            }`}
          >
            {roll ? (
              <>
                <span className="font-bold text-[#17111F]">
                  {ATTRIBUTE_LABELS[roll.attr]}{' '}
                  <span className="text-[#4A3B5C] uppercase">
                    ({roll.die}
                    {roll.bonus > 0 ? ` +${roll.bonus}` : ''})
                  </span>
                </span>
                <span className="inline-flex items-center gap-2 font-display text-xl tracking-wide text-[#17111F]">
                  {roll.isMax && !rollingDie && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#17111F] bg-[#F2C230] px-2.5 py-0.5 font-sans text-xs font-extrabold uppercase text-[#17111F] whitespace-nowrap">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      Máximo!
                    </span>
                  )}
                  <span className="text-2xl tabular-nums text-[#6B3FA0]">
                    {roll.value + roll.bonus}
                  </span>
                  {roll.bonus > 0 && (
                    <span className="font-sans text-xs font-bold text-[#4A3B5C] whitespace-nowrap">
                      ({roll.value}+{roll.bonus})
                    </span>
                  )}
                </span>
              </>
            ) : (
              <span className="text-xs sm:text-[13px] font-semibold text-[#4A3B5C]">
                Toque em qualquer dado acima para rolar um teste do Noah.
              </span>
            )}
          </div>

          {/* Bloco TOKEN (sem contador numérico) */}
          <div className="mt-3 rounded-xl border-2 border-[#17111F] bg-[#FFFDF7] px-3 py-2.5 shadow-[2px_2px_0_#17111F]">
            <div className="flex items-center gap-2 mb-1.5">
              <TokenBlockIcon className="w-5 h-5 shrink-0" />
              <span className="font-display text-base uppercase tracking-wider text-[#17111F]">
                Token
              </span>
              <span className="font-brush text-base text-[#E5348B] leading-none">
                Ficha de Adversidade
              </span>
            </div>

            <div className="grid grid-cols-5 gap-1.5 sm:gap-2.5 place-items-center">
              {tokens.map((lit, index) => (
                <TokenButton
                  key={index}
                  index={index}
                  lit={lit}
                  fx={tokenFx[index]}
                  onToggle={() => handleToggleToken(index)}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
