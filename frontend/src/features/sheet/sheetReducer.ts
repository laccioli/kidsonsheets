import { nameKey } from '../../lib/text'
import type { Presets, PresetArchetype } from '../../types/presets'
import {
  ATTRIBUTE_ORDER,
  MAX_INJURIES,
  type AgeGroupId,
  createBlankSheetData,
  type AttributeId,
  type BackpackItem,
  type Bike,
  type Consent,
  type Details,
  type DieType,
  type Identity,
  type Injury,
  type Question,
  type Relationship,
  type SheetData,
  type Strength,
  type Notebook,
} from '../../types/sheet'

export interface ArchetypeSelection {
  strengthIds: string[]
  flaws: string[]
  /** Posição em archetype.bikes, ou null para não mudar a bike. */
  bikeIndex: number | null
}

/** Texto gravado em color_effect / upgrade_effect: "{apelido}: {efeito}". */
export function bikeEffectText(opt: { trait: string; effect: string }): string {
  return (opt.trait ? `${opt.trait}: ${opt.effect}` : opt.effect).slice(0, 300)
}

export interface SheetEditorState {
  data: SheetData
  version: number
  dirty: boolean
}

export type SheetAction =
  | { type: 'LOAD'; data: SheetData; version: number; dirty?: boolean }
  | { type: 'UPDATE_IDENTITY'; patch: Partial<Identity> }
  | { type: 'CHANGE_AGE_GROUP'; ageGroup: AgeGroupId | null; presets: Presets; patch?: Partial<Identity> }
  | { type: 'APPLY_AGE_BONUS'; presets: Presets }
  | { type: 'APPLY_ARCHETYPE'; archetype: PresetArchetype; presets: Presets; selection: ArchetypeSelection }
  | { type: 'SET_ATTRIBUTE_DIE'; id: AttributeId; die: DieType | null }
  | { type: 'SET_ATTRIBUTE_BONUS'; id: AttributeId; bonus: number }
  | { type: 'TOGGLE_TOKEN'; index: number }
  | { type: 'ADD_STRENGTH'; strength: Strength }
  | { type: 'UPDATE_STRENGTH'; id: string; patch: Partial<Omit<Strength, 'id'>> }
  | { type: 'REMOVE_STRENGTH'; id: string }
  | { type: 'ADD_INJURY'; injury: Injury }
  | { type: 'UPDATE_INJURY'; id: string; patch: Partial<Omit<Injury, 'id'>> }
  | { type: 'REMOVE_INJURY'; id: string }
  | { type: 'UPDATE_BIKE'; patch: Partial<Bike> }
  | { type: 'UPDATE_DETAILS'; patch: Partial<Details> }
  | { type: 'ADD_QUESTION'; question: Question }
  | { type: 'UPDATE_QUESTION'; id: string; patch: Partial<Omit<Question, 'id'>> }
  | { type: 'REMOVE_QUESTION'; id: string }
  | { type: 'ADD_BACKPACK_ITEM'; item: BackpackItem }
  | { type: 'ADD_QUICK_BACKPACK_ITEM'; name: string }
  | { type: 'UPDATE_BACKPACK_ITEM'; id: string; patch: Partial<Omit<BackpackItem, 'id'>> }
  | { type: 'REMOVE_BACKPACK_ITEM'; id: string }
  | { type: 'ADD_RELATIONSHIP'; relationship: Relationship }
  | { type: 'UPDATE_RELATIONSHIP'; id: string; patch: Partial<Omit<Relationship, 'id'>> }
  | { type: 'REMOVE_RELATIONSHIP'; id: string }
  | { type: 'SET_NOTEBOOK'; notebook: Notebook }
  | { type: 'UPDATE_CONSENT'; patch: Partial<Consent> }
  | { type: 'MARK_SAVED'; version: number; data?: SheetData }

export function createInitialEditorState(): SheetEditorState {
  return {
    data: createBlankSheetData(),
    version: 1,
    dirty: false,
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

/** Contador em sequência: clicar em n enche de 1 a n; clicar em n com exatamente n cheios deixa n - 1. */
export function nextFill(current: number, slot: number): number {
  return current === slot ? slot - 1 : slot
}

export function countFilled(flags: readonly boolean[]): number {
  return flags.filter(Boolean).length
}

function withAgeStrength(strengths: Strength[], strengthId: string | null, presets: Presets): Strength[] {
  if (!strengthId || strengths.length >= 12) return strengths
  const preset = presets.strengths.find((s) => s.id === strengthId)
  if (!preset) return strengths
  const key = nameKey(preset.name)
  if (strengths.some((s) => nameKey(s.name) === key)) return strengths
  return [...strengths, { id: crypto.randomUUID(), name: preset.name, description: preset.description }]
}

/**
 * Troca o bônus da faixa de idade num passo só: tira o da faixa marcada em
 * identity.age_bonus_group (bônus e força) e soma o da nova. Nunca soma a mesma faixa duas vezes.
 */
export function swapAgeBonus(data: SheetData, target: AgeGroupId | null, presets: Presets): SheetData {
  const attrs = { ...data.attributes }
  let strengths = data.strengths
  const groupOf = (id: AgeGroupId | null) => presets.age_groups.find((g) => g.id === id) ?? null

  const old = groupOf(data.identity.age_bonus_group)
  if (old) {
    for (const attrId of ATTRIBUTE_ORDER) {
      const delta = old.bonuses[attrId] ?? 0
      if (delta !== 0) attrs[attrId] = { ...attrs[attrId], bonus: clamp(attrs[attrId].bonus - delta, -5, 5) }
    }
    const oldStr = old.strength_id ? presets.strengths.find((s) => s.id === old.strength_id) : null
    if (oldStr) {
      const key = nameKey(oldStr.name)
      const idx = strengths.findIndex((s) => nameKey(s.name) === key)
      if (idx >= 0) strengths = strengths.filter((_, i) => i !== idx)
    }
  }

  const next = groupOf(target)
  if (next) {
    for (const attrId of ATTRIBUTE_ORDER) {
      const delta = next.bonuses[attrId] ?? 0
      if (delta !== 0) attrs[attrId] = { ...attrs[attrId], bonus: clamp(attrs[attrId].bonus + delta, -5, 5) }
    }
    strengths = withAgeStrength(strengths, next.strength_id, presets)
  }

  return {
    ...data,
    attributes: attrs,
    strengths,
    identity: { ...data.identity, age_bonus_group: next ? next.id : null },
  }
}

export function sheetReducer(state: SheetEditorState, action: SheetAction): SheetEditorState {
  switch (action.type) {
    case 'LOAD':
      return {
        data: {
          ...action.data,
          injuries: Array.isArray(action.data.injuries) ? action.data.injuries : [],
        },
        version: action.version,
        dirty: Boolean(action.dirty),
      }

    case 'UPDATE_IDENTITY':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          identity: {
            ...state.data.identity,
            ...action.patch,
          },
        },
      }

    case 'CHANGE_AGE_GROUP': {
      const identity = { ...state.data.identity, ...(action.patch ?? {}), age_group: action.ageGroup }
      return {
        ...state,
        dirty: true,
        data: swapAgeBonus({ ...state.data, identity }, action.ageGroup, action.presets),
      }
    }

    case 'APPLY_AGE_BONUS':
      // Ficha antiga: a faixa já está escolhida e a marca diz outra coisa. Faz a mesma troca.
      return {
        ...state,
        dirty: true,
        data: swapAgeBonus(state.data, state.data.identity.age_group, action.presets),
      }

    case 'APPLY_ARCHETYPE': {
      const { archetype, presets, selection } = action
      const nextAttrs = { ...state.data.attributes }
      for (const attrId of ATTRIBUTE_ORDER) {
        nextAttrs[attrId] = { ...nextAttrs[attrId], die: archetype.dice[attrId] }
      }

      // O tropo sugere: só entram os pontos fortes marcados, sem repetir os que a ficha já tem.
      let strengths = state.data.strengths
      for (const sid of selection.strengthIds) {
        const found = presets.strengths.find((s) => s.id === sid)
        if (!found || strengths.length >= 12) continue
        const key = nameKey(found.name)
        if (strengths.some((s) => nameKey(s.name) === key)) continue
        strengths = [...strengths, { id: crypto.randomUUID(), name: found.name, description: found.description }]
      }

      let questions = state.data.details.questions
      for (const qText of archetype.questions) {
        if (questions.length >= 12) break
        const key = nameKey(qText)
        if (questions.some((q) => nameKey(q.question) === key)) continue
        questions = [...questions, { id: crypto.randomUUID(), question: qText, answer: '' }]
      }

      const flaws =
        selection.flaws.length > 0 ? selection.flaws.join(', ').slice(0, 1000) : state.data.details.flaws

      let bike = state.data.bike
      const choice = selection.bikeIndex === null ? null : archetype.bikes[selection.bikeIndex]
      if (choice) {
        const color = presets.bike_colors.find((c) => c.id === choice.color_id)
        const upgrade = presets.bike_upgrades.find((u) => u.id === choice.upgrade_id)
        bike = {
          ...bike,
          ...(color ? { color: color.name, color_effect: bikeEffectText(color) } : {}),
          ...(upgrade ? { upgrade: upgrade.name, upgrade_effect: bikeEffectText(upgrade) } : {}),
        }
      }

      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          identity: { ...state.data.identity, archetype: archetype.name },
          attributes: nextAttrs,
          strengths,
          bike,
          details: { ...state.data.details, flaws, questions },
        },
      }
    }

    case 'SET_ATTRIBUTE_DIE':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          attributes: {
            ...state.data.attributes,
            [action.id]: {
              ...state.data.attributes[action.id],
              die: action.die,
            },
          },
        },
      }

    case 'SET_ATTRIBUTE_BONUS':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          attributes: {
            ...state.data.attributes,
            [action.id]: {
              ...state.data.attributes[action.id],
              bonus: clamp(action.bonus, -5, 5),
            },
          },
        },
      }

    case 'TOGGLE_TOKEN': {
      if (action.index < 0 || action.index > 4) return state
      const target = nextFill(countFilled(state.data.tokens), action.index + 1)
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          tokens: Array.from({ length: 5 }, (_, i) => i < target) as SheetData['tokens'],
        },
      }
    }

    case 'ADD_STRENGTH':
      if (state.data.strengths.length >= 12) return state
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          strengths: [...state.data.strengths, action.strength],
        },
      }

    case 'UPDATE_STRENGTH':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          strengths: state.data.strengths.map((s) =>
            s.id === action.id ? { ...s, ...action.patch } : s,
          ),
        },
      }

    case 'REMOVE_STRENGTH':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          strengths: state.data.strengths.filter((s) => s.id !== action.id),
        },
      }

    case 'ADD_INJURY': {
      if (state.data.injuries.length >= MAX_INJURIES) return state
      const cleanName = action.injury.name.trim().slice(0, 60)
      if (!cleanName) return state
      const penalty = clamp(Math.round(action.injury.penalty || 1), 1, 5)
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          injuries: [
            ...state.data.injuries,
            { ...action.injury, name: cleanName, penalty },
          ],
        },
      }
    }

    case 'UPDATE_INJURY':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          injuries: state.data.injuries.map((item) => {
            if (item.id !== action.id) return item
            const nextName =
              action.patch.name !== undefined ? action.patch.name.trim().slice(0, 60) : item.name
            if (!nextName) return item
            const nextPenalty =
              action.patch.penalty !== undefined
                ? clamp(Math.round(action.patch.penalty), 1, 5)
                : item.penalty
            return {
              ...item,
              ...action.patch,
              name: nextName,
              penalty: nextPenalty,
            }
          }),
        },
      }

    case 'REMOVE_INJURY':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          injuries: state.data.injuries.filter((item) => item.id !== action.id),
        },
      }

    case 'UPDATE_BIKE':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          bike: {
            ...state.data.bike,
            ...action.patch,
          },
        },
      }

    case 'UPDATE_DETAILS':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          details: {
            ...state.data.details,
            ...action.patch,
          },
        },
      }

    case 'ADD_QUESTION':
      if (state.data.details.questions.length >= 12) return state
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          details: {
            ...state.data.details,
            questions: [...state.data.details.questions, action.question],
          },
        },
      }

    case 'UPDATE_QUESTION':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          details: {
            ...state.data.details,
            questions: state.data.details.questions.map((q) =>
              q.id === action.id ? { ...q, ...action.patch } : q,
            ),
          },
        },
      }

    case 'REMOVE_QUESTION':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          details: {
            ...state.data.details,
            questions: state.data.details.questions.filter((q) => q.id !== action.id),
          },
        },
      }

    case 'ADD_BACKPACK_ITEM':
    case 'ADD_QUICK_BACKPACK_ITEM': {
      // Mesmo nome (sem diferenciar maiúsculas, acentos e espaços nas pontas) soma 1 à quantidade.
      const name = action.type === 'ADD_BACKPACK_ITEM' ? action.item.name : action.name
      const key = nameKey(name)
      const existingIdx = state.data.backpack.findIndex((item) => nameKey(item.name) === key)
      if (existingIdx >= 0) {
        const addQty = 1
        return {
          ...state,
          dirty: true,
          data: {
            ...state.data,
            backpack: state.data.backpack.map((item, idx) =>
              idx === existingIdx ? { ...item, quantity: clamp(item.quantity + addQty, 1, 99) } : item,
            ),
          },
        }
      }
      if (state.data.backpack.length >= 60) return state
      const item: BackpackItem =
        action.type === 'ADD_BACKPACK_ITEM'
          ? action.item
          : { id: crypto.randomUUID(), name: action.name, quantity: 1, notes: '' }
      return {
        ...state,
        dirty: true,
        data: { ...state.data, backpack: [...state.data.backpack, item] },
      }
    }

    case 'UPDATE_BACKPACK_ITEM':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          backpack: state.data.backpack.map((item) =>
            item.id === action.id ? { ...item, ...action.patch } : item,
          ),
        },
      }

    case 'REMOVE_BACKPACK_ITEM':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          backpack: state.data.backpack.filter((item) => item.id !== action.id),
        },
      }

    case 'ADD_RELATIONSHIP':
      if (state.data.relationships.length >= 30) return state
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          relationships: [...state.data.relationships, action.relationship],
        },
      }

    case 'UPDATE_RELATIONSHIP':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          relationships: state.data.relationships.map((rel) =>
            rel.id === action.id ? { ...rel, ...action.patch } : rel,
          ),
        },
      }

    case 'REMOVE_RELATIONSHIP':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          relationships: state.data.relationships.filter((rel) => rel.id !== action.id),
        },
      }

    case 'SET_NOTEBOOK':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          notebook: action.notebook,
        },
      }

    case 'UPDATE_CONSENT':
      return {
        ...state,
        dirty: true,
        data: {
          ...state.data,
          consent: {
            ...state.data.consent,
            ...action.patch,
          },
        },
      }

    case 'MARK_SAVED':
      return {
        data: action.data
          ? {
              ...action.data,
              injuries: Array.isArray(action.data.injuries) ? action.data.injuries : [],
            }
          : state.data,
        version: action.version,
        dirty: false,
      }

    default:
      return state
  }
}
