import { api } from '../../lib/api'
import type { SheetOut } from '../../types/api'
import type { Presets } from '../../types/presets'
import { createBlankSheetData, type SheetData } from '../../types/sheet'
import type { SheetSource } from '../sheet/SheetPage'

/** Id fixo da ficha de convidado. Nunca vai ao servidor. */
export const GUEST_SHEET_ID = 'convidado'

/** Resposta no formato do servidor, montada só na memória. */
export function guestSheetOut(data: SheetData, version = 1): SheetOut {
  const now = new Date().toISOString()
  return {
    id: GUEST_SHEET_ID,
    kind: 'pc',
    name: data.identity.name,
    archetype: data.identity.archetype,
    age: data.identity.age,
    campaign_id: null,
    campaign_name: null,
    portrait_url: null,
    version,
    updated_at: now,
    owner_id: 0,
    created_at: now,
    data,
  }
}

/**
 * Fonte de dados do convidado: começa com a ficha em branco, lê só os presets (rota pública) e nunca grava.
 * `update` devolve o que recebeu com a versão seguinte, sem rede.
 * Criar uma vez por página (identidade estável), senão o editor recarrega a ficha.
 */
export function createGuestSource(): SheetSource {
  let presetsPromise: Promise<Presets | null> | null = null
  const loadPresets = () => {
    presetsPromise ??= api.presets.get().catch(() => null)
    return presetsPromise
  }
  return {
    sheetId: GUEST_SHEET_ID,
    guest: true,
    presets: loadPresets,
    get: async () => guestSheetOut(createBlankSheetData()),
    update: async (version, data) => guestSheetOut(data, version + 1),
  }
}

/** Retrato guardado em memória para o JSON exportado (sem `fetch`, que a CSP barra para `blob:`). */
export function blobToDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null)
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(blob)
  })
}
