import type {
  AgeGroupId,
  AttributeId,
  Attributes,
  DieType,
  Injury,
  IntimacyOptionId,
} from './sheet'

export type CampaignRole = 'gm' | 'player'

export interface PublicSheetCard {
  id: string
  name: string
  archetype: string
  portrait_url: string | null
  intimacy: IntimacyOptionId[]
}

/** Personagem da mesa como a ficha o usa nas relações: o cartão público mais o nome de usuário do dono. */
export interface CampaignSheetOption extends PublicSheetCard {
  owner_username: string
}

export interface QuickSheetCard {
  age: number | null
  age_group: AgeGroupId | null
  pronouns: string
  attributes: Attributes
  tokens: boolean[]
  injuries: Injury[]
  strengths: string[]
  bike_damaged: boolean
  updated_at: string
}

export interface MemberOut {
  user_id: number
  username: string
  role: CampaignRole
  joined_at: string
  sheet: PublicSheetCard | null
  /** Só vem preenchido para o mestre; para jogador é sempre null. */
  quick: QuickSheetCard | null
}

export interface CampaignSummary {
  id: number
  name: string
  role: CampaignRole
  member_count: number
  my_sheet_id: string | null
  archived: boolean
  updated_at: string
}

export interface CampaignOut {
  id: number
  name: string
  description: string
  lines_and_veils: string
  role: CampaignRole
  archived: boolean
  invite_enabled: boolean
  invite_code: string | null
  my_sheet_id: string | null
  members: MemberOut[]
  created_at: string
  updated_at: string
}

export interface CampaignPatch {
  name?: string
  description?: string
  lines_and_veils?: string
  invite_enabled?: boolean
  archived?: boolean
}

export interface CampaignRoll {
  id: number
  sheet_id: string | null
  character_name: string
  username: string
  attr: AttributeId
  die: DieType
  faces: number[]
  bonus: number
  total: number
  created_at: string
}

export interface CampaignRollCreate {
  sheet_id: string
  attr: AttributeId
  die: DieType
  faces: number[]
  bonus: number
}

/** Código de convite guardado sem hífen; a tela mostra XXXX-XXXX. */
export function formatInviteCode(raw: string): string {
  const clean = raw.replace(/[\s-]/g, '').toUpperCase().slice(0, 8)
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean
}
