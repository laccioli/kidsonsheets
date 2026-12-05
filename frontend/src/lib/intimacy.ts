import type { IntimacyRules } from '../types/presets'
import type { AgeGroupId, IntimacyOptionId } from '../types/sheet'

/** Mesma regra do servidor (contrato 4.1); usada enquanto `presets.intimacy_rules` não chegou. */
export const DEFAULT_INTIMACY_RULES: IntimacyRules = {
  groups: [
    ['on-screen', 'off-screen'],
    ['crush', 'dating', 'spouse'],
  ],
  allowed_by_age_group: {
    child: ['on-screen', 'off-screen', 'crush'],
    teen: ['on-screen', 'off-screen', 'crush', 'dating'],
    adult: ['on-screen', 'off-screen', 'crush', 'dating', 'spouse'],
  },
  without_age_group: ['on-screen', 'off-screen', 'crush'],
}

const RANK: Record<AgeGroupId, number> = { child: 0, teen: 1, adult: 2 }

export function ageGroupFromAge(age: number | null | undefined): AgeGroupId | null {
  if (age === null || age === undefined || Number.isNaN(age)) return null
  if (age <= 12) return 'child'
  if (age <= 17) return 'teen'
  return 'adult'
}

/** Faixa que vale: a mais restrita entre a escolhida e a da idade. */
export function effectiveAgeGroup(
  ageGroup: AgeGroupId | null | undefined,
  age: number | null | undefined,
): AgeGroupId | null {
  const known = [ageGroup ?? null, ageGroupFromAge(age)].filter((g): g is AgeGroupId => g !== null)
  if (known.length === 0) return null
  return known.reduce((a, b) => (RANK[a] <= RANK[b] ? a : b))
}

export function allowedIntimacy(
  rules: IntimacyRules,
  ageGroup: AgeGroupId | null | undefined,
  age: number | null | undefined,
): IntimacyOptionId[] {
  const eff = effectiveAgeGroup(ageGroup, age)
  return eff === null ? rules.without_age_group : rules.allowed_by_age_group[eff]
}

/** Tira o que a regra não aceita: fica a primeira de cada grupo, se a faixa permitir. */
export function sanitizeIntimacy(
  intimacy: IntimacyOptionId[],
  rules: IntimacyRules,
  ageGroup: AgeGroupId | null | undefined,
  age: number | null | undefined,
): IntimacyOptionId[] {
  const allowed = allowedIntimacy(rules, ageGroup, age)
  const kept: IntimacyOptionId[] = []
  for (const option of intimacy) {
    if (!allowed.includes(option) || kept.includes(option)) continue
    const group = rules.groups.find((g) => g.includes(option)) ?? []
    if (group.some((other) => kept.includes(other))) continue
    kept.push(option)
  }
  return kept
}

/** Motivo de uma opção travada, ou null se está liberada. */
export function lockedReason(
  rules: IntimacyRules,
  option: IntimacyOptionId,
  ageGroup: AgeGroupId | null | undefined,
  age: number | null | undefined,
): string | null {
  if (allowedIntimacy(rules, ageGroup, age).includes(option)) return null
  if (rules.allowed_by_age_group.teen.includes(option)) return 'Só para adolescentes e adultos'
  return 'Só para adultos'
}
