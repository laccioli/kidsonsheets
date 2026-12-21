/** Gerador de nomes do escudo do mestre: nome, nome do meio opcional e sobrenome, por década. */

import {
  FEMALE_FORENAMES,
  MALE_FORENAMES,
  NAME_DECADES,
  SURNAME_LIST,
  type NameDecade,
} from './namesData'

export { NAME_DECADES, type NameDecade }

export type NameGender = 'any' | 'male' | 'female'

export interface NameOptions {
  gender: NameGender
  /** Décadas de nascimento de onde sai o nome; vazio vale por todas. */
  decades: readonly NameDecade[]
  /** Acrescenta um nome do meio, do mesmo gênero e da mesma década. */
  middleName: boolean
}

export const DEFAULT_NAME_OPTIONS: NameOptions = { gender: 'any', decades: [], middleName: false }

/** Lista com pesos acumulados, para sortear proporcionalmente à frequência. */
interface WeightedList {
  names: string[]
  cumulative: number[]
  total: number
}

const cache = new Map<string, WeightedList>()

function weighted(key: string, packed: string): WeightedList {
  const hit = cache.get(key)
  if (hit) return hit
  const names: string[] = []
  const cumulative: number[] = []
  let total = 0
  for (const entry of packed.split(',')) {
    const cut = entry.lastIndexOf(' ')
    names.push(entry.slice(0, cut))
    total += Number(entry.slice(cut + 1))
    cumulative.push(total)
  }
  const list = { names, cumulative, total }
  cache.set(key, list)
  return list
}

function pick(list: WeightedList): string {
  const target = Math.random() * list.total
  let low = 0
  let high = list.cumulative.length - 1
  while (low < high) {
    const mid = (low + high) >> 1
    if (list.cumulative[mid] > target) high = mid
    else low = mid + 1
  }
  return list.names[low]
}

function pickOther(list: WeightedList, taken: string): string {
  let value = pick(list)
  for (let i = 0; i < 6 && value === taken; i += 1) value = pick(list)
  return value
}

/** Um nome completo, sorteado conforme as opções. */
export function randomName(options: NameOptions = DEFAULT_NAME_OPTIONS): string {
  const gender =
    options.gender === 'any' ? (Math.random() < 0.5 ? 'male' : 'female') : options.gender
  const decades = options.decades.length > 0 ? options.decades : NAME_DECADES
  const decade = decades[Math.floor(Math.random() * decades.length)]
  const forenames = weighted(
    `${gender}-${decade}`,
    (gender === 'male' ? MALE_FORENAMES : FEMALE_FORENAMES)[decade],
  )
  const first = pick(forenames)
  const parts = [first]
  if (options.middleName) parts.push(pickOther(forenames, first))
  // Evita "James James" e afins.
  parts.push(pickOther(weighted('surnames', SURNAME_LIST), first))
  return parts.join(' ')
}

/** Uma leva de nomes sem repetição. */
export function randomNames(count: number, options: NameOptions = DEFAULT_NAME_OPTIONS): string[] {
  const names = new Set<string>()
  for (let guard = 0; names.size < count && guard < count * 20; guard += 1) {
    names.add(randomName(options))
  }
  return [...names]
}
