import type { AttributeId, DieType } from '../../../types/sheet'

export const DIE_FACES: Record<DieType, number> = {
  d4: 4,
  d6: 6,
  d8: 8,
  d10: 10,
  d12: 12,
  d20: 20,
}

export const MAX_EXPLOSIONS = 20

export interface DiceRoll {
  id: number
  attr: AttributeId
  die: DieType
  faces: number[]
  bonus: number
}

/** Sorteia de 1 até o número de faces, com a mesma chance para cada face. */
export function rollDie(die: DieType): number {
  const faces = DIE_FACES[die]
  const cryptoObj = typeof globalThis !== 'undefined' ? globalThis.crypto : undefined
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    // Descarta os valores da sobra de 2^32 para eliminar viés de módulo.
    const range = 0x1_0000_0000
    const limit = range - (range % faces)
    const buffer = new Uint32Array(1)
    let value = 0
    do {
      cryptoObj.getRandomValues(buffer)
      value = buffer[0]
    } while (value >= limit)
    return (value % faces) + 1
  }
  return Math.floor(Math.random() * faces) + 1
}

/** Rola o dado e, enquanto sair o máximo, rola de novo. Devolve todas as faces, na ordem. */
export function rollExploding(die: DieType): number[] {
  const maxFace = DIE_FACES[die]
  const faces: number[] = []
  let explosions = 0
  while (true) {
    const face = rollDie(die)
    faces.push(face)
    if (face < maxFace || explosions >= MAX_EXPLOSIONS) {
      break
    }
    explosions += 1
  }
  return faces
}

/** Formata a conta das faces e do bônus na ordem, usando o sinal U+2212 para negativos. */
export function formatBreakdown(faces: readonly number[], bonus: number): string {
  const facesPart = faces.join(' + ')
  if (bonus > 0) return `${facesPart} + ${bonus}`
  if (bonus < 0) return `${facesPart} \u2212 ${Math.abs(bonus)}`
  return facesPart
}

export function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  )
}
