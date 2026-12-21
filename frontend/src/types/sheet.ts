export type AgeGroupId = 'child' | 'teen' | 'adult'

export type DieType = 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20'

export type AttributeId = 'brains' | 'brawn' | 'fight' | 'flight' | 'charm' | 'grit'

export type IntimacyOptionId = 'on-screen' | 'off-screen' | 'crush' | 'dating' | 'spouse'

export const ATTRIBUTE_ORDER: AttributeId[] = [
  'brains',
  'brawn',
  'fight',
  'flight',
  'charm',
  'grit',
]

export const ATTRIBUTE_LABELS: Record<AttributeId, string> = {
  brains: 'Cérebro',
  brawn: 'Músculo',
  fight: 'Lutar',
  flight: 'Fugir',
  charm: 'Charme',
  grit: 'Coragem',
}

export const AGE_GROUP_LABELS: Record<AgeGroupId, string> = {
  child: 'Criança',
  teen: 'Adolescente',
  adult: 'Adulto',
}

export const DEFAULT_INTIMACY_EMPTY_LABEL = 'Sem interações românticas'

const VALID_ATTRIBUTE_IDS = new Set<string>(ATTRIBUTE_ORDER)

export function isAttributeId(val: unknown): val is AttributeId {
  return typeof val === 'string' && VALID_ATTRIBUTE_IDS.has(val)
}

export const DEFAULT_INTIMACY_OPTIONS: Array<{ id: IntimacyOptionId; label: string }> = [
  { id: 'on-screen', label: 'Intimidade em cena' },
  { id: 'off-screen', label: 'Intimidade fora de cena' },
  { id: 'crush', label: 'Crush' },
  { id: 'dating', label: 'Namorico' },
  { id: 'spouse', label: 'Cônjuge' },
]

const VALID_INTIMACY_IDS = new Set<string>(DEFAULT_INTIMACY_OPTIONS.map((o) => o.id))

export function isValidIntimacyId(val: unknown): val is IntimacyOptionId {
  return typeof val === 'string' && VALID_INTIMACY_IDS.has(val)
}

export function formatConsentSummary(
  intimacy: IntimacyOptionId[],
  options: Array<{ id: IntimacyOptionId; label: string }> = DEFAULT_INTIMACY_OPTIONS,
  emptyLabel: string = DEFAULT_INTIMACY_EMPTY_LABEL,
): string {
  if (!intimacy || intimacy.length === 0) {
    return emptyLabel
  }
  const selected = new Set(intimacy)
  const orderedLabels = options.filter((opt) => selected.has(opt.id)).map((opt) => opt.label)
  return orderedLabels.length > 0 ? orderedLabels.join(' · ') : emptyLabel
}

export interface Identity {
  name: string
  age: number | null
  age_group: AgeGroupId | null
  /** Faixa cujo bônus já está somado nos atributos (v1.3). */
  age_bonus_group: AgeGroupId | null
  archetype: string
  pronouns: string
}

export interface Attribute {
  die: DieType | null
  bonus: number
}

export type Attributes = Record<AttributeId, Attribute>

export interface Strength {
  id: string
  name: string
  description: string
  /** Faixa de idade que deu este ponto forte; ausente ou null = escolhido pelo jogador (só esses contam nos 2). */
  age_group?: AgeGroupId | null
}

export const MAX_INJURIES = 12

export interface Injury {
  id: string
  name: string
  stat: AttributeId | null
  penalty: number
}

export function injuryPenalties(injuries: readonly Injury[] = []): Record<AttributeId, number> {
  const totals: Record<AttributeId, number> = {
    brains: 0,
    brawn: 0,
    fight: 0,
    flight: 0,
    charm: 0,
    grit: 0,
  }
  for (const item of injuries) {
    if (item.stat && isAttributeId(item.stat) && typeof item.penalty === 'number' && Number.isFinite(item.penalty)) {
      totals[item.stat] += Math.max(1, Math.min(5, Math.round(item.penalty)))
    }
  }
  return totals
}

export interface Bike {
  color: string
  color_effect: string
  upgrade: string
  upgrade_effect: string
  description: string
  damaged: boolean
  damage_notes: string
}

export interface Question {
  id: string
  question: string
  answer: string
}

export interface Details {
  fears: string
  flaws: string
  talents: string
  description: string
  history: string
  questions: Question[]
}

export interface BackpackItem {
  id: string
  name: string
  quantity: number
  notes: string
  favorite?: boolean
}

export type RelationshipKind = 'positive' | 'negative' | 'unknown'

export type RelationshipIcon = 'heart' | 'skull'

export interface Relationship {
  id: string
  target_sheet_id: string | null
  name: string
  description: string
  hearts: number
  icon: RelationshipIcon
  kind: RelationshipKind | null
  question: string
  answer: string
  /** Parentesco ou papel ("Mãe", "Amigo"); vazio quando não há. */
  tag: string
}

export interface TiptapDocument {
  type: 'doc'
  content?: Record<string, unknown>[]
}

export interface NotebookPage {
  id: string
  title: string
  content: TiptapDocument | null
}

export interface Notebook {
  pages: NotebookPage[]
}

export const MAX_NOTEBOOK_PAGES = 1000

export interface Consent {
  intimacy: IntimacyOptionId[]
  lines: string[]
  veils: string[]
  notes: string
}

export interface SheetData {
  schema_version: 1
  identity: Identity
  attributes: Attributes
  tokens: [boolean, boolean, boolean, boolean, boolean]
  strengths: Strength[]
  injuries: Injury[]
  bike: Bike
  details: Details
  backpack: BackpackItem[]
  relationships: Relationship[]
  money?: number
  notebook: Notebook
  consent: Consent
}

export function createBlankSheetData(): SheetData {
  return {
    schema_version: 1,
    identity: {
      name: '',
      age: null,
      age_group: null,
      age_bonus_group: null,
      archetype: '',
      pronouns: '',
    },
    attributes: {
      brains: { die: null, bonus: 0 },
      brawn: { die: null, bonus: 0 },
      fight: { die: null, bonus: 0 },
      flight: { die: null, bonus: 0 },
      charm: { die: null, bonus: 0 },
      grit: { die: null, bonus: 0 },
    },
    tokens: [true, true, true, false, false],
    strengths: [],
    injuries: [],
    bike: {
      color: '',
      color_effect: '',
      upgrade: '',
      upgrade_effect: '',
      description: '',
      damaged: false,
      damage_notes: '',
    },
    details: {
      fears: '',
      flaws: '',
      talents: '',
      description: '',
      history: '',
      questions: [],
    },
    backpack: [],
    relationships: [],
    notebook: { pages: [] },
    consent: {
      intimacy: [],
      lines: [],
      veils: [],
      notes: '',
    },
  }
}
