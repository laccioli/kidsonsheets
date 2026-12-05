import type { AgeGroupId, AttributeId, DieType, IntimacyOptionId, RelationshipKind } from './sheet'

export interface PresetIntimacyOption {
  id: IntimacyOptionId
  label: string
}

export interface PresetAttribute {
  id: AttributeId
  label: string
  label_en: string
  hint: string
}

export interface PresetAgeGroup {
  id: AgeGroupId
  label: string
  min_age: number
  max_age: number
  bonuses: Partial<Record<AttributeId, number>>
  strength_id: string | null
}

export interface PresetStrength {
  id: string
  name: string
  name_en: string
  description: string
}

export interface PresetArchetype {
  id: string
  name: string
  dice: Record<AttributeId, DieType>
  age_groups: AgeGroupId[]
  bikes: PresetArchetypeBike[]
  strength_ids: string[]
  flaws: string[]
  questions: string[]
}

export interface PresetArchetypeBike {
  age_groups: AgeGroupId[]
  color_id: string
  upgrade_id: string
}

export interface PresetItem {
  id: string
  name: string
}

export interface PresetBikeOption {
  id: string
  name: string
  trait: string
  effect: string
}

export interface PresetQuestion {
  id: string
  text: string
  archetype_id: string
}

export interface PresetRelationshipQuestion {
  id: string
  kind: RelationshipKind
  number: number
  text: string
  draft?: boolean
}

export interface IntimacyRules {
  groups: IntimacyOptionId[][]
  allowed_by_age_group: Record<AgeGroupId, IntimacyOptionId[]>
  without_age_group: IntimacyOptionId[]
}

export interface Presets {
  review_status: string
  draft_sections: string[]
  intimacy_empty_label: string
  intimacy_options: PresetIntimacyOption[]
  dice: DieType[]
  attributes: PresetAttribute[]
  age_groups: PresetAgeGroup[]
  strengths: PresetStrength[]
  archetypes: PresetArchetype[]
  items: PresetItem[]
  intimacy_rules: IntimacyRules
  bike_colors: PresetBikeOption[]
  bike_upgrades: PresetBikeOption[]
  questions: PresetQuestion[]
  relationship_questions: PresetRelationshipQuestion[]
}
