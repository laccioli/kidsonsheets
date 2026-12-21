import type { Dispatch, SetStateAction } from 'react'
import { api } from '../../lib/api'
import type { CampaignHook, CampaignNpc, SceneCard } from '../../types/campaign'

export type SetSceneCards = Dispatch<SetStateAction<SceneCard[]>>

export interface SceneCardDraft {
  kind: 'clue' | 'npc'
  title: string
  body: string
  source: { kind: 'npc' | 'hook'; id: number }
}

/** Cartão da cena a partir de um NPC: nome no título, tropo e anotação no texto. */
export function npcSceneDraft(npc: CampaignNpc): SceneCardDraft {
  return {
    kind: 'npc',
    title: npc.name.slice(0, 80),
    body: [npc.trope, npc.note].filter((t) => t.trim()).join('\n').slice(0, 1000),
    source: { kind: 'npc', id: npc.id },
  }
}

/** Cartão da cena a partir de um rumor: texto longo vai inteiro no corpo. */
export function hookSceneDraft(hook: CampaignHook): SceneCardDraft {
  const long = hook.text.length > 80
  return {
    kind: 'clue',
    title: long ? `${hook.text.slice(0, 79)}…` : hook.text,
    body: long ? hook.text : '',
    source: { kind: 'hook', id: hook.id },
  }
}

/** Já existe cartão ativo na cena vindo desse NPC ou rumor? */
export function isInScene(cards: SceneCard[], kind: 'npc' | 'hook', id: number): boolean {
  return cards.some((c) => !c.archived && c.source_kind === kind && c.source_id === id)
}

/** Põe o cartão na lista: troca pelo id se já estiver, senão acrescenta. */
export function upsertCard(prev: SceneCard[], card: SceneCard): SceneCard[] {
  return prev.some((c) => c.id === card.id)
    ? prev.map((c) => (c.id === card.id ? card : c))
    : [...prev, card]
}

/** Tira o item da cena: apaga os cartões ativos que vieram dele. */
export async function unpinFromScene(
  campaignId: number,
  cards: SceneCard[],
  kind: 'npc' | 'hook',
  id: number,
  setCards: SetSceneCards,
): Promise<void> {
  const targets = cards.filter((c) => !c.archived && c.source_kind === kind && c.source_id === id)
  for (const card of targets) {
    await api.campaigns.deleteSceneCard(campaignId, card.id)
    setCards((prev) => prev.filter((c) => c.id !== card.id))
  }
}

/** Joga o item na cena; se já houver cartão dele, o servidor devolve o mesmo. */
export async function pinToScene(
  campaignId: number,
  draft: SceneCardDraft,
  setCards: SetSceneCards,
): Promise<void> {
  const card = await api.campaigns.addSceneCard(campaignId, draft)
  setCards((prev) => upsertCard(prev, card))
}
