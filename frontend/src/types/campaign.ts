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

export interface NpcRelation {
  sheet_id: string
  text: string
  icon: 'heart' | 'skull'
  /** Intensidade da relação: 0 a 3 marcas. */
  hearts: number
}

/** Dado de cada atributo do NPC; `null` enquanto não escolhido. */
export type NpcAttributes = Record<AttributeId, DieType | null>

export interface CampaignNpc {
  id: number
  name: string
  category: string
  note: string
  trope: string
  age: string
  age_group: AgeGroupId | null
  attributes: NpcAttributes
  relations: NpcRelation[]
  portrait_url: string | null
  created_at: string
}

export type HookStatus = 'open' | 'heard' | 'debunked'

export interface CampaignHook {
  id: number
  text: string
  used: boolean
  status: HookStatus
  created_at: string
}

export interface AtmosphereClock {
  day: string
  time: string
  scene: string
  /** AAAA-MM-DD, opcional. */
  date: string | null
}

export interface SceneCard {
  id: number
  kind: 'clue' | 'npc'
  title: string
  body: string
  /** Já descoberto pelos jogadores. */
  revealed: boolean
  archived: boolean
  source_kind: 'npc' | 'hook' | null
  source_id: number | null
  /** Foto da pista, guardada como veio. */
  image_url: string | null
  /** Foto do NPC de origem, quando há. */
  portrait_url: string | null
  created_at: string
}

export interface Threat {
  id: number
  name: string
  /** Contador opcional; `null` = sem contador. */
  psyche: number | null
  rules: string
  created_at: string
}

export interface PlannedSceneNpc {
  name: string
  npc_id: number | null
}

export interface PlannedSceneClue {
  title: string
  text: string
  image_id: number | null
  image_url: string | null
}

export interface PlannedScene {
  id: number
  title: string
  time: string
  description: string
  npcs: PlannedSceneNpc[]
  clues: PlannedSceneClue[]
  done: boolean
  playing: boolean
  /** Início do play (ISO); nulo quando a cena não está tocando. */
  started_at: string | null
  created_at: string
}

export interface CampaignAtmosphere {
  clock: AtmosphereClock
  notes: string
  cards: SceneCard[]
  threats: Threat[]
  scenes: PlannedScene[]
}

/** Estado depois de tocar, parar ou excluir uma cena planejada. */
export interface SceneState {
  clock: AtmosphereClock
  cards: SceneCard[]
  scenes: PlannedScene[]
}
