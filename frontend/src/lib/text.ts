/** Chave de comparação de nomes: sem maiúsculas, sem acentos, sem espaços nas pontas. */
export function nameKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

const NAME_PARTICLES = new Set(['da', 'de', 'do', 'das', 'dos'])

/**
 * Nome próprio: cada palavra com a inicial maiúscula e o resto minúsculo ("eTHAN mILLER" vira "Ethan Miller"),
 * também depois de hífen e apóstrofo ("Ana-Maria", "O'Brien"). "da", "de", "do", "das" e "dos" ficam minúsculos
 * no meio do nome. Tira espaços sobrando.
 */
export function properName(value: string): string {
  return value
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((word, i) => {
      const lower = word.toLocaleLowerCase('pt-BR')
      if (i > 0 && NAME_PARTICLES.has(lower)) return lower
      let out = ''
      for (let k = 0; k < lower.length; k++) {
        const prev = k === 0 ? '' : lower[k - 1]
        const start = k === 0 || prev === '-' || prev === "'" || prev === '’'
        out += start ? lower[k].toLocaleUpperCase('pt-BR') : lower[k]
      }
      return out
    })
    .join(' ')
}
